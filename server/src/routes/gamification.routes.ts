import { Router } from "express";
import { TransactionSource } from "@prisma/client";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import {
  calculateLevelFromXp,
  evaluateAndUnlockAchievements,
} from "../services/gamification.service.js";
import crypto from "node:crypto";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    await prisma.$transaction((tx) => evaluateAndUnlockAchievements(tx, userId));

    const [
      profile,
      achievements,
      unlocked,
      rewards,
      purchases,
      xpHistory,
      coinHistory,
      totalCompletions,
      personalStreaks,
      leetcodeSolved,
      timeCompletions,
      numericCompletions,
      duoParticipations,
    ] = await Promise.all([
      prisma.profile.findUnique({ where: { userId } }),
      prisma.achievement.findMany({ orderBy: { conditionValue: "asc" } }),
      prisma.userAchievement.findMany({ where: { userId } }),
      prisma.reward.findMany({ where: { isActive: true }, orderBy: { costCoins: "asc" } }),
      prisma.rewardPurchase.findMany({
        where: { userId },
        include: { reward: true },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.xPTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.coinTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.habitCompletion.count({ where: { userId, completed: true } }),
      prisma.personalStreak.findMany({ where: { userId } }),
      prisma.habitEntry.count({ where: { userId, leetcodeNumber: { not: null } } }),
      prisma.habitCompletion.count({
        where: { userId, completed: true, habit: { trackingType: "TIME" } },
      }),
      prisma.habitCompletion.count({
        where: { userId, completed: true, habit: { trackingType: "NUMERIC" } },
      }),
      prisma.duoParticipant.findMany({
        where: { userId, inviteStatus: "ACCEPTED" },
        include: { challenge: { include: { streak: true } } },
      }),
    ]);

    const unlockedMap = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt]));
    const maxPersonal = personalStreaks.reduce(
      (m, s) => Math.max(m, s.longestStreak, s.currentStreak),
      0
    );
    const overall = personalStreaks.find((s) => s.streakKey === "OVERALL");
    const maxOverall = Math.max(overall?.longestStreak ?? 0, overall?.currentStreak ?? 0);
    const maxDuo = duoParticipations.reduce(
      (m, p) => Math.max(m, p.challenge.streak?.longestStreak ?? 0, p.challenge.streak?.currentStreak ?? 0),
      0
    );
    const duoCoding = duoParticipations.reduce(
      (s, p) => s + (p.challenge.trackingType === "LEETCODE" ? p.challenge.streak?.totalSharedDays ?? 0 : 0),
      0
    );

    const badgeList = achievements.map((a) => {
      let currentProgress = 0;
      switch (a.conditionType) {
        case "TOTAL_COMPLETIONS":
          currentProgress = totalCompletions;
          break;
        case "PERSONAL_STREAK":
          currentProgress = maxPersonal;
          break;
        case "OVERALL_STREAK":
          currentProgress = maxOverall;
          break;
        case "LEETCODE_SOLVED":
          currentProgress = leetcodeSolved;
          break;
        case "TIME_HABIT_COUNT":
          currentProgress = timeCompletions;
          break;
        case "NUMERIC_HABIT_COUNT":
          currentProgress = numericCompletions;
          break;
        case "DUO_STREAK":
          currentProgress = maxDuo;
          break;
        case "DUO_CODING_DAYS":
          currentProgress = duoCoding;
          break;
      }

      const unlockedAt = unlockedMap.get(a.id) ?? null;
      return {
        ...a,
        unlocked: Boolean(unlockedAt),
        unlockedAt,
        currentProgress: Math.min(currentProgress, a.conditionValue),
        progressPct: Math.min(100, Math.round((currentProgress / a.conditionValue) * 100)),
      };
    });

    res.json({
      profile,
      levelInfo: calculateLevelFromXp(profile?.totalXp ?? 0),
      achievements: badgeList,
      rewards,
      purchases,
      xpHistory,
      coinHistory,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/shop/buy",
  validateBody(
    z.object({
      rewardId: z.string().min(1),
      customLabel: z.string().max(120).optional(),
    })
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const { rewardId, customLabel } = req.body;

      const result = await prisma.$transaction(async (tx) => {
        const [reward, profile] = await Promise.all([
          tx.reward.findUnique({ where: { id: rewardId } }),
          tx.profile.findUnique({ where: { userId } }),
        ]);
        if (!reward || !reward.isActive) throw new Error("Reward not found");
        if (!profile || profile.coins < reward.costCoins) {
          const err = new Error("Not enough coins for this reward");
          (err as Error & { statusCode?: number }).statusCode = 400;
          throw err;
        }

        const updatedProfile = await tx.profile.update({
          where: { userId },
          data: {
            coins: { decrement: reward.costCoins },
            ...(reward.code === "PERSONAL_STREAK_FREEZE"
              ? { personalStreakFreezes: { increment: 1 } }
              : {}),
            ...(reward.code === "DUO_STREAK_FREEZE"
              ? { duoStreakFreezes: { increment: 1 } }
              : {}),
          },
        });

        await tx.coinTransaction.create({
          data: {
            userId,
            amount: -reward.costCoins,
            sourceType: TransactionSource.SHOP_PURCHASE,
            sourceId: reward.id,
            idempotencyKey: `shop:${userId}:${crypto.randomUUID()}`,
            description: `Purchased: ${customLabel || reward.title}`,
          },
        });

        const purchase = await tx.rewardPurchase.create({
          data: {
            userId,
            rewardId: reward.id,
            costCoins: reward.costCoins,
            customLabel: customLabel || null,
            redeemed:
              reward.code === "PERSONAL_STREAK_FREEZE" || reward.code === "DUO_STREAK_FREEZE",
          },
          include: { reward: true },
        });

        return { profile: updatedProfile, purchase };
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post("/shop/purchases/:id/redeem", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const id = String(req.params.id);
    const existing = await prisma.rewardPurchase.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      res.status(404).json({ error: "Purchase not found" });
      return;
    }
    const updated = await prisma.rewardPurchase.update({
      where: { id },
      data: { redeemed: true },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
