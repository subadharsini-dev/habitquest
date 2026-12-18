import { Router } from "express";
import { z } from "zod";
import { requireAuth, verifyPassword, type AuthedRequest } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import { syncAllPersonalStreaksForUser } from "../services/personalStreak.service.js";

const router = Router();
router.use(requireAuth);

const settingsSchema = z.object({
  theme: z.enum(["SYSTEM", "LIGHT", "DARK"]).optional(),
  dailyResetTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  weekStart: z.enum(["MONDAY", "SUNDAY"]).optional(),
  notificationsEnabled: z.boolean().optional(),
  habitReminders: z.boolean().optional(),
  pendingReminders: z.boolean().optional(),
  weeklyReminders: z.boolean().optional(),
  monthlyReminders: z.boolean().optional(),
  duoReminders: z.boolean().optional(),
  motivationalNotifs: z.boolean().optional(),
  streakRescueAlerts: z.boolean().optional(),
  xpBonusMultiplier: z.number().min(0.5).max(3).optional(),
  soundEffects: z.boolean().optional(),
});

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const settings = await prisma.userSettings.findUnique({
      where: { userId: req.user!.userId },
    });
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

router.put("/", validateBody(settingsSchema), async (req: AuthedRequest, res, next) => {
  try {
    const updated = await prisma.userSettings.upsert({
      where: { userId: req.user!.userId },
      update: req.body,
      create: { userId: req.user!.userId, ...req.body },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.get("/export", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const [user, habits, entries, completions, streaks, weeklyGoals, monthlyGoals, settings] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            username: true,
            email: true,
            friendCode: true,
            profile: true,
          },
        }),
        prisma.habit.findMany({ where: { userId }, include: { schedule: true } }),
        prisma.habitEntry.findMany({ where: { userId } }),
        prisma.habitCompletion.findMany({ where: { userId } }),
        prisma.personalStreak.findMany({ where: { userId } }),
        prisma.weeklyGoal.findMany({ where: { userId } }),
        prisma.monthlyGoal.findMany({ where: { userId } }),
        prisma.userSettings.findUnique({ where: { userId } }),
      ]);

    res.json({
      exportedAt: new Date().toISOString(),
      app: "HabitQuest",
      version: "1.0.0",
      user,
      settings,
      habits,
      entries,
      completions,
      streaks,
      weeklyGoals,
      monthlyGoals,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/import", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const payload = req.body;
    if (!payload || !Array.isArray(payload.habits)) {
      res.status(400).json({ error: "Invalid HabitQuest backup JSON" });
      return;
    }

    let importedHabits = 0;
    for (const h of payload.habits) {
      if (!h.name || !h.startDate) continue;
      const created = await prisma.habit.create({
        data: {
          userId,
          name: String(h.name).slice(0, 80),
          description: h.description ?? null,
          category: h.category ?? "CUSTOM",
          icon: h.icon ?? "Sparkles",
          color: h.color ?? "#8B70D6",
          trackingType: h.trackingType ?? "CHECKBOX",
          frequency: h.frequency ?? "DAILY",
          targetValue: Number(h.targetValue ?? 1),
          targetTime: h.targetTime ?? null,
          timeComparison: h.timeComparison ?? "BEFORE",
          durationMode: h.durationMode ?? "MINIMUM",
          unit: h.unit ?? null,
          reminderTime: h.reminderTime ?? null,
          startDate: String(h.startDate).slice(0, 10),
          notes: h.notes ?? null,
          isPaused: Boolean(h.isPaused),
          isArchived: Boolean(h.isArchived),
          schedule: {
            create: {
              daysOfWeek: h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
              timesPerWeek: h.schedule?.timesPerWeek ?? null,
            },
          },
        },
      });
      await prisma.personalStreak.create({
        data: {
          userId,
          habitId: created.id,
          streakKey: `HABIT:${created.id}`,
        },
      });
      importedHabits++;
    }

    await syncAllPersonalStreaksForUser(userId);
    res.json({ ok: true, importedHabits });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/reset",
  validateBody(z.object({ password: z.string().min(1), confirmText: z.literal("RESET") })),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user || !(await verifyPassword(req.body.password, user.passwordHash))) {
        res.status(401).json({ error: "Incorrect password" });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.habitEntry.deleteMany({ where: { userId } });
        await tx.habitCompletion.deleteMany({ where: { userId } });
        await tx.habit.deleteMany({ where: { userId } });
        await tx.personalStreak.deleteMany({ where: { userId } });
        await tx.personalStreak.create({
          data: { userId, streakKey: "OVERALL", currentStreak: 0, longestStreak: 0, totalCompletedDays: 0 },
        });
        await tx.goalProgress.deleteMany({ where: { userId } });
        await tx.weeklyGoal.deleteMany({ where: { userId } });
        await tx.monthlyGoal.deleteMany({ where: { userId } });
        await tx.xPTransaction.deleteMany({ where: { userId } });
        await tx.coinTransaction.deleteMany({ where: { userId } });
        await tx.userAchievement.deleteMany({ where: { userId } });
        await tx.rewardPurchase.deleteMany({ where: { userId } });
        await tx.notification.deleteMany({ where: { userId } });
        await tx.profile.update({
          where: { userId },
          data: {
            totalXp: 0,
            level: 1,
            coins: 50,
            personalStreakFreezes: 1,
            duoStreakFreezes: 1,
          },
        });
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
