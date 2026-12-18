import { TransactionSource } from "@prisma/client";
import {
  addDays,
  getLogicalDate,
  isHabitScheduledOnDate,
} from "../lib/dates.js";
import {
  evaluateAndUnlockAchievements,
  grantXpAndCoins,
  type TxClient,
} from "./gamification.service.js";
import { prisma } from "../lib/prisma.js";

/**
 * COMPLETELY INDEPENDENT PERSONAL STREAK ENGINE.
 * Never reads or writes DuoChallenge, DuoCompletion, or DuoStreak tables.
 */

export async function getUserLogicalToday(userId: string, now: Date = new Date()): Promise<{
  logicalDate: string;
  timezone: string;
  dailyResetTime: string;
}> {
  const [profile, settings] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId } }),
  ]);
  const timezone = profile?.timezone || "Asia/Kolkata";
  const dailyResetTime = settings?.dailyResetTime || "00:00";
  return {
    logicalDate: getLogicalDate(now, timezone, dailyResetTime),
    timezone,
    dailyResetTime,
  };
}

export async function recalculateHabitStreakTx(
  tx: TxClient,
  habitId: string,
  userId: string,
  todayLogicalDate: string
) {
  const habit = await tx.habit.findUnique({
    where: { id: habitId },
    include: { schedule: true },
  });
  if (!habit || habit.userId !== userId) return null;

  const completions = await tx.habitCompletion.findMany({
    where: {
      habitId,
      userId,
      OR: [{ completed: true }, { usedFreeze: true }],
    },
    orderBy: { logicalDate: "asc" },
  });

  const completedSet = new Set(completions.map((c) => c.logicalDate));
  const daysOfWeek = habit.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6];

  let currentStreak = 0;
  let longestStreak = 0;
  let totalCompletedDays = completions.filter((c) => c.completed).length;
  let lastCompletedDate: string | null = null;

  // Determine evaluation start date (earliest of habit.startDate or earliest completion)
  let cursor = habit.startDate;
  if (completions.length > 0 && completions[0].logicalDate < cursor) {
    cursor = completions[0].logicalDate;
  }

  if (cursor <= todayLogicalDate) {
    while (cursor <= todayLogicalDate) {
      const scheduled = isHabitScheduledOnDate(
        cursor,
        habit.startDate,
        habit.frequency,
        daysOfWeek
      );

      if (completedSet.has(cursor)) {
        currentStreak += 1;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
        lastCompletedDate = cursor;
      } else if (scheduled && !habit.isPaused && !habit.isArchived) {
        // Only break on PAST missed scheduled days; today is still active until reset
        if (cursor < todayLogicalDate) {
          currentStreak = 0;
        }
      }

      cursor = addDays(cursor, 1);
    }
  }

  return tx.personalStreak.upsert({
    where: { userId_streakKey: { userId, streakKey: `HABIT:${habitId}` } },
    update: {
      habitId,
      currentStreak,
      longestStreak,
      totalCompletedDays,
      lastCompletedDate,
      lastEvaluatedDate: todayLogicalDate,
    },
    create: {
      userId,
      habitId,
      streakKey: `HABIT:${habitId}`,
      currentStreak,
      longestStreak,
      totalCompletedDays,
      lastCompletedDate,
      lastEvaluatedDate: todayLogicalDate,
    },
  });
}

export async function recalculateOverallPersonalStreakTx(
  tx: TxClient,
  userId: string,
  todayLogicalDate: string
) {
  // Paused and archived habits are excluded from personal overall daily streak!
  const activeHabits = await tx.habit.findMany({
    where: { userId, isPaused: false, isArchived: false },
    include: { schedule: true },
  });

  if (activeHabits.length === 0) {
    return tx.personalStreak.upsert({
      where: { userId_streakKey: { userId, streakKey: "OVERALL" } },
      update: {
        lastEvaluatedDate: todayLogicalDate,
      },
      create: {
        userId,
        habitId: null,
        streakKey: "OVERALL",
        currentStreak: 0,
        longestStreak: 0,
        totalCompletedDays: 0,
        lastCompletedDate: null,
        lastEvaluatedDate: todayLogicalDate,
      },
    });
  }

  const completions = await tx.habitCompletion.findMany({
    where: {
      userId,
      habitId: { in: activeHabits.map((h) => h.id) },
      OR: [{ completed: true }, { usedFreeze: true }],
    },
  });

  const completedByDate = new Map<string, Set<string>>();
  for (const c of completions) {
    if (!completedByDate.has(c.logicalDate)) {
      completedByDate.set(c.logicalDate, new Set());
    }
    completedByDate.get(c.logicalDate)!.add(c.habitId);
  }

  let earliestStart = activeHabits[0].startDate;
  for (const h of activeHabits) {
    if (h.startDate < earliestStart) earliestStart = h.startDate;
  }

  let currentStreak = 0;
  let longestStreak = 0;
  let totalCompletedDays = 0;
  let lastCompletedDate: string | null = null;
  let todayAllCompleted = false;

  let cursor = earliestStart;
  while (cursor <= todayLogicalDate) {
    const dueHabits = activeHabits.filter((h) =>
      isHabitScheduledOnDate(
        cursor,
        h.startDate,
        h.frequency,
        h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
      )
    );

    if (dueHabits.length > 0) {
      const doneSet = completedByDate.get(cursor) ?? new Set<string>();
      const allDone = dueHabits.every((h) => doneSet.has(h.id));

      if (allDone) {
        currentStreak += 1;
        if (currentStreak > longestStreak) longestStreak = currentStreak;
        totalCompletedDays += 1;
        lastCompletedDate = cursor;
        if (cursor === todayLogicalDate) todayAllCompleted = true;
      } else if (cursor < todayLogicalDate) {
        currentStreak = 0;
      }
    }

    cursor = addDays(cursor, 1);
  }

  const saved = await tx.personalStreak.upsert({
    where: { userId_streakKey: { userId, streakKey: "OVERALL" } },
    update: {
      currentStreak,
      longestStreak,
      totalCompletedDays,
      lastCompletedDate,
      lastEvaluatedDate: todayLogicalDate,
    },
    create: {
      userId,
      habitId: null,
      streakKey: "OVERALL",
      currentStreak,
      longestStreak,
      totalCompletedDays,
      lastCompletedDate,
      lastEvaluatedDate: todayLogicalDate,
    },
  });

  // Award Daily Perfect Bonus XP once per day if all due personal habits completed today
  if (todayAllCompleted) {
    await grantXpAndCoins(tx, {
      userId,
      xp: 30,
      coins: 10,
      sourceType: TransactionSource.DAILY_BONUS,
      sourceId: todayLogicalDate,
      idempotencyKey: `daily_bonus:${userId}:${todayLogicalDate}`,
      description: `Completed all daily habits on ${todayLogicalDate}`,
    });
  }

  return saved;
}

export async function syncAllPersonalStreaksForUser(
  userId: string,
  now: Date = new Date()
) {
  const { logicalDate } = await getUserLogicalToday(userId, now);
  return prisma.$transaction(async (tx) => {
    const habits = await tx.habit.findMany({
      where: { userId, isArchived: false },
      select: { id: true },
    });
    for (const h of habits) {
      await recalculateHabitStreakTx(tx, h.id, userId, logicalDate);
    }
    const overall = await recalculateOverallPersonalStreakTx(tx, userId, logicalDate);
    await evaluateAndUnlockAchievements(tx, userId);
    return { logicalDate, overall };
  });
}

export async function applyPersonalStreakFreeze(
  userId: string,
  habitId: string,
  targetDate: string,
  now: Date = new Date()
) {
  const { logicalDate: today } = await getUserLogicalToday(userId, now);
  if (targetDate > today) {
    throw new Error("Cannot freeze a future date");
  }

  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId } });
    if (!profile || profile.personalStreakFreezes < 1) {
      throw new Error("No personal streak freezes available. Purchase one in the Reward Shop!");
    }

    const habit = await tx.habit.findUnique({ where: { id: habitId } });
    if (!habit || habit.userId !== userId) {
      throw new Error("Habit not found");
    }

    const existing = await tx.habitCompletion.findUnique({
      where: { habitId_logicalDate: { habitId, logicalDate: targetDate } },
    });
    if (existing?.completed || existing?.usedFreeze) {
      throw new Error("This day is already completed or frozen");
    }

    await tx.profile.update({
      where: { userId },
      data: { personalStreakFreezes: { decrement: 1 } },
    });

    await tx.habitCompletion.upsert({
      where: { habitId_logicalDate: { habitId, logicalDate: targetDate } },
      update: { usedFreeze: true, completed: false },
      create: {
        habitId,
        userId,
        logicalDate: targetDate,
        totalValue: 0,
        targetValue: habit.targetValue,
        completed: false,
        usedFreeze: true,
      },
    });

    const habitStreak = await recalculateHabitStreakTx(tx, habitId, userId, today);
    const overallStreak = await recalculateOverallPersonalStreakTx(tx, userId, today);
    return { habitStreak, overallStreak, remainingFreezes: profile.personalStreakFreezes - 1 };
  });
}
