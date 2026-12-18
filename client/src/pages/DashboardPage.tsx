import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Coins,
  Flame,
  Plus,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  formatCountdown,
  formatReadableDate,
  getGreeting,
  MOTIVATIONAL_QUOTES,
} from "../lib/utils";
import { Avatar, Badge, Button, Card, ProgressBar } from "../components/ui/Primitives";
import { CircularDailyProgress, StreakBadge } from "../components/streaks/StreakVisuals";
import { HabitCard, type HabitItem } from "../components/habits/HabitCard";
import { HabitFormModal, type HabitFormValues } from "../components/habits/HabitFormModal";
import {
  DuoPartnersIllustration,
  StreakFlameIllustration,
} from "../components/illustrations/HabitIllustrations";
import { checkAndFireReminders } from "../lib/notifications";

interface DashboardResponse {
  logicalDate: string;
  timezone: string;
  profile: {
    displayName: string;
    totalXp: number;
    level: number;
    coins: number;
    personalStreakFreezes: number;
  };
  levelInfo: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPct: number;
  };
  personalSummary: {
    completedCount: number;
    totalCount: number;
    dailyPercentage: number;
    overallCurrentStreak: number;
    overallLongestStreak: number;
    overallTotalDays: number;
    todayHabits: HabitItem[];
  };
  duoSummary: {
    activeCount: number;
    challenges: Array<{
      id: string;
      title: string;
      remainingSeconds: number;
      dailyDeadline: string;
      currentStreak: number;
      longestStreak: number;
      me: { displayName: string; avatarUrl?: string | null; completed: boolean };
      partner: { displayName: string; avatarUrl?: string | null; completed: boolean } | null;
    }>;
  };
  weeklyGoals: Array<{
    id: string;
    title: string;
    currentValue: number;
    targetValue: number;
    status: string;
  }>;
  monthlyGoals: Array<{
    id: string;
    title: string;
    currentValue: number;
    targetValue: number;
    status: string;
  }>;
}

export function DashboardPage() {
  const { user, refreshUser, celebrate, showToast } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest<DashboardResponse>("/profile/dashboard", {
        cacheKey: "dashboard",
      });
      setData(res);
      checkAndFireReminders(
        res.personalSummary.todayHabits.map((h) => ({
          id: h.id,
          name: h.name,
          reminderTime: h.reminderTime,
          completedToday: Boolean(h.todayCompletion?.completed),
        })),
        Boolean(user?.settings?.notificationsEnabled && user?.settings?.habitReminders)
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load dashboard", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, user?.settings?.habitReminders, user?.settings?.notificationsEnabled]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleLogEntry = async (habitId: string, payload: Record<string, unknown>) => {
    try {
      const res = await apiRequest<{
        queuedOffline?: boolean;
        reward?: {
          xpGranted: boolean;
          leveledUp: boolean;
          newLevel: number;
          unlockedAchievements: Array<{ code: string; title: string }>;
        };
      }>(`/habits/${habitId}/entries`, {
        method: "POST",
        body: JSON.stringify(payload),
        offlineLabel: "Personal habit completion",
      });

      if (res.queuedOffline) {
        showToast("Saved offline! Will sync automatically when back online.", "info");
        return;
      }

      const reward = res.reward;
      if (reward && (reward.leveledUp || (reward.unlockedAchievements?.length ?? 0) > 0)) {
        celebrate({
          title: reward.leveledUp
            ? `Level Up! Welcome to Level ${reward.newLevel}`
            : "Achievement Unlocked!",
          subtitle: "Your daily consistency just paid off.",
          badges: reward.unlockedAchievements,
        });
      } else if (reward?.xpGranted) {
        showToast("Habit completed! XP & Coins added.", "success");
      } else {
        showToast("Progress updated!", "success");
      }

      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not log habit", "error");
    }
  };

  const handleUndo = async (habitId: string) => {
    try {
      await apiRequest(`/habits/${habitId}/undo`, { method: "POST" });
      showToast("Habit unmarked for today", "info");
      await Promise.all([loadDashboard(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Undo failed", "error");
    }
  };

  const handleCreateHabit = async (values: HabitFormValues) => {
    await apiRequest("/habits", {
      method: "POST",
      body: JSON.stringify(values),
    });
    showToast("Habit created!", "success");
    await loadDashboard();
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-32 hq-card animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-28 hq-card animate-pulse" />
          <div className="h-28 hq-card animate-pulse" />
          <div className="h-28 hq-card animate-pulse" />
        </div>
      </div>
    );
  }

  const quote =
    MOTIVATIONAL_QUOTES[
      new Date().getDate() % MOTIVATIONAL_QUOTES.length
    ];

  return (
    <div className="space-y-6">
      {/* Top Greeting & Daily Progress Hero */}
      <div className="hq-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-gradient-to-br from-[var(--hq-card)] via-[var(--hq-card)] to-[var(--hq-secondary)]/60">
        <div className="space-y-2 max-w-xl">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--hq-primary)]">
            {formatReadableDate(data?.logicalDate)}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {getGreeting()}, {data?.profile.displayName || user?.profile.displayName}!
          </h1>
          <p className="text-sm text-[var(--hq-muted)]">{quote}</p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> New Habit
            </Button>
            <Link to="/friends">
              <Button variant="secondary">
                <Users className="w-4 h-4" /> Duo Challenges
              </Button>
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-5 self-start md:self-center">
          <CircularDailyProgress
            percentage={data?.personalSummary.dailyPercentage ?? 0}
            completed={data?.personalSummary.completedCount ?? 0}
            total={data?.personalSummary.totalCount ?? 0}
          />
          <div className="space-y-2 text-xs">
            <div className="font-bold text-sm">Today&apos;s Personal Focus</div>
            <div className="text-[var(--hq-muted)]">
              {data?.personalSummary.completedCount ?? 0} of{" "}
              {data?.personalSummary.totalCount ?? 0} scheduled habits done
            </div>
            <div className="w-40">
              <div className="flex justify-between text-[11px] font-semibold mb-1">
                <span>Level {data?.levelInfo.level ?? 1}</span>
                <span>
                  {data?.levelInfo.currentLevelXp ?? 0}/{data?.levelInfo.nextLevelXp ?? 100} XP
                </span>
              </div>
              <ProgressBar
                value={data?.levelInfo.currentLevelXp ?? 0}
                max={data?.levelInfo.nextLevelXp ?? 100}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stat Cards — Clearly Separating Personal Streaks vs Duo Streaks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 flex items-center gap-4">
          <StreakFlameIllustration className="w-12 h-12 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-[var(--hq-muted)]">
              Personal Overall Streak
            </div>
            <div className="text-2xl font-extrabold">
              {data?.personalSummary.overallCurrentStreak ?? 0} days
            </div>
            <div className="text-[11px] text-[var(--hq-muted)]">
              Longest: {data?.personalSummary.overallLongestStreak ?? 0} days
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4 border-[var(--hq-success)]/30">
          <DuoPartnersIllustration className="w-12 h-12 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-[var(--hq-muted)]">
              Active Duo Challenges
            </div>
            <div className="text-2xl font-extrabold">
              {data?.duoSummary.activeCount ?? 0} active
            </div>
            <div className="text-[11px] text-[var(--hq-muted)]">
              Independent from personal streaks
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--hq-secondary)] text-[var(--hq-primary)] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[var(--hq-muted)]">
              XP &amp; Current Level
            </div>
            <div className="text-2xl font-extrabold">
              Lv.{data?.levelInfo.level ?? 1}
            </div>
            <div className="text-[11px] text-[var(--hq-muted)]">
              {data?.profile.totalXp ?? 0} total XP earned
            </div>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F2A65A]/15 text-[#F2A65A] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[var(--hq-muted)]">
              Coins &amp; Freezes
            </div>
            <div className="text-2xl font-extrabold">
              {data?.profile.coins ?? 0} coins
            </div>
            <div className="text-[11px] text-[var(--hq-muted)]">
              {data?.profile.personalStreakFreezes ?? 0} streak freeze(s)
            </div>
          </div>
        </Card>
      </div>

      {/* Main Split: Left Personal Today Checklist | Right Duo Summary & Goals */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Today's Personal Habits */}
        <div className="xl:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Flame className="w-5 h-5 text-[var(--hq-warning)]" />
                Today&apos;s Personal Habits
              </h2>
              <p className="text-xs text-[var(--hq-muted)]">
                Complete all due habits below to grow your Personal Overall Streak.
              </p>
            </div>
            <Link
              to="/habits"
              className="text-xs font-bold text-[var(--hq-primary)] inline-flex items-center gap-1 hover:underline"
            >
              Manage all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {!data || data.personalSummary.todayHabits.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <div className="text-base font-bold">No personal habits scheduled for today</div>
              <p className="text-xs text-[var(--hq-muted)] max-w-md mx-auto">
                Add your daily water intake, wake-up time, LeetCode practice, or morning routine to start building momentum.
              </p>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4" /> Add Your First Habit
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {data.personalSummary.todayHabits.map((h) => (
                <HabitCard
                  key={h.id}
                  habit={h}
                  onLogEntry={handleLogEntry}
                  onUndo={handleUndo}
                  compact
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Separate Duo Streak Summary + Weekly/Monthly Goals */}
        <div className="space-y-6">
          {/* Duo Summary Card */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--hq-success)]" />
                Friends &amp; Duo Streaks
              </h3>
              <Link
                to="/friends"
                className="text-xs font-bold text-[var(--hq-primary)] hover:underline"
              >
                Open Duo Hub
              </Link>
            </div>
            <p className="text-[11px] text-[var(--hq-muted)]">
              Separate mutual challenges — both partners must complete today before the deadline.
            </p>

            {!data || data.duoSummary.challenges.length === 0 ? (
              <div className="rounded-xl bg-[var(--hq-secondary)]/50 p-4 text-center space-y-2">
                <div className="text-xs font-bold">No active duo challenges yet</div>
                <Link to="/friends">
                  <Button size="sm" variant="secondary">
                    Invite a Friend
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {data.duoSummary.challenges.map((c) => {
                  const bothDone = c.me.completed && Boolean(c.partner?.completed);
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[var(--hq-border)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm truncate">{c.title}</span>
                        <StreakBadge days={c.currentStreak} tone="duo" />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <Avatar name={c.me.displayName} src={c.me.avatarUrl} size="sm" />
                          <Badge variant={c.me.completed ? "success" : "warning"}>
                            You: {c.me.completed ? "Done" : "Pending"}
                          </Badge>
                        </div>
                        {c.partner && (
                          <div className="flex items-center gap-1.5">
                            <Badge variant={c.partner.completed ? "success" : "warning"}>
                              {c.partner.displayName.split(" ")[0]}:{" "}
                              {c.partner.completed ? "Done" : "Pending"}
                            </Badge>
                            <Avatar
                              name={c.partner.displayName}
                              src={c.partner.avatarUrl}
                              size="sm"
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--hq-muted)]">
                        <span>
                          {bothDone
                            ? "Both completed today!"
                            : "Shared streak: Waiting for both"}
                        </span>
                        <span>{formatCountdown(c.remainingSeconds)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Weekly & Monthly Goals */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base flex items-center gap-2">
                <Target className="w-4 h-4 text-[var(--hq-primary)]" />
                Goals Progress
              </h3>
              <Link
                to="/goals"
                className="text-xs font-bold text-[var(--hq-primary)] hover:underline"
              >
                All goals
              </Link>
            </div>

            {data &&
            data.weeklyGoals.length === 0 &&
            data.monthlyGoals.length === 0 ? (
              <div className="rounded-xl bg-[var(--hq-secondary)]/50 p-4 text-center space-y-2">
                <div className="text-xs font-bold">No weekly or monthly goals yet</div>
                <Link to="/goals">
                  <Button size="sm" variant="secondary">
                    Set a Goal
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {data?.weeklyGoals.slice(0, 3).map((g) => (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold truncate">{g.title}</span>
                      <span className="text-[var(--hq-muted)] font-bold">
                        {g.currentValue}/{g.targetValue}
                      </span>
                    </div>
                    <ProgressBar
                      value={g.currentValue}
                      max={g.targetValue}
                      color={g.status === "COMPLETED" ? "var(--hq-success)" : "var(--hq-primary)"}
                    />
                  </div>
                ))}
                {data?.monthlyGoals.slice(0, 2).map((g) => (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold truncate">{g.title} (Monthly)</span>
                      <span className="text-[var(--hq-muted)] font-bold">
                        {g.currentValue}/{g.targetValue}
                      </span>
                    </div>
                    <ProgressBar
                      value={g.currentValue}
                      max={g.targetValue}
                      color={g.status === "COMPLETED" ? "var(--hq-success)" : "var(--hq-warning)"}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--hq-border)] flex items-center justify-between text-xs">
              <span className="text-[var(--hq-muted)] flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-[var(--hq-primary)]" /> View badges &amp; shop
              </span>
              <Link to="/achievements" className="font-bold text-[var(--hq-primary)]">
                Achievements
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <HabitFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateHabit}
        todayStr={data?.logicalDate || new Date().toISOString().slice(0, 10)}
      />
    </div>
  );
}
