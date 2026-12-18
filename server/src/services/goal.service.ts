import { GoalStatus, TransactionSource } from "@prisma/client";
import { getMonthKey } from "../lib/dates.js";
import { grantXpAndCoins, type TxClient } from "./gamification.service.js";
import { prisma } from "../lib/prisma.js";

export async function syncAutomaticGoalsTx(
  tx: TxClient,
  userId: string,
  habit: { id: string; trackingType: string },
  logicalDate: string,
  overallStreakDays: number
) {
  const monthKey = getMonthKey(logicalDate);

  // 1. Weekly Goals
  const weeklyGoals = await tx.weeklyGoal.findMany({
    where: {
      userId,
      status: GoalStatus.ACTIVE,
      weekStartDate: { lte: logicalDate },
      weekEndDate: { gte: logicalDate },
    },
  });

  for (const wg of weeklyGoals) {
    if (wg.habitId && wg.habitId !== habit.id) continue;

    let nextValue = wg.currentValue;
    let shouldIncrement = false;

    if (wg.metricType === "STREAK_DAYS") {
      nextValue = Math.max(wg.currentValue, overallStreakDays);
    } else if (wg.metricType === "LEETCODE_COUNT") {
      if (habit.trackingType === "LEETCODE") shouldIncrement = true;
    } else if (wg.metricType === "HABIT_DAYS") {
      shouldIncrement = true;
    }

    if (shouldIncrement) {
      const sourceKey = `wg:${wg.id}:${habit.id}:${logicalDate}`;
      const existing = await tx.goalProgress.findUnique({ where: { sourceKey } });
      if (!existing) {
        await tx.goalProgress.create({
          data: {
            userId,
            weeklyGoalId: wg.id,
            logicalDate,
            delta: 1,
            note: "Automatic habit progress",
            sourceKey,
          },
        });
        nextValue = wg.currentValue + 1;
      }
    }

    const completed = nextValue >= wg.targetValue;
    await tx.weeklyGoal.update({
      where: { id: wg.id },
      data: {
        currentValue: nextValue,
        status: completed ? GoalStatus.COMPLETED : GoalStatus.ACTIVE,
        rewardClaimed: completed ? true : wg.rewardClaimed,
      },
    });

    if (completed && !wg.rewardClaimed) {
      await grantXpAndCoins(tx, {
        userId,
        xp: wg.xpReward,
        coins: wg.coinReward,
        sourceType: TransactionSource.WEEKLY_GOAL,
        sourceId: wg.id,
        idempotencyKey: `weekly_goal:${wg.id}`,
        description: `Completed Weekly Goal: ${wg.title}`,
      });
      await tx.notification.create({
        data: {
          userId,
          type: "GOAL",
          title: "Weekly Goal Completed!",
          body: `You completed "${wg.title}" (+${wg.xpReward} XP, +${wg.coinReward} coins).`,
          actionUrl: "/goals",
        },
      });
    }
  }

  // 2. Monthly Goals
  const monthlyGoals = await tx.monthlyGoal.findMany({
    where: {
      userId,
      status: GoalStatus.ACTIVE,
      monthKey,
    },
  });

  for (const mg of monthlyGoals) {
    if (mg.habitId && mg.habitId !== habit.id) continue;

    let nextValue = mg.currentValue;
    let shouldIncrement = false;

    if (mg.metricType === "STREAK_DAYS") {
      nextValue = Math.max(mg.currentValue, overallStreakDays);
    } else if (mg.metricType === "LEETCODE_COUNT") {
      if (habit.trackingType === "LEETCODE") shouldIncrement = true;
    } else if (mg.metricType === "HABIT_DAYS") {
      shouldIncrement = true;
    }

    if (shouldIncrement) {
      const sourceKey = `mg:${mg.id}:${habit.id}:${logicalDate}`;
      const existing = await tx.goalProgress.findUnique({ where: { sourceKey } });
      if (!existing) {
        await tx.goalProgress.create({
          data: {
            userId,
            monthlyGoalId: mg.id,
            logicalDate,
            delta: 1,
            note: "Automatic habit progress",
            sourceKey,
          },
        });
        nextValue = mg.currentValue + 1;
      }
    }

    const completed = nextValue >= mg.targetValue;
    await tx.monthlyGoal.update({
      where: { id: mg.id },
      data: {
        currentValue: nextValue,
        status: completed ? GoalStatus.COMPLETED : GoalStatus.ACTIVE,
        rewardClaimed: completed ? true : mg.rewardClaimed,
      },
    });

    if (completed && !mg.rewardClaimed) {
      await grantXpAndCoins(tx, {
        userId,
        xp: mg.xpReward,
        coins: mg.coinReward,
        sourceType: TransactionSource.MONTHLY_GOAL,
        sourceId: mg.id,
        idempotencyKey: `monthly_goal:${mg.id}`,
        description: `Completed Monthly Goal: ${mg.title}`,
      });
      await tx.notification.create({
        data: {
          userId,
          type: "GOAL",
          title: "Monthly Goal Completed!",
          body: `You completed "${mg.title}" (+${mg.xpReward} XP, +${mg.coinReward} coins).`,
          actionUrl: "/goals",
        },
      });
    }
  }
}

export async function logManualGoalProgress(params: {
  userId: string;
  goalType: "WEEKLY" | "MONTHLY";
  goalId: string;
  delta: number;
  logicalDate: string;
  note?: string;
}) {
  const { userId, goalType, goalId, delta, logicalDate, note } = params;
  return prisma.$transaction(async (tx) => {
    if (goalType === "WEEKLY") {
      const wg = await tx.weeklyGoal.findUnique({ where: { id: goalId } });
      if (!wg || wg.userId !== userId) throw new Error("Weekly goal not found");
      await tx.goalProgress.create({
        data: { userId, weeklyGoalId: goalId, logicalDate, delta, note },
      });
      const nextValue = Math.max(0, wg.currentValue + delta);
      const completed = nextValue >= wg.targetValue;
      const updated = await tx.weeklyGoal.update({
        where: { id: goalId },
        data: {
          currentValue: nextValue,
          status: completed ? GoalStatus.COMPLETED : GoalStatus.ACTIVE,
          rewardClaimed: completed ? true : wg.rewardClaimed,
        },
      });
      if (completed && !wg.rewardClaimed) {
        await grantXpAndCoins(tx, {
          userId,
          xp: wg.xpReward,
          coins: wg.coinReward,
          sourceType: TransactionSource.WEEKLY_GOAL,
          sourceId: wg.id,
          idempotencyKey: `weekly_goal:${wg.id}`,
          description: `Completed Weekly Goal: ${wg.title}`,
        });
      }
      return updated;
    } else {
      const mg = await tx.monthlyGoal.findUnique({ where: { id: goalId } });
      if (!mg || mg.userId !== userId) throw new Error("Monthly goal not found");
      await tx.goalProgress.create({
        data: { userId, monthlyGoalId: goalId, logicalDate, delta, note },
      });
      const nextValue = Math.max(0, mg.currentValue + delta);
      const completed = nextValue >= mg.targetValue;
      const updated = await tx.monthlyGoal.update({
        where: { id: goalId },
        data: {
          currentValue: nextValue,
          status: completed ? GoalStatus.COMPLETED : GoalStatus.ACTIVE,
          rewardClaimed: completed ? true : mg.rewardClaimed,
        },
      });
      if (completed && !mg.rewardClaimed) {
        await grantXpAndCoins(tx, {
          userId,
          xp: mg.xpReward,
          coins: mg.coinReward,
          sourceType: TransactionSource.MONTHLY_GOAL,
          sourceId: mg.id,
          idempotencyKey: `monthly_goal:${mg.id}`,
          description: `Completed Monthly Goal: ${mg.title}`,
        });
      }
      return updated;
    }
  });
}
