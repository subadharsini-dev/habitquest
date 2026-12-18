import React, { useState } from "react";
import {
  Check,
  Clock,
  Code2,
  Droplets,
  Edit3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Snowflake,
  Trash2,
  Archive,
  ExternalLink,
} from "lucide-react";
import { Badge, Button, Input, Modal, ProgressBar, Select, Textarea } from "../ui/Primitives";
import { StreakBadge } from "../streaks/StreakVisuals";

export interface HabitItem {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  customCategory?: string | null;
  icon: string;
  color: string;
  trackingType: "CHECKBOX" | "NUMERIC" | "TIME" | "DURATION" | "LEETCODE";
  frequency: "DAILY" | "WEEKLY" | "CUSTOM";
  targetValue: number;
  targetTime?: string | null;
  timeComparison: "BEFORE" | "AFTER";
  durationMode: "MINIMUM" | "MAXIMUM";
  unit?: string | null;
  reminderTime?: string | null;
  startDate: string;
  notes?: string | null;
  isPaused: boolean;
  isArchived: boolean;
  dueToday?: boolean;
  schedule?: { daysOfWeek: number[] } | null;
  todayCompletion?: {
    totalValue: number;
    targetValue: number;
    completed: boolean;
    usedFreeze: boolean;
  } | null;
  todayEntries?: Array<{
    id: string;
    value: number;
    recordedTime?: string | null;
    leetcodeNumber?: number | null;
    leetcodeTitle?: string | null;
    leetcodeDifficulty?: string | null;
  }>;
  streak?: {
    currentStreak: number;
    longestStreak: number;
    totalCompletedDays: number;
    completionRate30d?: number;
  };
  currentStreak?: number;
}

export function HabitCard({
  habit,
  onLogEntry,
  onUndo,
  onEdit,
  onTogglePause,
  onArchive,
  onDelete,
  onFreeze,
  compact = false,
}: {
  habit: HabitItem;
  onLogEntry: (habitId: string, payload: Record<string, unknown>) => Promise<void>;
  onUndo: (habitId: string) => Promise<void>;
  onEdit?: (habit: HabitItem) => void;
  onTogglePause?: (habit: HabitItem) => Promise<void>;
  onArchive?: (habit: HabitItem) => Promise<void>;
  onDelete?: (habit: HabitItem) => Promise<void>;
  onFreeze?: (habitId: string) => Promise<void>;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [numericInput, setNumericInput] = useState("500");
  const [timeInput, setTimeInput] = useState(habit.targetTime || "06:15");
  const [hoursInput, setHoursInput] = useState("0");
  const [minsInput, setMinsInput] = useState("30");
  const [leetModalOpen, setLeetModalOpen] = useState(false);
  const [leetForm, setLeetForm] = useState({
    leetcodeNumber: "",
    leetcodeTitle: "",
    leetcodeDifficulty: "MEDIUM",
    leetcodeTopic: "Arrays & Hashing",
    leetcodeUrl: "",
    leetcodeLang: "TypeScript",
    leetcodeCode: "",
    leetcodeApproach: "",
  });

  const isCompleted = Boolean(habit.todayCompletion?.completed);
  const isFrozen = Boolean(habit.todayCompletion?.usedFreeze);
  const currentTotal = habit.todayCompletion?.totalValue ?? 0;
  const streakDays = habit.streak?.currentStreak ?? habit.currentStreak ?? 0;

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleLeetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await onLogEntry(habit.id, {
        value: 1,
        leetcodeNumber: leetForm.leetcodeNumber ? Number(leetForm.leetcodeNumber) : undefined,
        leetcodeTitle: leetForm.leetcodeTitle || "Practice Problem",
        leetcodeDifficulty: leetForm.leetcodeDifficulty,
        leetcodeTopic: leetForm.leetcodeTopic,
        leetcodeUrl: leetForm.leetcodeUrl || undefined,
        leetcodeLang: leetForm.leetcodeLang,
        leetcodeCode: leetForm.leetcodeCode || undefined,
        leetcodeApproach: leetForm.leetcodeApproach || undefined,
      });
      setLeetModalOpen(false);
      setLeetForm({
        leetcodeNumber: "",
        leetcodeTitle: "",
        leetcodeDifficulty: "MEDIUM",
        leetcodeTopic: "Arrays & Hashing",
        leetcodeUrl: "",
        leetcodeLang: "TypeScript",
        leetcodeCode: "",
        leetcodeApproach: "",
      });
    });
  };

  return (
    <div
      className={`hq-card p-4 transition-all ${
        isCompleted
          ? "border-[#65B98A]/50 bg-[#65B98A]/[0.04]"
          : habit.isPaused
            ? "opacity-75"
            : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shrink-0"
            style={{ backgroundColor: habit.color || "#8B70D6" }}
          >
            {habit.trackingType === "LEETCODE" ? (
              <Code2 className="w-5 h-5" />
            ) : habit.trackingType === "NUMERIC" ? (
              <Droplets className="w-5 h-5" />
            ) : habit.trackingType === "TIME" || habit.trackingType === "DURATION" ? (
              <Clock className="w-5 h-5" />
            ) : (
              <Check className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-bold text-sm sm:text-base text-[var(--hq-text)] truncate">
                {habit.name}
              </h4>
              <Badge variant="muted">
                {habit.category === "CUSTOM" && habit.customCategory
                  ? habit.customCategory
                  : habit.category.replace("_", " ")}
              </Badge>
              {habit.isPaused && <Badge variant="warning">Paused</Badge>}
              {isFrozen && <Badge variant="default">Frozen</Badge>}
              {isCompleted && <Badge variant="success">Completed</Badge>}
            </div>
            {habit.description && !compact && (
              <p className="text-xs text-[var(--hq-muted)] mt-0.5 line-clamp-2">
                {habit.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-[var(--hq-muted)]">
              <StreakBadge days={streakDays} />
              <span>
                Target:{" "}
                <strong className="text-[var(--hq-text)]">
                  {habit.trackingType === "TIME"
                    ? `${habit.timeComparison === "BEFORE" ? "Before" : "After"} ${habit.targetTime}`
                    : habit.trackingType === "DURATION"
                      ? `${habit.durationMode === "MAXIMUM" ? "Max" : "Min"} ${habit.targetValue} min`
                      : `${habit.targetValue} ${habit.unit || (habit.trackingType === "CHECKBOX" ? "done" : "")}`}
                </strong>
              </span>
              {habit.streak?.completionRate30d !== undefined && (
                <span>30d: {habit.streak.completionRate30d}%</span>
              )}
            </div>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isCompleted && !isFrozen && onFreeze && !habit.isPaused && (
            <button
              type="button"
              onClick={() => runAction(() => onFreeze(habit.id))}
              title="Use Personal Streak Freeze"
              className="p-2 rounded-lg text-[var(--hq-primary)] hover:bg-[var(--hq-secondary)] cursor-pointer"
              disabled={busy}
            >
              <Snowflake className="w-4 h-4" />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(habit)}
              title="Edit habit"
              className="p-2 rounded-lg text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)] hover:text-[var(--hq-text)] cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
          {onTogglePause && (
            <button
              type="button"
              onClick={() => runAction(() => onTogglePause(habit))}
              title={habit.isPaused ? "Resume habit" : "Pause habit"}
              className="p-2 rounded-lg text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)] hover:text-[var(--hq-text)] cursor-pointer"
            >
              {habit.isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          {onArchive && (
            <button
              type="button"
              onClick={() => runAction(() => onArchive(habit))}
              title={habit.isArchived ? "Unarchive" : "Archive habit"}
              className="p-2 rounded-lg text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)] hover:text-[var(--hq-text)] cursor-pointer"
            >
              <Archive className="w-4 h-4" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => runAction(() => onDelete(habit))}
              title="Delete habit"
              className="p-2 rounded-lg text-[var(--hq-muted)] hover:bg-[#E06C75]/15 hover:text-[#E06C75] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Tracking Area */}
      {!habit.isPaused && !habit.isArchived && (
        <div className="mt-3.5 pt-3 border-t border-[var(--hq-border)]">
          {habit.trackingType === "CHECKBOX" && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--hq-muted)]">
                {isCompleted ? "Great job today!" : "Mark today's completion"}
              </span>
              {isCompleted ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => runAction(() => onUndo(habit.id))}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Undo
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="success"
                  disabled={busy}
                  onClick={() => runAction(() => onLogEntry(habit.id, { value: 1 }))}
                >
                  <Check className="w-3.5 h-3.5" /> Mark Complete
                </Button>
              )}
            </div>
          )}

          {habit.trackingType === "NUMERIC" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--hq-text)]">
                  {currentTotal} / {habit.targetValue} {habit.unit || ""}
                </span>
                <span className="text-[var(--hq-muted)]">
                  {Math.min(100, Math.round((currentTotal / habit.targetValue) * 100))}%
                </span>
              </div>
              <ProgressBar
                value={currentTotal}
                max={habit.targetValue}
                color={isCompleted ? "var(--hq-success)" : habit.color}
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {[250, 500].map((preset) => (
                  <Button
                    key={preset}
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      runAction(() => onLogEntry(habit.id, { value: preset }))
                    }
                  >
                    +{preset} {habit.unit || ""}
                  </Button>
                ))}
                <div className="flex items-center gap-1.5 ml-auto">
                  <Input
                    type="number"
                    min={1}
                    value={numericInput}
                    onChange={(e) => setNumericInput(e.target.value)}
                    className="w-24 h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(() =>
                        onLogEntry(habit.id, { value: Number(numericInput) || 1 })
                      )
                    }
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </Button>
                </div>
              </div>
            </div>
          )}

          {habit.trackingType === "TIME" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--hq-muted)]">
                {habit.todayEntries && habit.todayEntries.length > 0
                  ? `Logged at ${habit.todayEntries[habit.todayEntries.length - 1].recordedTime}`
                  : `Target: ${habit.timeComparison === "BEFORE" ? "Before" : "After"} ${habit.targetTime}`}
              </span>
              <div className="flex items-center gap-2">
                <Input
                  type="time"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  className="w-32 h-8 text-xs"
                />
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runAction(() =>
                      onLogEntry(habit.id, { value: 1, recordedTime: timeInput })
                    )
                  }
                >
                  Log Time
                </Button>
              </div>
            </div>
          )}

          {habit.trackingType === "DURATION" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--hq-text)]">
                  {currentTotal} min logged (
                  {habit.durationMode === "MAXIMUM" ? "Limit" : "Target"}{" "}
                  {habit.targetValue} min)
                </span>
              </div>
              <ProgressBar
                value={currentTotal}
                max={habit.targetValue}
                color={
                  habit.durationMode === "MAXIMUM" && currentTotal > habit.targetValue
                    ? "var(--hq-danger)"
                    : "var(--hq-success)"
                }
              />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Input
                  type="number"
                  min={0}
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="w-16 h-8 text-xs"
                  aria-label="Hours"
                />
                <span className="text-xs text-[var(--hq-muted)]">hrs</span>
                <Input
                  type="number"
                  min={0}
                  value={minsInput}
                  onChange={(e) => setMinsInput(e.target.value)}
                  className="w-16 h-8 text-xs"
                  aria-label="Minutes"
                />
                <span className="text-xs text-[var(--hq-muted)]">min</span>
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={busy}
                  onClick={() => {
                    const totalMins =
                      (Number(hoursInput) || 0) * 60 + (Number(minsInput) || 0);
                    if (totalMins > 0) {
                      runAction(() => onLogEntry(habit.id, { value: totalMins }));
                    }
                  }}
                >
                  Log Duration
                </Button>
              </div>
            </div>
          )}

          {habit.trackingType === "LEETCODE" && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[var(--hq-muted)]">
                  Solved today: <strong className="text-[var(--hq-text)]">{currentTotal}</strong> /{" "}
                  {habit.targetValue}
                </span>
                <Button size="sm" onClick={() => setLeetModalOpen(true)}>
                  <Code2 className="w-3.5 h-3.5" /> Log LeetCode Problem
                </Button>
              </div>
              {habit.todayEntries && habit.todayEntries.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {habit.todayEntries.map((e) => (
                    <Badge key={e.id} variant="default">
                      #{e.leetcodeNumber || "?"} {e.leetcodeTitle}{" "}
                      {e.leetcodeDifficulty ? `(${e.leetcodeDifficulty})` : ""}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* LeetCode Problem Logger Modal */}
      <Modal
        open={leetModalOpen}
        onClose={() => setLeetModalOpen(false)}
        title="Log LeetCode Problem"
        subtitle={`Habit: ${habit.name}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleLeetSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Problem #
              </label>
              <Input
                type="number"
                placeholder="1"
                value={leetForm.leetcodeNumber}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeNumber: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Problem Name *
              </label>
              <Input
                required
                placeholder="Two Sum"
                value={leetForm.leetcodeTitle}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeTitle: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Difficulty
              </label>
              <Select
                value={leetForm.leetcodeDifficulty}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeDifficulty: e.target.value })
                }
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Topic
              </label>
              <Input
                value={leetForm.leetcodeTopic}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeTopic: e.target.value })
                }
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Language
              </label>
              <Input
                value={leetForm.leetcodeLang}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeLang: e.target.value })
                }
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Problem URL
            </label>
            <div className="flex items-center gap-2">
              <Input
                placeholder="https://leetcode.com/problems/two-sum/"
                value={leetForm.leetcodeUrl}
                onChange={(e) =>
                  setLeetForm({ ...leetForm, leetcodeUrl: e.target.value })
                }
              />
              {leetForm.leetcodeUrl && (
                <a
                  href={leetForm.leetcodeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-lg bg-[var(--hq-secondary)] text-[var(--hq-primary)]"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Approach / Explanation
            </label>
            <Textarea
              rows={2}
              placeholder="Hash map lookup in O(n) time..."
              value={leetForm.leetcodeApproach}
              onChange={(e) =>
                setLeetForm({ ...leetForm, leetcodeApproach: e.target.value })
              }
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Solution Code (optional)
            </label>
            <Textarea
              rows={4}
              className="font-mono text-xs"
              placeholder="function twoSum(nums, target) { ... }"
              value={leetForm.leetcodeCode}
              onChange={(e) =>
                setLeetForm({ ...leetForm, leetcodeCode: e.target.value })
              }
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setLeetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : "Save & Complete"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
