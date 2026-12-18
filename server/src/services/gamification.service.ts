import { Prisma, TransactionSource } from "@prisma/client";

export type TxClient = Prisma.TransactionClient;

export function calculateLevelFromXp(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  // Progressive curve: Level 1 = 0..100, Level 2 = 100..250, Level 3 = 250..450 ...
  let level = 1;
  let floorXp = 0;
  let span = 100;
  while (totalXp >= floorXp + span) {
    floorXp += span;
    level += 1;
    span = 100 + (level - 1) * 50;
  }
  const currentLevelXp = totalXp - floorXp;
  const nextLevelXp = span;
  const progressPct = Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100));
  return { level, currentLevelXp, nextLevelXp, progressPct };
}

export interface RewardGrantResult {
  xpAdded: number;
  coinsAdded: number;
  leveledUp: boolean;
  newLevel: number;
  unlockedAchievements: Array<{ code: string; title: string; icon: string; xpReward: number; coinReward: number }>;
}

export async function grantXpAndCoins(
  tx: TxClient,
  params: {
    userId: string;
    xp: number;
    coins: number;
    sourceType: TransactionSource;
    sourceId: string;
    idempotencyKey: string;
    description: string;
  }
): Promise<{ xpGranted: boolean; coinsGranted: boolean; leveledUp: boolean; newLevel: number }> {
  const { userId, xp, coins, sourceType, sourceId, idempotencyKey, description } = params;
  let xpGranted = false;
  let coinsGranted = false;

  const settings = await tx.userSettings.findUnique({ where: { userId } });
  const multiplier = settings?.xpBonusMultiplier ?? 1.0;
  const finalXp = Math.max(0, Math.round(xp * multiplier));

  if (finalXp > 0) {
    const existingXp = await tx.xPTransaction.findUnique({
      where: { idempotencyKey: `xp:${idempotencyKey}` },
    });
    if (!existingXp) {
      await tx.xPTransaction.create({
        data: {
          userId,
          amount: finalXp,
          sourceType,
          sourceId,
          idempotencyKey: `xp:${idempotencyKey}`,
          description,
        },
      });
      xpGranted = true;
    }
  }

  if (coins > 0) {
    const existingCoin = await tx.coinTransaction.findUnique({
      where: { idempotencyKey: `coin:${idempotencyKey}` },
    });
    if (!existingCoin) {
      await tx.coinTransaction.create({
        data: {
          userId,
          amount: coins,
          sourceType,
          sourceId,
          idempotencyKey: `coin:${idempotencyKey}`,
          description,
        },
      });
      coinsGranted = true;
    }
  }

  const profile = await tx.profile.findUnique({ where: { userId } });
  const oldLevel = profile?.level ?? 1;
  const newTotalXp = (profile?.totalXp ?? 0) + (xpGranted ? finalXp : 0);
  const newCoins = (profile?.coins ?? 0) + (coinsGranted ? coins : 0);
  const { level: newLevel } = calculateLevelFromXp(newTotalXp);

  if (xpGranted || coinsGranted) {
    await tx.profile.update({
      where: { userId },
      data: {
        totalXp: newTotalXp,
        coins: newCoins,
        level: newLevel,
      },
    });
  }

  return {
    xpGranted,
    coinsGranted,
    leveledUp: newLevel > oldLevel,
    newLevel,
  };
}

export async function evaluateAndUnlockAchievements(
  tx: TxClient,
  userId: string
): Promise<Array<{ code: string; title: string; icon: string; xpReward: number; coinReward: number }>> {
  const allAchievements = await tx.achievement.findMany();
  if (allAchievements.length === 0) return [];

  const unlockedRows = await tx.userAchievement.findMany({
    where: { userId },
    select: { achievementId: true },
  });
  const alreadyUnlocked = new Set(unlockedRows.map((u) => u.achievementId));

  // Gather user metrics independently
  const [
    totalPersonalCompletions,
    personalStreaks,
    leetcodeEntries,
    timeCompletions,
    numericCompletions,
    duoParticipations,
  ] = await Promise.all([
    tx.habitCompletion.count({ where: { userId, completed: true } }),
    tx.personalStreak.findMany({ where: { userId } }),
    tx.habitEntry.count({
      where: { userId, leetcodeNumber: { not: null } },
    }),
    tx.habitCompletion.count({
      where: { userId, completed: true, habit: { trackingType: "TIME" } },
    }),
    tx.habitCompletion.count({
      where: { userId, completed: true, habit: { trackingType: "NUMERIC" } },
    }),
    tx.duoParticipant.findMany({
      where: { userId, inviteStatus: "ACCEPTED" },
      include: { challenge: { include: { streak: true } } },
    }),
  ]);

  const maxPersonalStreak = personalStreaks.reduce(
    (max, s) => Math.max(max, s.longestStreak, s.currentStreak),
    0
  );
  const overallStreakRow = personalStreaks.find((s) => s.streakKey === "OVERALL");
  const maxOverallStreak = Math.max(
    overallStreakRow?.longestStreak ?? 0,
    overallStreakRow?.currentStreak ?? 0
  );
  const maxDuoStreak = duoParticipations.reduce(
    (max, p) => Math.max(max, p.challenge.streak?.longestStreak ?? 0, p.challenge.streak?.currentStreak ?? 0),
    0
  );
  const duoCodingDays = duoParticipations.reduce((sum, p) => {
    if (p.challenge.trackingType === "LEETCODE") {
      return sum + (p.challenge.streak?.totalSharedDays ?? 0);
    }
    return sum;
  }, 0);

  const newlyUnlocked: Array<{
    code: string;
    title: string;
    icon: string;
    xpReward: number;
    coinReward: number;
  }> = [];

  for (const ach of allAchievements) {
    if (alreadyUnlocked.has(ach.id)) continue;

    let met = false;
    switch (ach.conditionType) {
      case "TOTAL_COMPLETIONS":
        met = totalPersonalCompletions >= ach.conditionValue;
        break;
      case "PERSONAL_STREAK":
        met = maxPersonalStreak >= ach.conditionValue;
        break;
      case "OVERALL_STREAK":
        met = maxOverallStreak >= ach.conditionValue;
        break;
      case "LEETCODE_SOLVED":
        met = leetcodeEntries >= ach.conditionValue;
        break;
      case "TIME_HABIT_COUNT":
        met = timeCompletions >= ach.conditionValue;
        break;
      case "NUMERIC_HABIT_COUNT":
        met = numericCompletions >= ach.conditionValue;
        break;
      case "DUO_STREAK":
        met = maxDuoStreak >= ach.conditionValue;
        break;
      case "DUO_CODING_DAYS":
        met = duoCodingDays >= ach.conditionValue;
        break;
    }

    if (met) {
      await tx.userAchievement.create({
        data: { userId, achievementId: ach.id },
      });
      await grantXpAndCoins(tx, {
        userId,
        xp: ach.xpReward,
        coins: ach.coinReward,
        sourceType: TransactionSource.ACHIEVEMENT,
        sourceId: ach.id,
        idempotencyKey: `achievement:${userId}:${ach.code}`,
        description: `Unlocked badge: ${ach.title}`,
      });
      await tx.notification.create({
        data: {
          userId,
          type: "ACHIEVEMENT",
          title: `Badge Unlocked: ${ach.title}!`,
          body: `${ach.description} (+${ach.xpReward} XP, +${ach.coinReward} coins)`,
          actionUrl: "/achievements",
        },
      });
      newlyUnlocked.push({
        code: ach.code,
        title: ach.title,
        icon: ach.icon,
        xpReward: ach.xpReward,
        coinReward: ach.coinReward,
      });
    }
  }

  return newlyUnlocked;
}
