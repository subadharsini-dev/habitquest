import { TEST_PG_DIR, TEST_PG_PORT } from "./test-env.js";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { startEmbeddedPgServer, type EmbeddedPgHandle } from "../lib/pglite-server.js";
import { prisma } from "../lib/prisma.js";
import { ensureReferenceCatalog } from "../lib/catalog.js";
import { getLogicalDate } from "../lib/dates.js";
import { logHabitEntry } from "../services/habit.service.js";
import {
  applyPersonalStreakFreeze,
  syncAllPersonalStreaksForUser,
} from "../services/personalStreak.service.js";
import {
  recalculateDuoStreakTx,
  recordDuoCompletion,
} from "../services/duoStreak.service.js";
import { respondToFriendRequest, sendFriendRequest } from "../services/friend.service.js";
import { generateFriendCode, hashPassword } from "../lib/auth.js";

let pgHandle: EmbeddedPgHandle;
let userA: { id: string; username: string };
let userB: { id: string; username: string };

async function createTestUser(username: string, timezone = "UTC", dailyResetTime = "00:00") {
  const passwordHash = await hashPassword("Password123!");
  return prisma.user.create({
    data: {
      email: `${username}@habitquest.test`,
      username,
      friendCode: generateFriendCode(),
      passwordHash,
      profile: {
        create: {
          displayName: username.toUpperCase(),
          timezone,
          coins: 100,
          personalStreakFreezes: 2,
          duoStreakFreezes: 2,
        },
      },
      settings: {
        create: {
          dailyResetTime,
        },
      },
      personalStreaks: {
        create: {
          streakKey: "OVERALL",
          currentStreak: 0,
          longestStreak: 0,
          totalCompletedDays: 0,
        },
      },
    },
  });
}

describe("HabitQuest Streak Engine & Independence Rules (PostgreSQL + Prisma)", () => {
  before(async () => {
    pgHandle = await startEmbeddedPgServer(TEST_PG_DIR, TEST_PG_PORT, {
      applyInitMigration: true,
    });
    await ensureReferenceCatalog(prisma);

    userA = await createTestUser("alice", "UTC", "00:00");
    userB = await createTestUser("bob", "UTC", "00:00");

    // Mutual friendship between Alice & Bob
    const req = await sendFriendRequest(userA.id, userB.id);
    await respondToFriendRequest(userB.id, req.id, "ACCEPT");
  });

  after(async () => {
    await prisma.$disconnect();
    await pgHandle.stop();
    fs.rmSync(TEST_PG_DIR, { recursive: true, force: true });
  });

  it("Test 1: User A completes a personal habit — only User A's personal streak changes", async () => {
    const habitA = await prisma.habit.create({
      data: {
        userId: userA.id,
        name: "Eat Dry Fruits",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        targetValue: 1,
        startDate: "2026-12-10",
        schedule: { create: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } },
      },
    });
    const habitB = await prisma.habit.create({
      data: {
        userId: userB.id,
        name: "Read 20 Pages",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        targetValue: 1,
        startDate: "2026-12-10",
        schedule: { create: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } },
      },
    });

    const now = new Date("2026-12-10T10:00:00Z");
    const resA = await logHabitEntry({ userId: userA.id, habitId: habitA.id, value: 1, now });
    assert.equal(resA.habitStreak?.currentStreak, 1);
    assert.equal(resA.overallStreak?.currentStreak, 1);

    const streakB = await prisma.personalStreak.findUnique({
      where: { userId_streakKey: { userId: userB.id, streakKey: "OVERALL" } },
    });
    const habitBStreak = await prisma.personalStreak.findUnique({
      where: { userId_streakKey: { userId: userB.id, streakKey: `HABIT:${habitB.id}` } },
    });
    assert.equal(streakB?.currentStreak ?? 0, 0);
    assert.equal(habitBStreak?.currentStreak ?? 0, 0);
  });

  it("Test 2 & 3 & 6 & 7: Duo completion rules (only A -> 0, both A&B -> 1, reject impersonation, reject duplicates)", async () => {
    const challenge = await prisma.duoChallenge.create({
      data: {
        creatorId: userA.id,
        title: "Drink 2L Water Together",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        targetValue: 1,
        startDate: "2026-12-10",
        dailyDeadline: "23:59",
        timezone: "UTC",
        status: "ACTIVE",
        participants: {
          create: [
            { userId: userA.id, role: "CREATOR", inviteStatus: "ACCEPTED", joinedAt: new Date() },
            { userId: userB.id, role: "INVITEE", inviteStatus: "ACCEPTED", joinedAt: new Date() },
          ],
        },
        streak: { create: { currentStreak: 0, longestStreak: 0, totalSharedDays: 0 } },
      },
    });

    const day1 = new Date("2026-12-10T12:00:00Z");

    // Test 6: One user tries to mark the other user's completion -> MUST reject
    await assert.rejects(
      () =>
        recordDuoCompletion({
          challengeId: challenge.id,
          actingUserId: userA.id,
          targetUserId: userB.id,
          value: 1,
          now: day1,
        }),
      /Forbidden/
    );

    // Test 2: User A completes duo challenge, User B does NOT -> duo streak stays 0
    const resA = await recordDuoCompletion({
      challengeId: challenge.id,
      actingUserId: userA.id,
      value: 1,
      now: day1,
    });
    assert.equal(resA.streak?.currentStreak, 0);
    assert.equal(resA.mutualCelebration, false);

    // Test 7 (Duo duplicate): User A submits again on same day -> rejected!
    await assert.rejects(
      () =>
        recordDuoCompletion({
          challengeId: challenge.id,
          actingUserId: userA.id,
          value: 1,
          now: day1,
        }),
      /already completed/
    );

    // Test 3: User B completes the same duo challenge -> duo streak increases to 1!
    const resB = await recordDuoCompletion({
      challengeId: challenge.id,
      actingUserId: userB.id,
      value: 1,
      now: day1,
    });
    assert.equal(resB.streak?.currentStreak, 1);
    assert.equal(resB.streak?.totalSharedDays, 1);
    assert.equal(resB.mutualCelebration, true);

    // Verify no duplicate duo XP granted for same day
    const xpCountA = await prisma.xPTransaction.count({
      where: { userId: userA.id, idempotencyKey: `xp:duo:${challenge.id}:${userA.id}:2026-12-10` },
    });
    assert.equal(xpCountA, 1);
  });

  it("Test 4 & 5: Personal and Duo streaks remain 100% independent on misses", async () => {
    // Advance to Day 2: 2026-12-11
    // Test 4: Alice misses her personal habit on Day 2, but both Alice & Bob complete Duo on Day 2 -> Duo streak becomes 2, Personal streak resets to 0 on Day 3!
    const day2 = new Date("2026-12-11T14:00:00Z");
    const activeChallenge = await prisma.duoChallenge.findFirstOrThrow({
      where: { title: "Drink 2L Water Together" },
    });

    await recordDuoCompletion({
      challengeId: activeChallenge.id,
      actingUserId: userA.id,
      value: 1,
      now: day2,
    });
    const resBDay2 = await recordDuoCompletion({
      challengeId: activeChallenge.id,
      actingUserId: userB.id,
      value: 1,
      now: day2,
    });
    assert.equal(resBDay2.streak?.currentStreak, 2);

    // On Day 3 (2026-12-12), Alice syncs her personal streaks -> her missed Day 2 personal habit resets personal streak to 0, while Duo streak stays 2!
    const day3 = new Date("2026-12-12T09:00:00Z");
    const syncAlice = await syncAllPersonalStreaksForUser(userA.id, day3);
    assert.equal(syncAlice.overall.currentStreak, 0);

    const duoAfterPersonalMiss = await prisma.duoStreak.findUniqueOrThrow({
      where: { challengeId: activeChallenge.id },
    });
    assert.equal(duoAfterPersonalMiss.currentStreak, 2);

    // Test 5: Alice completes all personal habits on Day 3, but MISSES Duo on Day 3 -> Personal streak becomes 1, Duo streak breaks on Day 4!
    const aliceHabit = await prisma.habit.findFirstOrThrow({
      where: { userId: userA.id, name: "Eat Dry Fruits" },
    });
    const resPersonalDay3 = await logHabitEntry({
      userId: userA.id,
      habitId: aliceHabit.id,
      value: 1,
      now: day3,
    });
    assert.equal(resPersonalDay3.overallStreak?.currentStreak, 1);

    // Check on Day 4: Duo streak broke because Day 3 was missed, yet Alice's personal streak was 1 on Day 3 (and still 1 in progress on Day 4 before Day 4 ends)
    const day4 = new Date("2026-12-13T08:00:00Z");
    await prisma.$transaction((tx) =>
      recalculateDuoStreakTx(tx, activeChallenge.id, "2026-12-13")
    );
    const duoDay4 = await prisma.duoStreak.findUniqueOrThrow({
      where: { challengeId: activeChallenge.id },
    });
    assert.equal(duoDay4.currentStreak, 0);

    const personalDay4 = await syncAllPersonalStreaksForUser(userA.id, day4);
    assert.equal(personalDay4.overall.currentStreak, 1);
  });

  it("Test 7 (Personal): Prevents duplicate personal checkbox completion and duplicate XP", async () => {
    const habit = await prisma.habit.create({
      data: {
        userId: userB.id,
        name: "Morning Meditation",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        targetValue: 1,
        startDate: "2026-12-12",
        schedule: { create: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } },
      },
    });
    const now = new Date("2026-12-12T07:00:00Z");
    await logHabitEntry({ userId: userB.id, habitId: habit.id, value: 1, now });

    await assert.rejects(
      () => logHabitEntry({ userId: userB.id, habitId: habit.id, value: 1, now }),
      /already completed/
    );

    const xpRows = await prisma.xPTransaction.count({
      where: { userId: userB.id, idempotencyKey: `xp:habit:${habit.id}:2026-12-12` },
    });
    assert.equal(xpRows, 1);
  });

  it("Test 8 & 9: Weekly habit not due today & Paused habit do not break overall daily streak", async () => {
    const userC = await createTestUser("charlie", "UTC", "00:00");
    // 2026-12-12 is Saturday (dow = 6). Create a weekly habit scheduled ONLY on Sunday (dow = 0)
    await prisma.habit.create({
      data: {
        userId: userC.id,
        name: "Weekly Room Reset",
        trackingType: "CHECKBOX",
        frequency: "WEEKLY",
        targetValue: 1,
        startDate: "2026-12-12",
        schedule: { create: { daysOfWeek: [0] } },
      },
    });
    // Create a paused daily habit
    await prisma.habit.create({
      data: {
        userId: userC.id,
        name: "Paused Gym Habit",
        trackingType: "CHECKBOX",
        frequency: "DAILY",
        targetValue: 1,
        startDate: "2026-12-12",
        isPaused: true,
        schedule: { create: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } },
      },
    });
    // Create an active daily numeric habit (Water: 500ml x 4 = 2000ml)
    const waterHabit = await prisma.habit.create({
      data: {
        userId: userC.id,
        name: "Drink 2L Water",
        trackingType: "NUMERIC",
        frequency: "DAILY",
        targetValue: 2000,
        unit: "ml",
        startDate: "2026-12-12",
        schedule: { create: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } },
      },
    });

    const sat = new Date("2026-12-12T10:00:00Z");
    for (let i = 0; i < 4; i++) {
      await logHabitEntry({ userId: userC.id, habitId: waterHabit.id, value: 500, now: sat });
    }

    const syncSat = await syncAllPersonalStreaksForUser(userC.id, sat);
    // Neither the Sunday weekly habit nor the paused gym habit blocked Saturday's overall streak!
    assert.equal(syncSat.overall.currentStreak, 1);

    // Check streak freeze works on a missed day
    const sun = new Date("2026-12-13T10:00:00Z");
    await logHabitEntry({ userId: userC.id, habitId: waterHabit.id, value: 2000, now: sun });
    // Even though Sunday weekly habit wasn't logged yet, freeze can protect it if missed on Monday
    const mon = new Date("2026-12-14T10:00:00Z");
    const weeklyHabit = await prisma.habit.findFirstOrThrow({
      where: { userId: userC.id, name: "Weekly Room Reset" },
    });
    await applyPersonalStreakFreeze(userC.id, weeklyHabit.id, "2026-12-13", mon);
    await logHabitEntry({ userId: userC.id, habitId: waterHabit.id, value: 2000, now: mon });
    const syncMon = await syncAllPersonalStreaksForUser(userC.id, mon);
    assert.equal(syncMon.overall.currentStreak, 3);
  });

  it("Test 10: Timezone and daily reset boundaries are handled consistently", () => {
    // 2026-12-12T22:00:00Z is 2026-12-13 03:30 AM in Asia/Kolkata (+05:30).
    const instant = new Date("2026-12-12T22:00:00Z");

    // With default 00:00 reset, Kolkata is already on 2026-12-13, while UTC is still 2026-12-12
    assert.equal(getLogicalDate(instant, "UTC", "00:00"), "2026-12-12");
    assert.equal(getLogicalDate(instant, "Asia/Kolkata", "00:00"), "2026-12-13");

    // With 04:00 AM daily reset in Asia/Kolkata, 03:30 AM still belongs to logical day 2026-12-12!
    assert.equal(getLogicalDate(instant, "Asia/Kolkata", "04:00"), "2026-12-12");

    // At 04:05 AM IST (22:35 UTC), it rolls over to 2026-12-13
    const afterReset = new Date("2026-12-12T22:35:00Z");
    assert.equal(getLogicalDate(afterReset, "Asia/Kolkata", "04:00"), "2026-12-13");
  });
});
