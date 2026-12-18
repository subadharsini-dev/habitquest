import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { HABIT_CATEGORIES } from "../lib/utils";
import { Button, Card, Input, Select } from "../components/ui/Primitives";
import { HabitCard, type HabitItem } from "../components/habits/HabitCard";
import { HabitFormModal, type HabitFormValues } from "../components/habits/HabitFormModal";

export function HabitsPage() {
  const { refreshUser, celebrate, showToast } = useAuth();
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [logicalDate, setLogicalDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"default" | "streak" | "name">("default");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HabitItem | null>(null);

  const loadHabits = useCallback(async () => {
    try {
      const res = await apiRequest<{ logicalDate: string; habits: HabitItem[] }>(
        `/habits?includeArchived=${showArchived}`,
        { cacheKey: `habits_${showArchived}` }
      );
      setHabits(res.habits);
      setLogicalDate(res.logicalDate);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load habits", "error");
    } finally {
      setLoading(false);
    }
  }, [showArchived, showToast]);

  useEffect(() => {
    void loadHabits();
  }, [loadHabits]);

  const filtered = useMemo(() => {
    let list = habits.filter((h) => {
      if (categoryFilter !== "ALL" && h.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          h.name.toLowerCase().includes(q) ||
          (h.description || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (sortBy === "streak") {
      list = [...list].sort(
        (a, b) => (b.streak?.currentStreak ?? 0) - (a.streak?.currentStreak ?? 0)
      );
    } else if (sortBy === "name") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [habits, categoryFilter, search, sortBy]);

  const handleSave = async (values: HabitFormValues) => {
    if (values.id) {
      await apiRequest(`/habits/${values.id}`, {
        method: "PUT",
        body: JSON.stringify(values),
      });
      showToast("Habit updated!", "success");
    } else {
      await apiRequest("/habits", {
        method: "POST",
        body: JSON.stringify(values),
      });
      showToast("Habit created!", "success");
    }
    await loadHabits();
  };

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
        showToast("Queued offline for safe sync!", "info");
        return;
      }
      const reward = res.reward;
      if (reward && (reward.leveledUp || (reward.unlockedAchievements?.length ?? 0) > 0)) {
        celebrate({
          title: reward.leveledUp
            ? `Level ${reward.newLevel} Reached!`
            : "Badge Unlocked!",
          subtitle: "Keep building your personal streak.",
          badges: reward.unlockedAchievements,
        });
      } else {
        showToast(reward?.xpGranted ? "Completed! +XP & Coins" : "Entry saved", "success");
      }
      await Promise.all([loadHabits(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not log entry", "error");
    }
  };

  const handleUndo = async (habitId: string) => {
    await apiRequest(`/habits/${habitId}/undo`, { method: "POST" });
    showToast("Unmarked for today", "info");
    await Promise.all([loadHabits(), refreshUser()]);
  };

  const handleTogglePause = async (habit: HabitItem) => {
    await apiRequest(`/habits/${habit.id}`, {
      method: "PUT",
      body: JSON.stringify({ isPaused: !habit.isPaused }),
    });
    showToast(habit.isPaused ? "Habit resumed" : "Habit paused", "info");
    await loadHabits();
  };

  const handleArchive = async (habit: HabitItem) => {
    await apiRequest(`/habits/${habit.id}`, {
      method: "PUT",
      body: JSON.stringify({ isArchived: !habit.isArchived }),
    });
    showToast(habit.isArchived ? "Habit restored" : "Habit archived", "info");
    await loadHabits();
  };

  const handleDelete = async (habit: HabitItem) => {
    if (!window.confirm(`Delete "${habit.name}" and its history?`)) return;
    await apiRequest(`/habits/${habit.id}`, { method: "DELETE" });
    showToast("Habit deleted", "info");
    await loadHabits();
  };

  const handleFreeze = async (habitId: string) => {
    try {
      await apiRequest(`/habits/${habitId}/freeze`, { method: "POST" });
      showToast("Personal Streak Freeze applied!", "success");
      await Promise.all([loadHabits(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No freezes available", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">My Habits</h1>
          <p className="text-xs text-[var(--hq-muted)] mt-0.5">
            Create unlimited custom habits across 5 tracking types.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" /> Add Habit
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--hq-muted)] absolute left-3 top-3" />
          <Input
            placeholder="Search habits..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="ALL">All Categories</option>
          {HABIT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "default" | "streak" | "name")}
        >
          <option value="default">Sort: Default</option>
          <option value="streak">Sort: Highest Streak</option>
          <option value="name">Sort: Name (A-Z)</option>
        </Select>
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--hq-muted)] cursor-pointer justify-end">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded"
          />
          Show Archived Habits
        </label>
      </Card>

      {loading ? (
        <div className="space-y-3">
          <div className="h-28 hq-card animate-pulse" />
          <div className="h-28 hq-card animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <div className="font-bold text-base">No matching habits</div>
          <p className="text-xs text-[var(--hq-muted)]">
            Try clearing your search filters or create a new habit.
          </p>
          <Button
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Create Habit
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((h) => (
            <HabitCard
              key={h.id}
              habit={h}
              onLogEntry={handleLogEntry}
              onUndo={handleUndo}
              onEdit={(item) => {
                setEditing(item);
                setModalOpen(true);
              }}
              onTogglePause={handleTogglePause}
              onArchive={handleArchive}
              onDelete={handleDelete}
              onFreeze={handleFreeze}
            />
          ))}
        </div>
      )}

      <HabitFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        todayStr={logicalDate}
        initial={
          editing
            ? {
                id: editing.id,
                name: editing.name,
                description: editing.description ?? "",
                category: editing.category,
                customCategory: editing.customCategory ?? "",
                icon: editing.icon,
                color: editing.color,
                trackingType: editing.trackingType,
                frequency: editing.frequency,
                daysOfWeek: editing.schedule?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
                targetValue: editing.targetValue,
                targetTime: editing.targetTime ?? "06:30",
                timeComparison: editing.timeComparison,
                durationMode: editing.durationMode,
                unit: editing.unit ?? "",
                reminderTime: editing.reminderTime ?? "",
                startDate: editing.startDate,
                notes: editing.notes ?? "",
              }
            : null
        }
      />
    </div>
  );
}
