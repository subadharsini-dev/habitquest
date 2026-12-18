import { TransactionSource } from "@prisma/client";
import { parseTimeToMinutes } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import {
  evaluateAndUnlockAchievements,
  grantXpAndCoins,
  type TxClient,
} from "./gamification.service.js";
import {
  getUserLogicalToday,
  recalculateHabitStreakTx,
  recalculateOverallPersonalStreakTx,
} from "./personalStreak.service.js";
import { syncAutomaticGoalsTx } from "./goal.service.js";

export function evaluateHabitCompletionStatus(
  habit: {
    trackingType: string;
    targetValue: number;
    targetTime: string | null;
    timeComparison: string;
    durationMode: string;
  },
  totalValue: number,
  recordedTime?: string | null
): boolean {
  switch (habit.trackingType) {
    case "CHECKBOX":
    case "LEETCODE":
      return totalValue >= habit.targetValue;
    case "NUMERIC":
      return totalValue >= habit.targetValue;
    case "DURATION":
      return habit.durationMode === "MAXIMUM"
        ? totalValue <= habit.targetValue
        : totalValue >= habit.targetValue;
    case "TIME": {
      if (!recordedTime || !habit.targetTime) return false;
      const actual = parseTimeToMinutes(recordedTime);
      const target = parseTimeToMinutes(habit.targetTime);
      return habit.timeComparison === "AFTER" ? actual >= target : actual <= target;
    }
    default:
      return totalValue >= habit.targetValue;
  }
}

export interface LogHabitEntryInput {
  userId: string;
  habitId: string;
  value?: number;
  note?: string;
  recordedTime?: string;
  leetcodeNumber?: number;
  leetcodeTitle?: string;
  leetcodeDifficulty?: string;
  leetcodeTopic?: string;
  leetcodeUrl?: string;
  leetcodeLang?: string;
  leetcodeCode?: string;
  leetcodeApproach?: string;
  logicalDateOverride?: string;
  clientSyncId?: string;
  now?: Date;
}

export async function logHabitEntry(input: LogHabitEntryInput) {
  const {
    userId,
    habitId,
    value = 1,
    note,
    recordedTime,
    leetcodeNumber,
    leetcodeTitle,
    leetcodeDifficulty,
    leetcodeTopic,
    leetcodeUrl,
    leetcodeLang,
    leetcodeCode,
    leetcodeApproach,
    logicalDateOverride,
    clientSyncId,
    now = new Date(),
  } = input;

  const { logicalDate: today } = await getUserLogicalToday(userId, now);
  const logicalDate = logicalDateOverride ?? today;

  return prisma.$transaction(async (tx: TxClient) => {
    const habit = await tx.habit.findUnique({
      where: { id: habitId },
      include: { schedule: true },
    });
    if (!habit || habit.userId !== userId) {
      const err = new Error("Habit not found");
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    if (habit.isArchived) {
      const err = new Error("Cannot log entries for an archived habit");
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (clientSyncId) {
      const dupSync = await tx.habitEntry.findUnique({ where: { clientSyncId } });
      if (dupSync) {
        const err = new Error("Duplicate offline sync ignored");
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
    }

    const existingCompletion = await tx.habitCompletion.findUnique({
      where: { habitId_logicalDate: { habitId, logicalDate } },
    });

    // Prevent duplicate completion for single-shot CHECKBOX habits
    if (habit.trackingType === "CHECKBOX" && existingCompletion?.completed) {
      const err = new Error("Habit is already completed for this day.");
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    // For TIME habits, prevent duplicate submission if already recorded and completed unless explicitly updated via edit
    if (habit.trackingType === "TIME" && existingCompletion?.completed && !recordedTime) {
      const err = new Error("Time-based habit already completed for this day.");
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    // Determine stored value for TIME vs additive types
    const entryValue =
      habit.trackingType === "TIME" && recordedTime
        ? parseTimeToMinutes(recordedTime)
        : value;

    const entry = await tx.habitEntry.create({
      data: {
        habitId,
        userId,
        logicalDate,
        value: entryValue,
        note,
        recordedTime,
        leetcodeNumber,
        leetcodeTitle,
        leetcodeDifficulty,
        leetcodeTopic,
        leetcodeUrl,
        leetcodeLang,
        leetcodeCode,
        leetcodeApproach,
        clientSyncId,
      },
    });

    // Compute totalValue across all entries on that logicalDate
    const dayEntries = await tx.habitEntry.findMany({
      where: { habitId, logicalDate },
      orderBy: { createdAt: "asc" },
    });

    let totalValue = 0;
    let latestRecordedTime = recordedTime ?? null;
    if (habit.trackingType === "TIME") {
      const last = dayEntries[dayEntries.length - 1];
      totalValue = last?.value ?? entryValue;
      latestRecordedTime = last?.recordedTime ?? recordedTime ?? null;
    } else if (habit.trackingType === "CHECKBOX") {
      totalValue = dayEntries.length > 0 ? 1 : 0;
    } else if (habit.trackingType === "LEETCODE") {
      totalValue = dayEntries.length;
    } else {
      // NUMERIC and DURATION accumulate all entries for the day
      totalValue = dayEntries.reduce((sum, e) => sum + e.value, 0);
    }

    const isCompleted = evaluateHabitCompletionStatus(
      habit,
      totalValue,
      latestRecordedTime
    );

    const completion = await tx.habitCompletion.upsert({
      where: { habitId_logicalDate: { habitId, logicalDate } },
      update: {
        totalValue,
        targetValue: habit.targetValue,
        completed: isCompleted,
        completedAt: now,
      },
      create: {
        habitId,
        userId,
        logicalDate,
        totalValue,
        targetValue: habit.targetValue,
        completed: isCompleted,
        completedAt: now,
      },
    });

    let xpGranted = false;
    let coinsGranted = false;
    let leveledUp = false;
    let newLevel = 1;

    if (isCompleted && !completion.xpAwarded) {
      const xpAmount = habit.trackingType === "LEETCODE" ? 30 : 20;
      const coinAmount = habit.trackingType === "LEETCODE" ? 12 : 8;
      const rewardRes = await grantXpAndCoins(tx, {
        userId,
        xp: xpAmount,
        coins: coinAmount,
        sourceType: TransactionSource.HABIT,
        sourceId: habitId,
        idempotencyKey: `habit:${habitId}:${logicalDate}`,
        description: `Completed personal habit: ${habit.name} (${logicalDate})`,
      });
      xpGranted = rewardRes.xpGranted;
      coinsGranted = rewardRes.coinsGranted;
      leveledUp = rewardRes.leveledUp;
      newLevel = rewardRes.newLevel;

      await tx.habitCompletion.update({
        where: { id: completion.id },
        data: { xpAwarded: true, coinsAwarded: true },
      });
    }

    const habitStreak = await recalculateHabitStreakTx(tx, habitId, userId, today);
    const overallStreak = await recalculateOverallPersonalStreakTx(tx, userId, today);

    if (isCompleted) {
      await syncAutomaticGoalsTx(tx, userId, habit, logicalDate, overallStreak?.currentStreak ?? 0);
    }

    const unlockedAchievements = await evaluateAndUnlockAchievements(tx, userId);

    return {
      entry,
      completion: { ...completion, completed: isCompleted, totalValue },
      habitStreak,
      overallStreak,
      reward: { xpGranted, coinsGranted, leveledUp, newLevel, unlockedAchievements },
    };
  });
}

export async function undoHabitToday(
  userId: string,
  habitId: string,
  logicalDateOverride?: string,
  now: Date = new Date()
) {
  const { logicalDate: today } = await getUserLogicalToday(userId, now);
  const logicalDate = logicalDateOverride ?? today;

  return prisma.$transaction(async (tx) => {
    const habit = await tx.habit.findUnique({ where: { id: habitId } });
    if (!habit || habit.userId !== userId) {
      const err = new Error("Habit not found");
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }

    await tx.habitEntry.deleteMany({
      where: { habitId, userId, logicalDate },
    });

    await tx.habitCompletion.deleteMany({
      where: { habitId, userId, logicalDate, usedFreeze: false },
    });

    const habitStreak = await recalculateHabitStreakTx(tx, habitId, userId, today);
    const overallStreak = await recalculateOverallPersonalStreakTx(tx, userId, today);
    return { logicalDate, habitStreak, overallStreak };
  });
}
