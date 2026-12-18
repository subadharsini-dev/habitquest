import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./routes/auth.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import habitRoutes from "./routes/habit.routes.js";
import friendRoutes from "./routes/friend.routes.js";
import duoRoutes from "./routes/duo.routes.js";
import goalRoutes from "./routes/goal.routes.js";
import gamificationRoutes from "./routes/gamification.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import settingsRoutes from "./routes/settings.routes.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(",") : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "HabitQuest API", timestamp: new Date().toISOString() });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/habits", habitRoutes);
  app.use("/api/friends", friendRoutes);
  app.use("/api/duo", duoRoutes);
  app.use("/api/goals", goalRoutes);
  app.use("/api/gamification", gamificationRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/settings", settingsRoutes);

  app.use((err: Error & { statusCode?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.statusCode ?? 400;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: err.message || "Internal server error",
    });
  });

  return app;
}
