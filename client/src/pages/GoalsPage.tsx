import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Target, Trash2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Badge, Button, Card, Input, Modal, ProgressBar, Select } from "../components/ui/Primitives";

interface GoalItem {
  id: string;
  title: string;
  description?: string | null;
  metricType: string;
  targetValue: number;
  currentValue: number;
  xpReward: number;
  coinReward: number;
  status: "ACTIVE" | "COMPLETED" | "EXPIRED";
  weekStartDate?: string;
  weekEndDate?: string;
  monthKey?: string;
  habit?: { id: string; name: string } | null;
}

export function GoalsPage() {
  const { refreshUser, showToast } = useAuth();
  const [weekly, setWeekly] = useState<GoalItem[]>([]);
  const [monthly, setMonthly] = useState<GoalItem[]>([]);
  const [habits, setHabits] = useState<Array<{ id: string; name: string }>>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [goalPeriod, setGoalPeriod] = useState<"weekly" | "monthly">("weekly");
  const [form, setForm] = useState({
    title: "",
    description: "",
    habitId: "",
    metricType: "HABIT_DAYS",
    targetValue: 7,
  });

  const loadGoals = useCallback(async () => {
    try {
      const res = await apiRequest<{
        weeklyGoals: GoalItem[];
        monthlyGoals: GoalItem[];
        habits: Array<{ id: string; name: string }>;
      }>("/goals", { cacheKey: "goals" });
      setWeekly(res.weeklyGoals);
      setMonthly(res.monthlyGoals);
      setHabits(res.habits);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load goals", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest(`/goals/${goalPeriod}`, {
      method: "POST",
      body: JSON.stringify({
        ...form,
        habitId: form.habitId || null,
      }),
    });
    showToast(`${goalPeriod === "weekly" ? "Weekly" : "Monthly"} goal created!`, "success");
    setModalOpen(false);
    setForm({ title: "", description: "", habitId: "", metricType: "HABIT_DAYS", targetValue: 7 });
    await loadGoals();
  };

  const handleManualStep = async (type: "weekly" | "monthly", id: string) => {
    await apiRequest(`/goals/${type}/${id}/progress`, {
      method: "POST",
      body: JSON.stringify({ delta: 1 }),
    });
    showToast("Goal progress updated!", "success");
    await Promise.all([loadGoals(), refreshUser()]);
  };

  const handleDelete = async (type: "weekly" | "monthly", id: string) => {
    await apiRequest(`/goals/${type}/${id}`, { method: "DELETE" });
    showToast("Goal removed", "info");
    await loadGoals();
  };

  const renderList = (items: GoalItem[], type: "weekly" | "monthly") =>
    items.length === 0 ? (
      <Card className="p-6 text-center text-xs text-[var(--hq-muted)]">
        No {type} goals yet. Create one to earn bonus XP &amp; Coins!
      </Card>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((g) => {
          const pct = Math.min(100, Math.round((g.currentValue / g.targetValue) * 100));
          return (
            <Card key={g.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm sm:text-base">{g.title}</h3>
                    {g.status === "COMPLETED" && (
                      <Badge variant="success">
                        <CheckCircle2 className="w-3 h-3" /> Completed
                      </Badge>
                    )}
                  </div>
                  {g.description && (
                    <p className="text-xs text-[var(--hq-muted)] mt-0.5">{g.description}</p>
                  )}
                  <div className="text-[11px] text-[var(--hq-muted)] mt-1">
                    {g.habit ? `Linked to: ${g.habit.name}` : `Metric: ${g.metricType.replace("_", " ")}`} • Reward: +{g.xpReward} XP, +{g.coinReward} coins
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(type, g.id)}
                  className="p-1.5 rounded-lg text-[var(--hq-muted)] hover:text-[#E06C75] cursor-pointer"
                  aria-label="Delete goal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span>
                    {g.currentValue} / {g.targetValue}
                  </span>
                  <span>{pct}%</span>
                </div>
                <ProgressBar
                  value={g.currentValue}
                  max={g.targetValue}
                  color={g.status === "COMPLETED" ? "var(--hq-success)" : "var(--hq-primary)"}
                />
              </div>

              {g.status === "ACTIVE" && (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleManualStep(type, g.id)}
                  >
                    <Plus className="w-3.5 h-3.5" /> Log +1 Progress
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Weekly &amp; Monthly Goals</h1>
          <p className="text-xs text-[var(--hq-muted)] mt-0.5">
            Automatic progress syncs from your habits, or track custom milestones manually.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setGoalPeriod("weekly");
              setForm((f) => ({ ...f, targetValue: 7 }));
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> New Weekly Goal
          </Button>
          <Button
            onClick={() => {
              setGoalPeriod("monthly");
              setForm((f) => ({ ...f, targetValue: 25 }));
              setModalOpen(true);
            }}
          >
            <Target className="w-4 h-4" /> New Monthly Goal
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-extrabold text-base">Weekly Goals</h2>
        {renderList(weekly, "weekly")}
      </div>

      <div className="space-y-3">
        <h2 className="font-extrabold text-base">Monthly Goals</h2>
        {renderList(monthly, "monthly")}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Create ${goalPeriod === "weekly" ? "Weekly" : "Monthly"} Goal`}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Goal Title *
            </label>
            <Input
              required
              placeholder={
                goalPeriod === "weekly"
                  ? "Solve 7 LeetCode problems"
                  : "Complete healthy habits on 20 days"
              }
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Description
            </label>
            <Input
              placeholder="Optional note"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Tracking Mode
              </label>
              <Select
                value={form.metricType}
                onChange={(e) => setForm({ ...form, metricType: e.target.value })}
              >
                <option value="HABIT_DAYS">Auto: Habit Days</option>
                <option value="LEETCODE_COUNT">Auto: LeetCode Count</option>
                <option value="STREAK_DAYS">Auto: Overall Streak</option>
                <option value="CUSTOM">Manual Custom Goal</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Target Value
              </label>
              <Input
                type="number"
                min={1}
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })}
              />
            </div>
          </div>

          {form.metricType === "HABIT_DAYS" && (
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Link Specific Habit (optional)
              </label>
              <Select
                value={form.habitId}
                onChange={(e) => setForm({ ...form, habitId: e.target.value })}
              >
                <option value="">Any habit completion</option>
                {habits.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Goal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
