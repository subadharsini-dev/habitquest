import { TEST_PG_DIR, TEST_PG_PORT } from "./test-env.js";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";

import { startEmbeddedPgServer, type EmbeddedPgHandle } from "../lib/pglite-server.js";
import { prisma } from "../lib/prisma.js";
import { ensureReferenceCatalog } from "../lib/catalog.js";
import { createApp } from "../app.js";

let pgHandle: EmbeddedPgHandle;
let server: Server;
let baseUrl: string;

async function api<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
  };
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

describe("HabitQuest Full REST API E2E (Auth, 5 Tracking Types, Friends, Duo, Goals, Shop, Export)", () => {
  let tokenA = "";
  let tokenB = "";
  let userAId = "";
  let userBId = "";
  let friendCodeB = "";

  before(async () => {
    pgHandle = await startEmbeddedPgServer(TEST_PG_DIR, TEST_PG_PORT, {
      applyInitMigration: true,
    });
    await ensureReferenceCatalog(prisma);
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}/api`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    server.close();
    await prisma.$disconnect();
    await pgHandle.stop();
    fs.rmSync(TEST_PG_DIR, { recursive: true, force: true });
  });

  it("Signup, Login, Profile, and 5 Habit Tracking Types work end-to-end", async () => {
    const signupA = await api<{ token: string; user: { id: string } }>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        email: "e2e_a@test.com",
        username: "e2e_alice",
        password: "Password123!",
        displayName: "E2E Alice",
        timezone: "UTC",
      }),
    });
    assert.equal(signupA.status, 201);
    tokenA = signupA.data.token;
    userAId = signupA.data.user.id;

    const signupB = await api<{
      token: string;
      user: { id: string; friendCode: string };
    }>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        email: "e2e_b@test.com",
        username: "e2e_bob",
        password: "Password123!",
        displayName: "E2E Bob",
        timezone: "UTC",
      }),
    });
    assert.equal(signupB.status, 201);
    tokenB = signupB.data.token;
    userBId = signupB.data.user.id;
    friendCodeB = signupB.data.user.friendCode;

    // 1. Checkbox habit
    const dryFruits = await api<{ id: string }>("/habits", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        name: "Eat Dry Fruits",
        category: "HEALTH",
        trackingType: "CHECKBOX",
        targetValue: 1,
      }),
    });
    assert.equal(dryFruits.status, 201);
    const logDry = await api<{ completion: { completed: boolean } }>(
      `/habits/${dryFruits.data.id}/entries`,
      { method: "POST", token: tokenA, body: JSON.stringify({ value: 1 }) }
    );
    assert.equal(logDry.status, 201);
    assert.equal(logDry.data.completion.completed, true);

    // 2. Numeric habit (500 ml x 4 = 2000/2000 ml)
    const water = await api<{ id: string }>("/habits", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        name: "Drink 2000ml Water",
        category: "HEALTH",
        trackingType: "NUMERIC",
        targetValue: 2000,
        unit: "ml",
      }),
    });
    for (let i = 0; i < 3; i++) {
      const partial = await api<{ completion: { completed: boolean; totalValue: number } }>(
        `/habits/${water.data.id}/entries`,
        { method: "POST", token: tokenA, body: JSON.stringify({ value: 500 }) }
      );
      assert.equal(partial.data.completion.completed, false);
    }
    const finalWater = await api<{ completion: { completed: boolean; totalValue: number } }>(
      `/habits/${water.data.id}/entries`,
      { method: "POST", token: tokenA, body: JSON.stringify({ value: 500 }) }
    );
    assert.equal(finalWater.data.completion.totalValue, 2000);
    assert.equal(finalWater.data.completion.completed, true);

    // 3. Time-based habit
    const wake = await api<{ id: string }>("/habits", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        name: "Wake Up Early",
        category: "LIFESTYLE",
        trackingType: "TIME",
        targetTime: "06:30",
        timeComparison: "BEFORE",
      }),
    });
    const logWake = await api<{ completion: { completed: boolean } }>(
      `/habits/${wake.data.id}/entries`,
      { method: "POST", token: tokenA, body: JSON.stringify({ recordedTime: "06:15" }) }
    );
    assert.equal(logWake.data.completion.completed, true);

    // 4. Duration habit (Screen time <= 120m)
    const screen = await api<{ id: string }>("/habits", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        name: "Limit Screen Time",
        category: "PRODUCTIVITY",
        trackingType: "DURATION",
        targetValue: 120,
        durationMode: "MAXIMUM",
        unit: "min",
      }),
    });
    const logScreen = await api<{ completion: { completed: boolean } }>(
      `/habits/${screen.data.id}/entries`,
      { method: "POST", token: tokenA, body: JSON.stringify({ value: 90 }) }
    );
    assert.equal(logScreen.data.completion.completed, true);

    // 5. LeetCode habit
    const leet = await api<{ id: string }>("/habits", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        name: "Daily LeetCode",
        category: "LEARNING",
        trackingType: "LEETCODE",
        targetValue: 1,
      }),
    });
    const logLeet = await api<{ completion: { completed: boolean } }>(
      `/habits/${leet.data.id}/entries`,
      {
        method: "POST",
        token: tokenA,
        body: JSON.stringify({
          value: 1,
          leetcodeNumber: 1,
          leetcodeTitle: "Two Sum",
          leetcodeDifficulty: "EASY",
          leetcodeTopic: "Hash Table",
          leetcodeLang: "TypeScript",
          leetcodeApproach: "Single-pass map",
        }),
      }
    );
    assert.equal(logLeet.data.completion.completed, true);

    // Verify Dashboard shows 100% personal completion & overall streak = 1
    const dash = await api<{
      personalSummary: { dailyPercentage: number; overallCurrentStreak: number };
    }>("/profile/dashboard", { token: tokenA });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.personalSummary.dailyPercentage, 100);
    assert.equal(dash.data.personalSummary.overallCurrentStreak, 1);
  });

  it("Friends Search, Duo Challenge Lifecycle, Goals, Gamification, Analytics & Export", async () => {
    // Search Bob by Friend ID
    const search = await api<{ results: Array<{ id: string }> }>(
      `/friends/search?q=${encodeURIComponent(friendCodeB)}`,
      { token: tokenA }
    );
    assert.equal(search.status, 200);
    assert.equal(search.data.results[0]?.id, userBId);

    // Send & Accept Friend Request
    const reqRes = await api<{ id: string }>("/friends/requests", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({ receiverId: userBId }),
    });
    assert.equal(reqRes.status, 201);

    const acceptRes = await api(`/friends/requests/${reqRes.data.id}/respond`, {
      method: "POST",
      token: tokenB,
      body: JSON.stringify({ action: "ACCEPT" }),
    });
    assert.equal(acceptRes.status, 200);

    // Create & Accept Duo Challenge
    const duoCreate = await api<{ id: string }>("/duo", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        friendId: userBId,
        title: "Solve 1 LeetCode Together",
        trackingType: "LEETCODE",
        frequency: "DAILY",
        dailyDeadline: "23:59",
      }),
    });
    assert.equal(duoCreate.status, 201);

    const duoAccept = await api(`/duo/${duoCreate.data.id}/respond`, {
      method: "POST",
      token: tokenB,
      body: JSON.stringify({ action: "ACCEPT" }),
    });
    assert.equal(duoAccept.status, 200);

    // Impersonation rejected with 403
    const imp = await api(`/duo/${duoCreate.data.id}/complete`, {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({ targetUserId: userBId, value: 1 }),
    });
    assert.equal(imp.status, 403);

    // Both complete independently
    const compA = await api<{ mutualCelebration: boolean }>(
      `/duo/${duoCreate.data.id}/complete`,
      { method: "POST", token: tokenA, body: JSON.stringify({ value: 1 }) }
    );
    assert.equal(compA.status, 201);
    assert.equal(compA.data.mutualCelebration, false);

    const compB = await api<{ mutualCelebration: boolean; streak: { currentStreak: number } }>(
      `/duo/${duoCreate.data.id}/complete`,
      { method: "POST", token: tokenB, body: JSON.stringify({ value: 1 }) }
    );
    assert.equal(compB.status, 201);
    assert.equal(compB.data.mutualCelebration, true);
    assert.equal(compB.data.streak.currentStreak, 1);

    // Weekly Goal + Gamification Shop + Analytics + Export
    const wg = await api<{ id: string }>("/goals/weekly", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({
        title: "Weekly Consistency",
        metricType: "CUSTOM",
        targetValue: 3,
      }),
    });
    assert.equal(wg.status, 201);

    const gam = await api<{ rewards: Array<{ id: string; code: string }>; profile: { coins: number } }>(
      "/gamification",
      { token: tokenA }
    );
    assert.equal(gam.status, 200);
    const freezeReward = gam.data.rewards.find((r) => r.code === "PERSONAL_STREAK_FREEZE");
    assert.ok(freezeReward);
    const buyRes = await api("/gamification/shop/buy", {
      method: "POST",
      token: tokenA,
      body: JSON.stringify({ rewardId: freezeReward.id }),
    });
    assert.equal(buyRes.status, 201);

    const ana = await api<{ consistencyScore: number; leetcodeStats: { totalSolved: number } }>(
      "/analytics?range=7d",
      { token: tokenA }
    );
    assert.equal(ana.status, 200);
    assert.equal(ana.data.leetcodeStats.totalSolved, 1);

    const exp = await api<{ app: string; habits: unknown[] }>("/settings/export", {
      token: tokenA,
    });
    assert.equal(exp.status, 200);
    assert.equal(exp.data.app, "HabitQuest");
    assert.equal(exp.data.habits.length, 5);
    assert.ok(userAId);
  });
});
