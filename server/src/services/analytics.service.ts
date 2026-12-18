import { addDays, diffDays, isHabitScheduledOnDate } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import { getUserLogicalToday } from "./personalStreak.service.js";

export async function getUserAnalytics(params: {
  userId: string;
  range?: "7d" | "30d" | "90d" | "custom";
  from?: string;
  to?: string;
}) {
  const { userId, range = "30d", from, to } = params;
  const { logicalDate: today } = await getUserLogicalToday(userId);

  const endDate = to || today;
  let startDate = from;
  if (!startDate) {
    const daysBack = range === "7d" ? 6 : range === "90d" ? 89 : 29;
    startDate = addDays(endDate, -daysBack);
  }

  const heatmapStart = addDays(today, -179); // 180-day contribution heatmap

  const [habits, completions, entries, xpTransactions, personalStreaks] =
    await Promise.all([
      prisma.habit.findMany({
        where: { userId, isArchived: false },
        include: { schedule: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.habitCompletion.findMany({
        where: {
          userId,
          logicalDate: { gte: heatmapStart < startDate ? heatmapStart : startDate, lte: endDate },
        },
      }),
      prisma.habitEntry.findMany({
        where: {
          userId,
          logicalDate: { gte: startDate, lte: endDate },
        },
        include: { habit: { select: { name: true, trackingType: true, unit: true, durationMode: true, timeComparison: true } } },
        orderBy: { logicalDate: "asc" },
      }),
      prisma.xPTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.personalStreak.findMany({ where: { userId } }),
    ]);

  // 1. Daily completion series for selected range
  const totalDays = Math.max(1, diffDays(startDate, endDate) + 1);
  const dailySeries: Array<{
    date: string;
    completed: number;
    scheduled: number;
    rate: number;
  }> = [];

  const completionMap = new Map<string, Set<string>>();
  for (const c of completions) {
    if (c.completed || c.usedFreeze) {
      if (!completionMap.has(c.logicalDate)) completionMap.set(c.logicalDate, new Set());
      completionMap.get(c.logicalDate)!.add(c.habitId);
    }
  }

  let totalScheduledSlots = 0;
  let totalCompletedSlots = 0;

  for (let i = 0; i < totalDays; i++) {
    const d = addDays(startDate, i);
    const due = habits.filter(
      (h) =>
        !h.isPaused &&
        isHabitScheduledOnDate(
          d,
          h.startDate,
          h.frequency,
          h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
        )
    );
    const doneSet = completionMap.get(d) ?? new Set<string>();
    const doneCount = due.filter((h) => doneSet.has(h.id)).length;
    totalScheduledSlots += due.length;
    totalCompletedSlots += doneCount;

    dailySeries.push({
      date: d,
      completed: doneCount,
      scheduled: due.length,
      rate: due.length > 0 ? Math.round((doneCount / due.length) * 100) : 0,
    });
  }

  // 2. GitHub-style Contribution Heatmap (180 days)
  const heatmap: Array<{ date: string; count: number; level: number }> = [];
  for (let i = 0; i < 180; i++) {
    const d = addDays(heatmapStart, i);
    const count = completionMap.get(d)?.size ?? 0;
    const dueCount = Math.max(
      1,
      habits.filter(
        (h) =>
          !h.isPaused &&
          isHabitScheduledOnDate(
            d,
            h.startDate,
            h.frequency,
            h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
          )
      ).length
    );
    const ratio = count / dueCount;
    const level = count === 0 ? 0 : ratio >= 1 ? 4 : ratio >= 0.66 ? 3 : ratio >= 0.33 ? 2 : 1;
    heatmap.push({ date: d, count, level });
  }

  // 3. Individual Habit Performance
  const habitPerformance = habits.map((h) => {
    let scheduledDays = 0;
    let completedDays = 0;
    for (let i = 0; i < totalDays; i++) {
      const d = addDays(startDate, i);
      if (
        isHabitScheduledOnDate(
          d,
          h.startDate,
          h.frequency,
          h.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6]
        )
      ) {
        scheduledDays++;
        if (completionMap.get(d)?.has(h.id)) completedDays++;
      }
    }
    const streak = personalStreaks.find((s) => s.habitId === h.id);
    return {
      id: h.id,
      name: h.name,
      category: h.category,
      trackingType: h.trackingType,
      color: h.color,
      scheduledDays,
      completedDays,
      completionRate: scheduledDays > 0 ? Math.round((completedDays / scheduledDays) * 100) : 0,
      currentStreak: streak?.currentStreak ?? 0,
      longestStreak: streak?.longestStreak ?? 0,
    };
  });

  // 4. Water, Wake-up time, Screen-time trends, LeetCode history
  const waterByDate = new Map<string, number>();
  const wakeUpTrends: Array<{ date: string; time: string; minutes: number; habitName: string }> = [];
  const screenTimeByDate = new Map<string, number>();
  const leetcodeHistory: Array<{
    id: string;
    date: string;
    number: number | null;
    title: string | null;
    difficulty: string | null;
    topic: string | null;
    language: string | null;
    url: string | null;
    approach: string | null;
  }> = [];

  for (const e of entries) {
    const nameLower = e.habit.name.toLowerCase();
    const unitLower = (e.habit.unit ?? "").toLowerCase();
    if (
      e.habit.trackingType === "NUMERIC" &&
      (nameLower.includes("water") || nameLower.includes("hydrat") || unitLower === "ml" || unitLower === "l")
    ) {
      waterByDate.set(e.logicalDate, (waterByDate.get(e.logicalDate) ?? 0) + e.value);
    }
    if (e.habit.trackingType === "TIME" && e.recordedTime) {
      wakeUpTrends.push({
        date: e.logicalDate,
        time: e.recordedTime,
        minutes: e.value,
        habitName: e.habit.name,
      });
    }
    if (
      e.habit.trackingType === "DURATION" &&
      (e.habit.durationMode === "MAXIMUM" || nameLower.includes("screen"))
    ) {
      screenTimeByDate.set(e.logicalDate, (screenTimeByDate.get(e.logicalDate) ?? 0) + e.value);
    }
    if (e.habit.trackingType === "LEETCODE") {
      leetcodeHistory.push({
        id: e.id,
        date: e.logicalDate,
        number: e.leetcodeNumber,
        title: e.leetcodeTitle,
        difficulty: e.leetcodeDifficulty,
        topic: e.leetcodeTopic,
        language: e.leetcodeLang,
        url: e.leetcodeUrl,
        approach: e.leetcodeApproach,
      });
    }
  }

  // 5. XP Progression
  const xpByDate = new Map<string, number>();
  for (const tx of xpTransactions) {
    const d = tx.createdAt.toISOString().slice(0, 10);
    if (d >= startDate && d <= endDate) {
      xpByDate.set(d, (xpByDate.get(d) ?? 0) + tx.amount);
    }
  }

  const xpTrend: Array<{ date: string; xp: number }> = [];
  for (let i = 0; i < totalDays; i++) {
    const d = addDays(startDate, i);
    xpTrend.push({ date: d, xp: xpByDate.get(d) ?? 0 });
  }

  const consistencyScore =
    totalScheduledSlots > 0
      ? Math.round((totalCompletedSlots / totalScheduledSlots) * 100)
      : 0;

  return {
    range: { startDate, endDate, today },
    consistencyScore,
    totalCompletedSlots,
    totalScheduledSlots,
    dailySeries,
    heatmap,
    habitPerformance,
    waterTrend: Array.from(waterByDate.entries()).map(([date, amount]) => ({ date, amount })),
    wakeUpTrends,
    screenTimeTrend: Array.from(screenTimeByDate.entries()).map(([date, minutes]) => ({
      date,
      minutes,
    })),
    leetcodeHistory: leetcodeHistory.reverse(),
    leetcodeStats: {
      totalSolved: leetcodeHistory.length,
      easy: leetcodeHistory.filter((l) => l.difficulty === "EASY").length,
      medium: leetcodeHistory.filter((l) => l.difficulty === "MEDIUM").length,
      hard: leetcodeHistory.filter((l) => l.difficulty === "HARD").length,
    },
    xpTrend,
  };
}
