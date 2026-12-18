import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { validateBody } from "../lib/validate.js";
import {
  blockUser,
  listFriendsAndRequests,
  removeFriend,
  respondToFriendRequest,
  searchUsers,
  sendFriendRequest,
} from "../services/friend.service.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const data = await listFriendsAndRequests(req.user!.userId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get("/search", async (req: AuthedRequest, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const results = await searchUsers(req.user!.userId, q);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/requests",
  validateBody(z.object({ receiverId: z.string().min(1) })),
  async (req: AuthedRequest, res, next) => {
    try {
      const result = await sendFriendRequest(req.user!.userId, req.body.receiverId);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/requests/:id/respond",
  validateBody(z.object({ action: z.enum(["ACCEPT", "REJECT"]) })),
  async (req: AuthedRequest, res, next) => {
    try {
      const result = await respondToFriendRequest(
        req.user!.userId,
        String(req.params.id),
        req.body.action
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/:friendId", async (req: AuthedRequest, res, next) => {
  try {
    await removeFriend(req.user!.userId, String(req.params.friendId));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/:targetUserId/block", async (req: AuthedRequest, res, next) => {
  try {
    const result = await blockUser(req.user!.userId, String(req.params.targetUserId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
