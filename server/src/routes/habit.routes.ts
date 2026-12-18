import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { addDays, isHabitScheduledOnDate } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import { logHabitEntry, undoHabitToday } from "../services/habit.service.js";
import {
  applyPersonalStreakFreeze,
  getUserLogicalToday,
  syncAllPersonalStreaksForUser,
} from "../services/personalStreak.service.js";

const router = Router();
router.use(requireAuth);

const habitCreateSchema = z.object({
  name: z.string().min(1).max(80).trim(),
  description: z.string().max(300).optional(),
  category: z
    .enum([
      "HEALTH",
      "FITNESS",
      "LEARNING",
      "PRODUCTIVITY",
      "PERSONAL_DEV",
      "LIFESTYLE",
      "CUSTOM",
    ])
    .default("HEALTH"),
  customCategory: z.string().max(40).optional(),
  icon: z.string().max(40).default("Sparkles"),
  color: z.string().max(20).default("#8B70D6"),
  trackingType: z
    .enum(["CHECKBOX", "NUMERIC", "TIME", "DURATION", "LEETCODE"])
    .default("CHECKBOX"),
  frequency: z.enum(["DAILY", "WEEKLY", "CUSTOM"]).default("DAILY"),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  timesPerWeek: z.number().int().min(1).max(7).optional().nullable(),
  targetValue: z.number().positive().default(1),
  targetTime: z.string().max(10).optional().nullable(),
  timeComparison: z.enum(["BEFORE", "AFTER"]).default("BEFORE"),
  durationMode: z.enum(["MINIMUM", "MAXIMUM"]).default("MINIMUM"),
  unit: z.string().max(24).optional().nullable(),
  reminderTime: z.string().max(10).optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).optional().nullable(),
});

const habitUpdateSchema = habitCreateSchema.partial().extend({
  isPaused: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

const logEntrySchema = z.object({
  value: z.number().min(0).optional().default(1),
  note: z.string().max(500).optional(),
  recordedTime: z.string().max(10).optional(),
  leetcodeNumber: z.number().int().positive().optional(),
  leetcodeTitle: z.string().max(120).optional(),
  leetcodeDifficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  leetcodeTopic: z.string().max(80).optional(),
  leetcodeUrl: z.string().max(300).optional(),
  leetcodeLang: z.string().max(40).optional(),
  leetcodeCode: z.string().max(15000).optional(),
  leetcodeApproach: z.string().max(2000).optional(),
  logicalDateOverride: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  clientSyncId: z.string().max(100).optional(),
});

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const includeArchived = req.query.includeArchived === "true";
    const { logicalDate } = await getUserLogicalToday(userId);
    await syncAllPersonalStreaksForUser(userId);

    const [habits, completions, entries, streaks] = await Promise.all([
      prisma.habit.findMany({
        where: { userId, ...(includeArchived ? {} : { isArchived: false }) },
        include: { schedule: true },
        orderBy: [{ isPaused: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
      }),
      prisma.habitCompletion.findMany({ where: { userId, logicalDate } }),
      prisma.habitEntry.findMany({
        where: { userId, logicalDate },
        orderBy: { createdAt: "asc" },
      }),
      prisma.personalStreak.findMany({ where: { userId } }),
    ]);

    const compMap = new Map(completions.map((c) => [c.habitId, c]));
    const streakMap = new Map(streaks.map((s) => [s.streakKey, s]));

    // Also compute total completed days & 30-day completion rate per habit
    const last30Start = addDays(logicalDate, -29);
    const recentCompletions = await prisma.habitCompletion.findMany({
      where: {
        userId,
        logicalDate: { gte: last30Start, lte: logicalDate },
        OR: [{ completed: true }, { usedFreeze: true }],
      },
    });

    const data = habits.map((h) => {
      const st = streakMap.get(`HABIT:${h.id}`);
      let scheduled30 = 0;
      let done30 = 0;
      const doneDates = new Set(
        recentCompletions.filter((c) => c.habitId === h.id).map((c) => c.logicalDate)
      );
      for (let i = 0; i < 30; i++) {
        const d = addDays(last30Start, i);
        if (
          isHabitScheduledOnDate(
            d,
            h.startDate,
            h.frequency,
            h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
          )
        ) {
          scheduled30++;
          if (doneDates.has(d)) done30++;
        }
      }

      return {
        ...h,
        dueToday:
          !h.isPaused &&
          !h.isArchived &&
          isHabitScheduledOnDate(
            logicalDate,
            h.startDate,
            h.frequency,
            h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
          ),
        todayCompletion: compMap.get(h.id) ?? null,
        todayEntries: entries.filter((e) => e.habitId === h.id),
        streak: {
          currentStreak: st?.currentStreak ?? 0,
          longestStreak: st?.longestStreak ?? 0,
          totalCompletedDays: st?.totalCompletedDays ?? 0,
          completionRate30d: scheduled30 > 0 ? Math.round((done30 / scheduled30) * 100) : 0,
        },
      };
    });

    res.json({ logicalDate, habits: data });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(habitCreateSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { logicalDate } = await getUserLogicalToday(userId);
    const body = req.body;
    const daysOfWeek =
      body.daysOfWeek && body.daysOfWeek.length > 0
        ? body.daysOfWeek
        : body.frequency === "WEEKLY"
          ? [new Date(`${body.startDate ?? logicalDate}T00:00:00Z`).getUTCDay()]
          : [0, 1, 2, 3, 4, 5, 6];

    const habit = await prisma.habit.create({
      data: {
        userId,
        name: body.name,
        description: body.description,
        category: body.category,
        customCategory: body.customCategory,
        icon: body.icon,
        color: body.color,
        trackingType: body.trackingType,
        frequency: body.frequency,
        targetValue: body.targetValue,
        targetTime: body.targetTime,
        timeComparison: body.timeComparison,
        durationMode: body.durationMode,
        unit: body.unit,
        reminderTime: body.reminderTime,
        startDate: body.startDate ?? logicalDate,
        notes: body.notes,
        schedule: {
          create: {
            daysOfWeek,
            timesPerWeek: body.timesPerWeek ?? null,
          },
        },
        streaks: {
          create: {
            userId,
            streakKey: `HABIT:pending`,
            currentStreak: 0,
            longestStreak: 0,
            totalCompletedDays: 0,
          },
        },
      },
      include: { schedule: true },
    });

    await prisma.personalStreak.updateMany({
      where: { habitId: habit.id, userId },
      data: { streakKey: `HABIT:${habit.id}` },
    });

    res.status(201).json(habit);
  } catch (err) {
    next(err);
  }
});

router.put("/:id", validateBody(habitUpdateSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const id = String(req.params.id);
    const existing = await prisma.habit.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      res.status(404).json({ error: "Habit not found" });
      return;
    }

    const { daysOfWeek, timesPerWeek, ...rest } = req.body;
    const updated = await prisma.habit.update({
      where: { id },
      data: {
        ...rest,
        ...(daysOfWeek !== undefined || timesPerWeek !== undefined
          ? {
              schedule: {
                upsert: {
                  update: {
                    ...(daysOfWeek !== undefined ? { daysOfWeek } : {}),
                    ...(timesPerWeek !== undefined ? { timesPerWeek } : {}),
                  },
                  create: {
                    daysOfWeek: daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
                    timesPerWeek: timesPerWeek ?? null,
                  },
                },
              },
            }
          : {}),
      },
      include: { schedule: true },
    });

    await syncAllPersonalStreaksForUser(userId);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const id = String(req.params.id);
    const existing = await prisma.habit.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      res.status(404).json({ error: "Habit not found" });
      return;
    }
    await prisma.habit.delete({ where: { id } });
    await syncAllPersonalStreaksForUser(userId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/entries", validateBody(logEntrySchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const habitId = String(req.params.id);
    const result = await logHabitEntry({
      userId,
      habitId,
      ...req.body,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/undo", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const habitId = String(req.params.id);
    const result = await undoHabitToday(userId, habitId, req.body?.logicalDate);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/freeze", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const habitId = String(req.params.id);
    const { logicalDate: today } = await getUserLogicalToday(userId);
    const targetDate = req.body?.date ?? today;
    const result = await applyPersonalStreakFreeze(userId, habitId, targetDate);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/leetcode/history", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const entries = await prisma.habitEntry.findMany({
      where: {
        userId,
        habit: { trackingType: "LEETCODE" },
      },
      include: { habit: { select: { name: true, color: true } } },
      orderBy: [{ logicalDate: "desc" }, { createdAt: "desc" }],
    });
    res.json({
      totalSolved: entries.length,
      entries,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/calendar/summary", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const { logicalDate: today } = await getUserLogicalToday(userId);
    const month = typeof req.query.month === "string" ? req.query.month : today.slice(0, 7);
    await syncAllPersonalStreaksForUser(userId);

    const [habits, completions, streaks] = await Promise.all([
      prisma.habit.findMany({
        where: { userId, isArchived: false },
        include: { schedule: true },
      }),
      prisma.habitCompletion.findMany({
        where: { userId },
        orderBy: { logicalDate: "asc" },
      }),
      prisma.personalStreak.findMany({ where: { userId } }),
    ]);

    const overall = streaks.find((s) => s.streakKey === "OVERALL");
    const habitStreaks = habits.map((h) => {
      const s = streaks.find((st) => st.habitId === h.id);
      return {
        habitId: h.id,
        name: h.name,
        color: h.color,
        icon: h.icon,
        isPaused: h.isPaused,
        currentStreak: s?.currentStreak ?? 0,
        longestStreak: s?.longestStreak ?? 0,
        totalCompletedDays: s?.totalCompletedDays ?? 0,
      };
    });

    // Build month calendar days
    const [yr, mo] = month.split("-").map(Number);
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const completionByDate = new Map<string, Set<string>>();
    for (const c of completions) {
      if (c.completed || c.usedFreeze) {
        if (!completionByDate.has(c.logicalDate)) completionByDate.set(c.logicalDate, new Set());
        completionByDate.get(c.logicalDate)!.add(c.habitId);
      }
    }

    const monthDays = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${month}-${String(d).padStart(2, "0")}`;
      const due = habits.filter(
        (h) =>
          !h.isPaused &&
          isHabitScheduledOnDate(
            dateStr,
            h.startDate,
            h.frequency,
            h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
          )
      );
      const doneSet = completionByDate.get(dateStr) ?? new Set();
      const doneCount = due.filter((h) => doneSet.has(h.id)).length;
      const status =
        dateStr > today
          ? "FUTURE"
          : due.length === 0
            ? "REST"
            : doneCount === due.length
              ? "PERFECT"
              : doneCount > 0
                ? "PARTIAL"
                : dateStr < today
                  ? "MISSED"
                  : "PENDING";
      monthDays.push({
        date: dateStr,
        scheduled: due.length,
        completed: doneCount,
        status,
      });
    }

    res.json({
      today,
      month,
      overallStreak: overall ?? {
        currentStreak: 0,
        longestStreak: 0,
        totalCompletedDays: 0,
      },
      habitStreaks,
      monthDays,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
