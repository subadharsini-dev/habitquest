import { TransactionSource } from "@prisma/client";
import {
  addDays,
  getLogicalDate,
  isBeforeChallengeDeadline,
  isHabitScheduledOnDate,
  parseTimeToMinutes,
} from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import {
  evaluateAndUnlockAchievements,
  grantXpAndCoins,
  type TxClient,
} from "./gamification.service.js";

/**
 * COMPLETELY INDEPENDENT FRIENDS & DUO STREAK ENGINE.
 * Never reads or writes Habit, HabitCompletion, or PersonalStreak tables.
 */

export function evaluateDuoEntryCompletion(
  challenge: {
    trackingType: string;
    targetValue: number;
    targetTime: string | null;
    timeComparison: string;
    durationMode: string;
  },
  value: number,
  recordedTime?: string | null
): boolean {
  switch (challenge.trackingType) {
    case "CHECKBOX":
    case "LEETCODE":
      return value >= 1;
    case "NUMERIC":
      return value >= challenge.targetValue;
    case "DURATION":
      return challenge.durationMode === "MAXIMUM"
        ? value <= challenge.targetValue
        : value >= challenge.targetValue;
    case "TIME": {
      if (!recordedTime || !challenge.targetTime) return false;
      const actual = parseTimeToMinutes(recordedTime);
      const target = parseTimeToMinutes(challenge.targetTime);
      return challenge.timeComparison === "AFTER" ? actual >= target : actual <= target;
    }
    default:
      return value >= challenge.targetValue;
  }
}

export async function recalculateDuoStreakTx(
  tx: TxClient,
  challengeId: string,
  todayChallengeDate: string
) {
  const challenge = await tx.duoChallenge.findUnique({
    where: { id: challengeId },
    include: {
      participants: { where: { inviteStatus: "ACCEPTED" } },
      completions: true,
      streak: true,
    },
  });

  if (!challenge) return null;

  const acceptedUsers = challenge.participants.map((p) => p.userId);
  if (acceptedUsers.length < 2 || challenge.status !== "ACTIVE") {
    return challenge.streak;
  }

  const [userA, userB] = acceptedUsers;
  const byDateUser = new Map<string, Set<string>>();
  for (const c of challenge.completions) {
    if (c.completed || c.usedFreeze) {
      if (!byDateUser.has(c.logicalDate)) byDateUser.set(c.logicalDate, new Set());
      byDateUser.get(c.logicalDate)!.add(c.userId);
    }
  }

  let currentStreak = 0;
  let longestStreak = 0;
  let totalSharedDays = 0;
  let lastSharedDate: string | null = null;
  let todayBothDone = false;

  let cursor = challenge.startDate;
  while (cursor <= todayChallengeDate) {
    const scheduled = isHabitScheduledOnDate(
      cursor,
      challenge.startDate,
      challenge.frequency === "WEEKLY" ? "WEEKLY" : "DAILY",
      challenge.daysOfWeek
    );

    const doneUsers = byDateUser.get(cursor);
    const bothCompleted = Boolean(doneUsers && doneUsers.has(userA) && doneUsers.has(userB));

    if (bothCompleted) {
      currentStreak += 1;
      if (currentStreak > longestStreak) longestStreak = currentStreak;
      totalSharedDays += 1;
      lastSharedDate = cursor;
      if (cursor === todayChallengeDate) todayBothDone = true;
    } else if (scheduled && cursor < todayChallengeDate) {
      // Missed scheduled day breaks the mutual duo streak
      currentStreak = 0;
    }

    cursor = addDays(cursor, 1);
  }

  const existingRewardDates = challenge.streak?.rewardAwardedDates ?? [];
  const shouldRewardToday =
    todayBothDone && !existingRewardDates.includes(todayChallengeDate);
  const nextRewardDates = shouldRewardToday
    ? [...existingRewardDates, todayChallengeDate]
    : existingRewardDates;

  const updatedStreak = await tx.duoStreak.upsert({
    where: { challengeId },
    update: {
      currentStreak,
      longestStreak,
      totalSharedDays,
      lastSharedDate,
      lastEvaluatedDate: todayChallengeDate,
      rewardAwardedDates: nextRewardDates,
    },
    create: {
      challengeId,
      currentStreak,
      longestStreak,
      totalSharedDays,
      lastSharedDate,
      lastEvaluatedDate: todayChallengeDate,
      rewardAwardedDates: nextRewardDates,
    },
  });

  // Grant shared bonus XP & Coins to BOTH users strictly once per mutual completion day
  if (shouldRewardToday) {
    for (const uid of [userA, userB]) {
      await grantXpAndCoins(tx, {
        userId: uid,
        xp: 35,
        coins: 15,
        sourceType: TransactionSource.DUO_CHALLENGE,
        sourceId: challengeId,
        idempotencyKey: `duo:${challengeId}:${uid}:${todayChallengeDate}`,
        description: `Mutual Duo Streak completed: ${challenge.title} (${todayChallengeDate})`,
      });
      await tx.notification.create({
        data: {
          userId: uid,
          type: "DUO_COMPLETED",
          title: `Duo Streak! ${challenge.title}`,
          body: `You and your partner both completed today's challenge! Streak is now ${currentStreak} days (+35 XP, +15 coins).`,
          actionUrl: "/friends",
        },
      });
      await evaluateAndUnlockAchievements(tx, uid);
    }
  }

  return { updatedStreak, todayBothDone, shouldRewardToday };
}

export async function recordDuoCompletion(params: {
  challengeId: string;
  actingUserId: string;
  targetUserId?: string;
  value?: number;
  note?: string;
  recordedTime?: string;
  leetcodeInfo?: Record<string, unknown>;
  clientSyncId?: string;
  now?: Date;
}) {
  const {
    challengeId,
    actingUserId,
    targetUserId,
    value = 1,
    note,
    recordedTime,
    leetcodeInfo,
    clientSyncId,
    now = new Date(),
  } = params;

  // Test Case 6: Reject any attempt by one user to mark another user's completion
  if (targetUserId && targetUserId !== actingUserId) {
    const err = new Error("Forbidden: You cannot mark completion for your partner.");
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  return prisma.$transaction(async (tx) => {
    const challenge = await tx.duoChallenge.findUnique({
      where: { id: challengeId },
      include: { participants: true, streak: true },
    });

    if (!challenge) {
      const err = new Error("Duo challenge not found");
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }

    const participant = challenge.participants.find(
      (p) => p.userId === actingUserId && p.inviteStatus === "ACCEPTED"
    );
    if (!participant) {
      const err = new Error("You are not an active participant in this duo challenge");
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }

    if (challenge.status !== "ACTIVE") {
      const err = new Error(`Challenge is currently ${challenge.status.toLowerCase()}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const logicalDate = getLogicalDate(now, challenge.timezone, "00:00");
    if (logicalDate < challenge.startDate) {
      const err = new Error(`Challenge starts on ${challenge.startDate}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (!isBeforeChallengeDeadline(now, challenge.timezone, logicalDate, challenge.dailyDeadline)) {
      const err = new Error(`Daily deadline (${challenge.dailyDeadline} ${challenge.timezone}) has passed for ${logicalDate}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (clientSyncId) {
      const syncedAlready = await tx.duoCompletion.findUnique({
        where: { clientSyncId },
      });
      if (syncedAlready) {
        const err = new Error("Duplicate offline sync ignored");
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
    }

    const existing = await tx.duoCompletion.findUnique({
      where: {
        challengeId_userId_logicalDate: {
          challengeId,
          userId: actingUserId,
          logicalDate,
        },
      },
    });

    // Test Case 7: Prevent duplicate completion and duplicate rewards
    if (existing?.completed) {
      const err = new Error("You have already completed this duo challenge for today.");
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    const nextValue =
      challenge.trackingType === "NUMERIC" && existing
        ? existing.value + value
        : value;

    const isCompleted = evaluateDuoEntryCompletion(challenge, nextValue, recordedTime);

    const completion = await tx.duoCompletion.upsert({
      where: {
        challengeId_userId_logicalDate: {
          challengeId,
          userId: actingUserId,
          logicalDate,
        },
      },
      update: {
        value: nextValue,
        note: note ?? existing?.note,
        recordedTime: recordedTime ?? existing?.recordedTime,
        leetcodeInfo: leetcodeInfo ? (leetcodeInfo as object) : undefined,
        completed: isCompleted,
        clientSyncId,
        completedAt: now,
      },
      create: {
        challengeId,
        userId: actingUserId,
        logicalDate,
        value: nextValue,
        note,
        recordedTime,
        leetcodeInfo: leetcodeInfo ? (leetcodeInfo as object) : undefined,
        completed: isCompleted,
        clientSyncId,
        completedAt: now,
      },
    });

    const streakResult = await recalculateDuoStreakTx(tx, challengeId, logicalDate);
    return {
      completion,
      logicalDate,
      streak: streakResult && "updatedStreak" in streakResult ? streakResult.updatedStreak : streakResult,
      mutualCelebration: Boolean(streakResult && "shouldRewardToday" in streakResult && streakResult.shouldRewardToday),
    };
  });
}

export async function applyDuoStreakFreeze(
  userId: string,
  challengeId: string,
  targetDate: string,
  now: Date = new Date()
) {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId } });
    if (!profile || profile.duoStreakFreezes < 1) {
      throw new Error("No duo streak freezes available. Purchase one in the Reward Shop!");
    }

    const challenge = await tx.duoChallenge.findUnique({
      where: { id: challengeId },
      include: { participants: true },
    });
    if (!challenge || !challenge.participants.some((p) => p.userId === userId && p.inviteStatus === "ACCEPTED")) {
      throw new Error("Duo challenge not found");
    }

    const today = getLogicalDate(now, challenge.timezone, "00:00");
    if (targetDate > today) throw new Error("Cannot freeze a future date");

    await tx.profile.update({
      where: { userId },
      data: { duoStreakFreezes: { decrement: 1 } },
    });

    await tx.duoCompletion.upsert({
      where: {
        challengeId_userId_logicalDate: {
          challengeId,
          userId,
          logicalDate: targetDate,
        },
      },
      update: { usedFreeze: true },
      create: {
        challengeId,
        userId,
        logicalDate: targetDate,
        value: 0,
        completed: false,
        usedFreeze: true,
      },
    });

    const streakRes = await recalculateDuoStreakTx(tx, challengeId, today);
    return { streak: streakRes, remainingDuoFreezes: profile.duoStreakFreezes - 1 };
  });
}
