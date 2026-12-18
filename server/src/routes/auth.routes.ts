import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  generateFriendCode,
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from "../lib/auth.js";
import { validateBody } from "../lib/validate.js";
import { calculateLevelFromXp } from "../services/gamification.service.js";
import { syncAllPersonalStreaksForUser } from "../services/personalStreak.service.js";

const router = Router();

const signupSchema = z.object({
  email: z.string().email().trim().toLowerCase(),
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, "Username may only contain letters, numbers, and underscores")
    .trim()
    .toLowerCase(),
  password: z.string().min(6).max(128),
  displayName: z.string().min(1).max(60).trim(),
  timezone: z.string().min(1).max(64).optional().default("Asia/Kolkata"),
});

const loginSchema = z.object({
  identifier: z.string().min(1).trim(),
  password: z.string().min(1),
});

router.post("/signup", validateBody(signupSchema), async (req, res, next) => {
  try {
    const { email, username, password, displayName, timezone } = req.body;
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (existing) {
      res.status(409).json({
        error:
          existing.email === email
            ? "An account with this email already exists"
            : "This username is already taken",
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    let friendCode = generateFriendCode();
    while (await prisma.user.findUnique({ where: { friendCode } })) {
      friendCode = generateFriendCode();
    }

    const user = await prisma.user.create({
      data: {
        email,
        username,
        friendCode,
        passwordHash,
        profile: {
          create: {
            displayName,
            timezone,
            coins: 50,
            personalStreakFreezes: 1,
            duoStreakFreezes: 1,
          },
        },
        settings: {
          create: {},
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
      include: { profile: true, settings: true },
    });

    const token = signToken({ userId: user.id, username: user.username });
    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        friendCode: user.friendCode,
        profile: user.profile,
        settings: user.settings,
        levelInfo: calculateLevelFromXp(user.profile?.totalXp ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { identifier, password } = req.body;
    const norm = identifier.toLowerCase();
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: norm }, { username: norm }] },
      include: { profile: true, settings: true },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      res.status(401).json({ error: "Invalid email/username or password" });
      return;
    }

    const token = signToken({ userId: user.id, username: user.username });
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        friendCode: user.friendCode,
        profile: user.profile,
        settings: user.settings,
        levelInfo: calculateLevelFromXp(user.profile?.totalXp ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    await syncAllPersonalStreaksForUser(userId);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, settings: true },
    });
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({
      id: user.id,
      email: user.email,
      username: user.username,
      friendCode: user.friendCode,
      profile: user.profile,
      settings: user.settings,
      levelInfo: calculateLevelFromXp(user.profile?.totalXp ?? 0),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", requireAuth, (_req, res) => {
  res.json({ ok: true });
});

export default router;
