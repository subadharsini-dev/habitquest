import { Router } from "express";
import { requireAuth, type AuthedRequest } from "../lib/auth.js";
import { getUserAnalytics } from "../services/analytics.service.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const rangeParam = req.query.range;
    const range =
      rangeParam === "7d" || rangeParam === "30d" || rangeParam === "90d" || rangeParam === "custom"
        ? rangeParam
        : "30d";
    const from = typeof req.query.from === "string" ? req.query.from : undefined;
    const to = typeof req.query.to === "string" ? req.query.to : undefined;

    const data = await getUserAnalytics({
      userId: req.user!.userId,
      range,
      from,
      to,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
