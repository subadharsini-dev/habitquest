import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { getLogicalDate, getRemainingDeadlineSeconds } from "../lib/dates.js";
import { prisma } from "../lib/prisma.js";
import { validateBody } from "../lib/validate.js";
import {
  applyDuoStreakFreeze,
  recalculateDuoStreakTx,
  recordDuoCompletion,
} from "../services/duoStreak.service.js";

const router = Router();
router.use(requireAuth);

const createDuoSchema = z.object({
  friendId: z.string().min(1),
  title: z.string().min(1).max(80).trim(),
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
  icon: z.string().max(40).default("Users"),
  color: z.string().max(20).default("#8B70D6"),
  trackingType: z
    .enum(["CHECKBOX", "NUMERIC", "TIME", "DURATION", "LEETCODE"])
    .default("CHECKBOX"),
  frequency: z.enum(["DAILY", "WEEKLY"]).default("DAILY"),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  targetValue: z.number().positive().default(1),
  targetTime: z.string().max(10).optional().nullable(),
  timeComparison: z.enum(["BEFORE", "AFTER"]).default("BEFORE"),
  durationMode: z.enum(["MINIMUM", "MAXIMUM"]).default("MINIMUM"),
  unit: z.string().max(24).optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dailyDeadline: z.string().regex(/^\d{2}:\d{2}$/).default("23:59"),
  timezone: z.string().min(1).max(64).optional(),
});

const completeDuoSchema = z.object({
  targetUserId: z.string().optional(),
  value: z.number().min(0).optional().default(1),
  note: z.string().max(500).optional(),
  recordedTime: z.string().max(10).optional(),
  leetcodeInfo: z.record(z.unknown()).optional(),
  clientSyncId: z.string().max(100).optional(),
});

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const now = new Date();
    const participations = await prisma.duoParticipant.findMany({
      where: { userId },
      include: {
        challenge: {
          include: {
            streak: true,
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    friendCode: true,
                    profile: { select: { displayName: true, avatarUrl: true, level: true } },
                  },
                },
              },
            },
            completions: { orderBy: { logicalDate: "desc" } },
            messages: {
              orderBy: { createdAt: "desc" },
              take: 15,
              include: {
                sender: {
                  select: {
                    id: true,
                    username: true,
                    profile: { select: { displayName: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { challenge: { createdAt: "desc" } },
    });

    const formatted = [];
    for (const p of participations) {
      const ch = p.challenge;
      const todayDate = getLogicalDate(now, ch.timezone, "00:00");
      if (ch.status === "ACTIVE") {
        await prisma.$transaction((tx) => recalculateDuoStreakTx(tx, ch.id, todayDate));
      }
      const freshStreak = await prisma.duoStreak.findUnique({ where: { challengeId: ch.id } });
      const me = ch.participants.find((pt) => pt.userId === userId);
      const partner = ch.participants.find((pt) => pt.userId !== userId);
      const myToday = ch.completions.find(
        (c) => c.userId === userId && c.logicalDate === todayDate
      );
      const partnerToday = ch.completions.find(
        (c) => c.userId === partner?.userId && c.logicalDate === todayDate
      );

      // Shared calendar dates where both completed
      const byDate = new Map<string, { me: boolean; partner: boolean }>();
      for (const c of ch.completions) {
        if (!c.completed && !c.usedFreeze) continue;
        const cur = byDate.get(c.logicalDate) ?? { me: false, partner: false };
        if (c.userId === userId) cur.me = true;
        else cur.partner = true;
        byDate.set(c.logicalDate, cur);
      }

      const sharedCalendar = Array.from(byDate.entries()).map(([date, st]) => ({
        date,
        me: st.me,
        partner: st.partner,
        both: st.me && st.partner,
      }));

      formatted.push({
        id: ch.id,
        title: ch.title,
        description: ch.description,
        category: ch.category,
        icon: ch.icon,
        color: ch.color,
        trackingType: ch.trackingType,
        frequency: ch.frequency,
        daysOfWeek: ch.daysOfWeek,
        targetValue: ch.targetValue,
        targetTime: ch.targetTime,
        timeComparison: ch.timeComparison,
        durationMode: ch.durationMode,
        unit: ch.unit,
        startDate: ch.startDate,
        dailyDeadline: ch.dailyDeadline,
        timezone: ch.timezone,
        status: ch.status,
        myInviteStatus: me?.inviteStatus,
        myRole: me?.role,
        todayDate,
        remainingSeconds: getRemainingDeadlineSeconds(now, ch.timezone, todayDate, ch.dailyDeadline),
        streak: freshStreak ?? {
          currentStreak: 0,
          longestStreak: 0,
          totalSharedDays: 0,
          lastSharedDate: null,
        },
        me: {
          id: me?.user.id,
          username: me?.user.username,
          displayName: me?.user.profile?.displayName ?? me?.user.username,
          avatarUrl: me?.user.profile?.avatarUrl,
          todayCompletion: myToday ?? null,
        },
        partner: partner
          ? {
              id: partner.user.id,
              username: partner.user.username,
              displayName: partner.user.profile?.displayName ?? partner.user.username,
              avatarUrl: partner.user.profile?.avatarUrl,
              inviteStatus: partner.inviteStatus,
              todayCompletion: partnerToday ?? null,
            }
          : null,
        sharedCalendar,
        messages: ch.messages.reverse(),
      });
    }

    res.json({ challenges: formatted });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(createDuoSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const body = req.body;
    if (body.friendId === userId) {
      res.status(400).json({ error: "Select a friend for a duo challenge" });
      return;
    }

    const [a, b] = userId < body.friendId ? [userId, body.friendId] : [body.friendId, userId];
    const friendship = await prisma.friendship.findUnique({
      where: { userAId_userBId: { userAId: a, userBId: b } },
    });
    if (!friendship || friendship.status !== "ACTIVE") {
      res.status(403).json({ error: "You can only start duo challenges with accepted friends" });
      return;
    }

    const creatorProfile = await prisma.profile.findUnique({ where: { userId } });
    const tz = body.timezone ?? creatorProfile?.timezone ?? "Asia/Kolkata";
    const startDate = body.startDate ?? getLogicalDate(new Date(), tz, "00:00");

    const challenge = await prisma.duoChallenge.create({
      data: {
        creatorId: userId,
        title: body.title,
        description: body.description,
        category: body.category,
        icon: body.icon,
        color: body.color,
        trackingType: body.trackingType,
        frequency: body.frequency,
        daysOfWeek: body.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
        targetValue: body.targetValue,
        targetTime: body.targetTime,
        timeComparison: body.timeComparison,
        durationMode: body.durationMode,
        unit: body.unit,
        startDate,
        dailyDeadline: body.dailyDeadline,
        timezone: tz,
        status: "PENDING",
        participants: {
          create: [
            { userId, role: "CREATOR", inviteStatus: "ACCEPTED", joinedAt: new Date() },
            { userId: body.friendId, role: "INVITEE", inviteStatus: "PENDING" },
          ],
        },
        streak: {
          create: {
            currentStreak: 0,
            longestStreak: 0,
            totalSharedDays: 0,
          },
        },
      },
      include: { participants: true, streak: true },
    });

    await prisma.notification.create({
      data: {
        userId: body.friendId,
        type: "DUO_INVITE",
        title: "New Duo Challenge Invite!",
        body: `${creatorProfile?.displayName ?? req.user!.username} invited you to "${body.title}".`,
        actionUrl: "/friends",
      },
    });

    res.status(201).json(challenge);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/respond",
  validateBody(z.object({ action: z.enum(["ACCEPT", "REJECT"]) })),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const challengeId = String(req.params.id);
      const { action } = req.body;

      const participant = await prisma.duoParticipant.findUnique({
        where: { challengeId_userId: { challengeId, userId } },
      });
      if (!participant || participant.role !== "INVITEE" || participant.inviteStatus !== "PENDING") {
        res.status(404).json({ error: "Pending duo invitation not found" });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.duoParticipant.update({
          where: { id: participant.id },
          data: {
            inviteStatus: action === "ACCEPT" ? "ACCEPTED" : "REJECTED",
            joinedAt: action === "ACCEPT" ? new Date() : null,
          },
        });
        return tx.duoChallenge.update({
          where: { id: challengeId },
          data: { status: action === "ACCEPT" ? "ACTIVE" : "REJECTED" },
        });
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/complete", validateBody(completeDuoSchema), async (req: AuthedRequest, res, next) => {
  try {
    const result = await recordDuoCompletion({
      challengeId: String(req.params.id),
      actingUserId: req.user!.userId,
      ...req.body,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/freeze", async (req: AuthedRequest, res, next) => {
  try {
    const challengeId = String(req.params.id);
    const ch = await prisma.duoChallenge.findUnique({ where: { id: challengeId } });
    if (!ch) {
      res.status(404).json({ error: "Challenge not found" });
      return;
    }
    const today = getLogicalDate(new Date(), ch.timezone, "00:00");
    const result = await applyDuoStreakFreeze(
      req.user!.userId,
      challengeId,
      req.body?.date ?? today
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/status",
  validateBody(z.object({ status: z.enum(["ACTIVE", "PAUSED", "ENDED"]) })),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const challengeId = String(req.params.id);
      const part = await prisma.duoParticipant.findUnique({
        where: { challengeId_userId: { challengeId, userId } },
      });
      if (!part || part.inviteStatus !== "ACCEPTED") {
        res.status(403).json({ error: "Not authorized" });
        return;
      }
      const updated = await prisma.duoChallenge.update({
        where: { id: challengeId },
        data: { status: req.body.status },
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/messages",
  validateBody(
    z.object({
      kind: z.enum(["MESSAGE", "REACTION", "REMINDER", "RESCUE"]).default("MESSAGE"),
      content: z.string().min(1).max(300).trim(),
    })
  ),
  async (req: AuthedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const challengeId = String(req.params.id);
      const participants = await prisma.duoParticipant.findMany({
        where: { challengeId, inviteStatus: "ACCEPTED" },
      });
      if (!participants.some((p) => p.userId === userId)) {
        res.status(403).json({ error: "Not authorized" });
        return;
      }
      const challenge = await prisma.duoChallenge.findUnique({ where: { id: challengeId } });
      const msg = await prisma.duoMessage.create({
        data: {
          challengeId,
          senderId: userId,
          kind: req.body.kind,
          content: req.body.content,
        },
        include: {
          sender: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
        },
      });

      const partner = participants.find((p) => p.userId !== userId);
      if (partner && (req.body.kind === "REMINDER" || req.body.kind === "RESCUE")) {
        await prisma.notification.create({
          data: {
            userId: partner.userId,
            type: req.body.kind === "RESCUE" ? "STREAK_RESCUE" : "REMINDER",
            title:
              req.body.kind === "RESCUE"
                ? `Streak Rescue! ${challenge?.title}`
                : `Friendly Nudge: ${challenge?.title}`,
            body: `${msg.sender.profile?.displayName ?? msg.sender.username}: ${req.body.content}`,
            actionUrl: "/friends",
          },
        });
      }

      res.status(201).json(msg);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
