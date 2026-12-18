import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { getMonthKey, getWeekRange } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import { logManualGoalProgress } from "../services/goal.service.js";
import { getUserLogicalToday } from "../services/personalStreak.service.js";

const router = Router();
router.use(requireAuth);

const createGoalSchema = z.object({
  title: z.string().min(1).max(100).trim(),
  description: z.string().max(300).optional(),
  habitId: z.string().optional().nullable(),
  metricType: z
    .enum(["HABIT_DAYS", "LEETCODE_COUNT", "STREAK_DAYS", "CUSTOM"])
    .default("HABIT_DAYS"),
  targetValue: z.number().positive(),
  xpReward: z.number().int().positive().optional(),
  coinReward: z.number().int().positive().optional(),
});

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { logicalDate } = await getUserLogicalToday(userId);
    const settings = await prisma.userSettings.findUnique({ where: { userId } });
    const weekRange = getWeekRange(logicalDate, settings?.weekStart ?? "MONDAY");
    const monthKey = getMonthKey(logicalDate);

    const [weeklyGoals, monthlyGoals, habits] = await Promise.all([
      prisma.weeklyGoal.findMany({
        where: { userId },
        include: { habit: { select: { id: true, name: true, color: true } }, progress: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.monthlyGoal.findMany({
        where: { userId },
        include: { habit: { select: { id: true, name: true, color: true } }, progress: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.habit.findMany({
        where: { userId, isArchived: false },
        select: { id: true, name: true, trackingType: true },
      }),
    ]);

    res.json({
      logicalDate,
      weekRange,
      monthKey,
      weeklyGoals,
      monthlyGoals,
      habits,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/weekly", validateBody(createGoalSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { logicalDate } = await getUserLogicalToday(userId);
    const settings = await prisma.userSettings.findUnique({ where: { userId } });
    const { weekStartDate, weekEndDate } = getWeekRange(
      logicalDate,
      settings?.weekStart ?? "MONDAY"
    );

    const goal = await prisma.weeklyGoal.create({
      data: {
        userId,
        title: req.body.title,
        description: req.body.description,
        habitId: req.body.habitId || null,
        metricType: req.body.metricType,
        targetValue: req.body.targetValue,
        weekStartDate,
        weekEndDate,
        xpReward: req.body.xpReward ?? 70,
        coinReward: req.body.coinReward ?? 30,
      },
    });
    res.status(201).json(goal);
  } catch (err) {
    next(err);
  }
});

router.post("/monthly", validateBody(createGoalSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { logicalDate } = await getUserLogicalToday(userId);
    const monthKey = getMonthKey(logicalDate);

    const goal = await prisma.monthlyGoal.create({
      data: {
        userId,
        title: req.body.title,
        description: req.body.description,
        habitId: req.body.habitId || null,
        metricType: req.body.metricType,
        targetValue: req.body.targetValue,
        monthKey,
        xpReward: req.body.xpReward ?? 200,
        coinReward: req.body.coinReward ?? 85,
      },
    });
    res.status(201).json(goal);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:type/:id/progress",
  validateBody(z.object({ delta: z.number().default(1), note: z.string().max(200).optional() })),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const type = String(req.params.type).toUpperCase();
      if (type !== "WEEKLY" && type !== "MONTHLY") {
        res.status(400).json({ error: "Goal type must be weekly or monthly" });
        return;
      }
      const { logicalDate } = await getUserLogicalToday(userId);
      const updated = await logManualGoalProgress({
        userId,
        goalType: type,
        goalId: String(req.params.id),
        delta: req.body.delta,
        logicalDate,
        note: req.body.note,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/:type/:id", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const type = String(req.params.type).toLowerCase();
    const id = String(req.params.id);
    if (type === "weekly") {
      const g = await prisma.weeklyGoal.findUnique({ where: { id } });
      if (!g || g.userId !== userId) {
        res.status(404).json({ error: "Goal not found" });
        return;
      }
      await prisma.weeklyGoal.delete({ where: { id } });
    } else {
      const g = await prisma.monthlyGoal.findUnique({ where: { id } });
      if (!g || g.userId !== userId) {
        res.status(404).json({ error: "Goal not found" });
        return;
      }
      await prisma.monthlyGoal.delete({ where: { id } });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
