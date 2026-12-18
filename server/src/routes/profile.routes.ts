import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { getMonthKey, getRemainingDeadlineSeconds, getWeekRange, isHabitScheduledOnDate } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import { calculateLevelFromXp } from "../services/gamification.service.js";
import { getUserLogicalToday, syncAllPersonalStreaksForUser } from "../services/personalStreak.service.js";
import { recalculateDuoStreakTx } from "../services/duoStreak.service.js";

const router = Router();
router.use(requireAuth);

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(60).trim().optional(),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/)
    .trim()
    .toLowerCase()
    .optional(),
  avatarUrl: z.string().max(250000).nullable().optional(),
  bio: z.string().max(280).nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
});

router.put("/", validateBody(updateProfileSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { displayName, username, avatarUrl, bio, timezone } = req.body;

    if (username) {
      const taken = await prisma.user.findFirst({
        where: { username, id: { not: userId } },
      });
      if (taken) {
        res.status(409).json({ error: "Username is already taken" });
        return;
      }
      await prisma.user.update({ where: { id: userId }, data: { username } });
    }

    const profile = await prisma.profile.update({
      where: { userId },
      data: {
        ...(displayName !== undefined ? { displayName } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(timezone !== undefined ? { timezone } : {}),
      },
    });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, username: true, friendCode: true },
    });

    res.json({
      ...user,
      profile,
      levelInfo: calculateLevelFromXp(profile.totalXp),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/dashboard", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const now = new Date();
    await syncAllPersonalStreaksForUser(userId, now);

    const { logicalDate, timezone } = await getUserLogicalToday(userId, now);
    const [user, settings, habits, completions, entriesToday, personalStreaks, duoParticipations, unreadNotifications] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          include: { profile: true },
        }),
        prisma.userSettings.findUnique({ where: { userId } }),
        prisma.habit.findMany({
          where: { userId, isArchived: false },
          include: { schedule: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        }),
        prisma.habitCompletion.findMany({
          where: { userId, logicalDate },
        }),
        prisma.habitEntry.findMany({
          where: { userId, logicalDate },
          orderBy: { createdAt: "asc" },
        }),
        prisma.personalStreak.findMany({ where: { userId } }),
        prisma.duoParticipant.findMany({
          where: { userId, inviteStatus: "ACCEPTED" },
          include: {
            challenge: {
              include: {
                streak: true,
                participants: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        username: true,
                        profile: { select: { displayName: true, avatarUrl: true } },
                      },
                    },
                  },
                },
                completions: { where: { logicalDate } },
              },
            },
          },
        }),
        prisma.notification.count({ where: { userId, isRead: false } }),
      ]);

    const { weekStartDate, weekEndDate } = getWeekRange(
      logicalDate,
      settings?.weekStart ?? "MONDAY"
    );
    const monthKey = getMonthKey(logicalDate);

    const [weeklyGoals, monthlyGoals] = await Promise.all([
      prisma.weeklyGoal.findMany({
        where: { userId, weekStartDate: { lte: logicalDate }, weekEndDate: { gte: logicalDate } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.monthlyGoal.findMany({
        where: { userId, monthKey },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const completionMap = new Map(completions.map((c) => [c.habitId, c]));
    const streakMap = new Map(personalStreaks.map((s) => [s.streakKey, s]));

    const todayHabits = habits
      .filter(
        (h) =>
          !h.isPaused &&
          isHabitScheduledOnDate(
            logicalDate,
            h.startDate,
            h.frequency,
            h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
          )
      )
      .map((h) => {
        const comp = completionMap.get(h.id);
        const hEntries = entriesToday.filter((e) => e.habitId === h.id);
        const st = streakMap.get(`HABIT:${h.id}`);
        return {
          ...h,
          todayCompletion: comp ?? null,
          todayEntries: hEntries,
          currentStreak: st?.currentStreak ?? 0,
          longestStreak: st?.longestStreak ?? 0,
        };
      });

    const completedCount = todayHabits.filter((h) => h.todayCompletion?.completed || h.todayCompletion?.usedFreeze).length;
    const totalCount = todayHabits.length;
    const dailyPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const overallStreak = streakMap.get("OVERALL") ?? {
      currentStreak: 0,
      longestStreak: 0,
      totalCompletedDays: 0,
    };

    const longestIndividualStreak = personalStreaks.reduce(
      (max, s) => Math.max(max, s.longestStreak),
      0
    );

    // Recalculate active duo streaks on load for fresh daily evaluation
    const activeDuos = [];
    for (const p of duoParticipations) {
      if (p.challenge.status === "ACTIVE") {
        await prisma.$transaction((tx) =>
          recalculateDuoStreakTx(tx, p.challenge.id, logicalDate)
        );
        const freshChallenge = await prisma.duoChallenge.findUnique({
          where: { id: p.challenge.id },
          include: {
            streak: true,
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    profile: { select: { displayName: true, avatarUrl: true } },
                  },
                },
              },
            },
            completions: { where: { logicalDate } },
          },
        });
        if (freshChallenge) {
          const me = freshChallenge.participants.find((pt) => pt.userId === userId);
          const partner = freshChallenge.participants.find((pt) => pt.userId !== userId);
          const myComp = freshChallenge.completions.find((c) => c.userId === userId);
          const partnerComp = freshChallenge.completions.find((c) => c.userId === partner?.userId);
          activeDuos.push({
            id: freshChallenge.id,
            title: freshChallenge.title,
            category: freshChallenge.category,
            trackingType: freshChallenge.trackingType,
            targetValue: freshChallenge.targetValue,
            targetTime: freshChallenge.targetTime,
            unit: freshChallenge.unit,
            dailyDeadline: freshChallenge.dailyDeadline,
            timezone: freshChallenge.timezone,
            remainingSeconds: getRemainingDeadlineSeconds(
              now,
              freshChallenge.timezone,
              logicalDate,
              freshChallenge.dailyDeadline
            ),
            currentStreak: freshChallenge.streak?.currentStreak ?? 0,
            longestStreak: freshChallenge.streak?.longestStreak ?? 0,
            totalSharedDays: freshChallenge.streak?.totalSharedDays ?? 0,
            me: {
              id: me?.user.id,
              displayName: me?.user.profile?.displayName ?? me?.user.username,
              avatarUrl: me?.user.profile?.avatarUrl,
              completed: Boolean(myComp?.completed || myComp?.usedFreeze),
            },
            partner: partner
              ? {
                  id: partner.user.id,
                  displayName: partner.user.profile?.displayName ?? partner.user.username,
                  avatarUrl: partner.user.profile?.avatarUrl,
                  completed: Boolean(partnerComp?.completed || partnerComp?.usedFreeze),
                }
              : null,
          });
        }
      }
    }

    res.json({
      logicalDate,
      timezone,
      weekRange: { weekStartDate, weekEndDate },
      monthKey,
      profile: user?.profile,
      levelInfo: calculateLevelFromXp(user?.profile?.totalXp ?? 0),
      personalSummary: {
        completedCount,
        totalCount,
        dailyPercentage: dailyPct,
        overallCurrentStreak: overallStreak.currentStreak,
        overallLongestStreak: Math.max(overallStreak.longestStreak, longestIndividualStreak),
        overallTotalDays: overallStreak.totalCompletedDays,
        todayHabits,
      },
      duoSummary: {
        activeCount: activeDuos.length,
        challenges: activeDuos,
      },
      weeklyGoals,
      monthlyGoals,
      unreadNotifications,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
