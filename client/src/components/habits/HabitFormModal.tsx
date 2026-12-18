import React, { useState, useEffect } from "react";
import { Modal, Button, Input, Select, Textarea } from "../ui/Primitives";
import { HABIT_CATEGORIES, TRACKING_TYPES } from "../../lib/utils";

export interface HabitFormValues {
  id?: string;
  name: string;
  description: string;
  category: string;
  customCategory: string;
  icon: string;
  color: string;
  trackingType: "CHECKBOX" | "NUMERIC" | "TIME" | "DURATION" | "LEETCODE";
  frequency: "DAILY" | "WEEKLY" | "CUSTOM";
  daysOfWeek: number[];
  targetValue: number;
  targetTime: string;
  timeComparison: "BEFORE" | "AFTER";
  durationMode: "MINIMUM" | "MAXIMUM";
  unit: string;
  reminderTime: string;
  startDate: string;
  notes: string;
}

const ICONS = ["Sparkles", "Droplets", "Sunrise", "Code2", "BookOpen", "Dumbbell", "Apple", "Moon", "Brain", "Heart"];
const COLORS = ["#8B70D6", "#65B98A", "#F2A65A", "#5B8DEF", "#E07A9F", "#4EB5A9"];
const DAYS = [
  { d: 1, label: "Mon" },
  { d: 2, label: "Tue" },
  { d: 3, label: "Wed" },
  { d: 4, label: "Thu" },
  { d: 5, label: "Fri" },
  { d: 6, label: "Sat" },
  { d: 0, label: "Sun" },
];

export function HabitFormModal({
  open,
  onClose,
  onSubmit,
  initial,
  todayStr,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: HabitFormValues) => Promise<void>;
  initial?: Partial<HabitFormValues> | null;
  todayStr: string;
}) {
  const [form, setForm] = useState<HabitFormValues>({
    name: "",
    description: "",
    category: "HEALTH",
    customCategory: "",
    icon: "Sparkles",
    color: "#8B70D6",
    trackingType: "CHECKBOX",
    frequency: "DAILY",
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    targetValue: 1,
    targetTime: "06:30",
    timeComparison: "BEFORE",
    durationMode: "MINIMUM",
    unit: "",
    reminderTime: "",
    startDate: todayStr,
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      setForm({
        id: initial?.id,
        name: initial?.name ?? "",
        description: initial?.description ?? "",
        category: initial?.category ?? "HEALTH",
        customCategory: initial?.customCategory ?? "",
        icon: initial?.icon ?? "Sparkles",
        color: initial?.color ?? "#8B70D6",
        trackingType: initial?.trackingType ?? "CHECKBOX",
        frequency: initial?.frequency ?? "DAILY",
        daysOfWeek: initial?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
        targetValue: initial?.targetValue ?? 1,
        targetTime: initial?.targetTime ?? "06:30",
        timeComparison: initial?.timeComparison ?? "BEFORE",
        durationMode: initial?.durationMode ?? "MINIMUM",
        unit: initial?.unit ?? "",
        reminderTime: initial?.reminderTime ?? "",
        startDate: initial?.startDate ?? todayStr,
        notes: initial?.notes ?? "",
      });
    }
  }, [open, initial, todayStr]);

  const toggleDay = (day: number) => {
    setForm((prev) => {
      const exists = prev.daysOfWeek.includes(day);
      const next = exists
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day];
      return { ...prev, daysOfWeek: next.length > 0 ? next : [day] };
    });
  };

  const handleTrackingChange = (trackingType: HabitFormValues["trackingType"]) => {
    setForm((prev) => ({
      ...prev,
      trackingType,
      targetValue:
        trackingType === "NUMERIC"
          ? 2000
          : trackingType === "DURATION"
            ? 30
            : 1,
      unit:
        trackingType === "NUMERIC"
          ? "ml"
          : trackingType === "DURATION"
            ? "min"
            : trackingType === "LEETCODE"
              ? "problems"
              : "",
      icon:
        trackingType === "LEETCODE"
          ? "Code2"
          : trackingType === "TIME"
            ? "Sunrise"
            : trackingType === "NUMERIC"
              ? "Droplets"
              : prev.icon,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Habit name is required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save habit");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={form.id ? "Edit Habit" : "Create Personal Habit"}
      subtitle="Personal habits track your individual consistency and never affect duo streaks."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-[#E06C75]/15 px-3.5 py-2.5 text-xs font-semibold text-[#C64954]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Habit Name *
            </label>
            <Input
              placeholder="e.g., Drink 2L Water, Solve 1 LeetCode"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Category
            </label>
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {HABIT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {form.category === "CUSTOM" && (
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Custom Category Label
            </label>
            <Input
              placeholder="e.g., Creative Writing"
              value={form.customCategory}
              onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
            Description
          </label>
          <Input
            placeholder="Short motivating note about why this matters"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1.5">
            Tracking Type
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TRACKING_TYPES.map((t) => {
              const active = form.trackingType === t.value;
              return (
                <button
                  type="button"
                  key={t.value}
                  onClick={() => handleTrackingChange(t.value)}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                    active
                      ? "border-[var(--hq-primary)] bg-[var(--hq-secondary)]/60"
                      : "border-[var(--hq-border)] hover:border-[var(--hq-primary)]/40"
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--hq-text)]">{t.label}</div>
                  <div className="text-[11px] text-[var(--hq-muted)] mt-0.5">{t.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {form.trackingType === "NUMERIC" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Daily Target
              </label>
              <Input
                type="number"
                min={1}
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Unit (ml, steps, pages)
              </label>
              <Input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="ml"
              />
            </div>
          </div>
        )}

        {form.trackingType === "TIME" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Target Time
              </label>
              <Input
                type="time"
                value={form.targetTime}
                onChange={(e) => setForm({ ...form, targetTime: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Rule
              </label>
              <Select
                value={form.timeComparison}
                onChange={(e) =>
                  setForm({
                    ...form,
                    timeComparison: e.target.value as "BEFORE" | "AFTER",
                  })
                }
              >
                <option value="BEFORE">At or Before Target (e.g., Wake/Sleep)</option>
                <option value="AFTER">At or After Target</option>
              </Select>
            </div>
          </div>
        )}

        {form.trackingType === "DURATION" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Target Minutes (e.g., 30 or 120)
              </label>
              <Input
                type="number"
                min={1}
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
                Mode
              </label>
              <Select
                value={form.durationMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    durationMode: e.target.value as "MINIMUM" | "MAXIMUM",
                  })
                }
              >
                <option value="MINIMUM">Minimum Goal (Study / Exercise)</option>
                <option value="MAXIMUM">Maximum Limit (Screen Time)</option>
              </Select>
            </div>
          </div>
        )}

        {form.trackingType === "LEETCODE" && (
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Daily Problem Target
            </label>
            <Input
              type="number"
              min={1}
              value={form.targetValue}
              onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Frequency
            </label>
            <Select
              value={form.frequency}
              onChange={(e) => {
                const freq = e.target.value as HabitFormValues["frequency"];
                setForm({
                  ...form,
                  frequency: freq,
                  daysOfWeek:
                    freq === "DAILY"
                      ? [0, 1, 2, 3, 4, 5, 6]
                      : freq === "WEEKLY"
                        ? [1]
                        : form.daysOfWeek,
                });
              }}
            >
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="CUSTOM">Custom Days</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Reminder Time
            </label>
            <Input
              type="time"
              value={form.reminderTime}
              onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
              Start Date
            </label>
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
        </div>

        {(form.frequency === "WEEKLY" || form.frequency === "CUSTOM") && (
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1.5">
              Scheduled Days (non-scheduled days won&apos;t break your overall streak)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((item) => {
                const selected = form.daysOfWeek.includes(item.d);
                return (
                  <button
                    type="button"
                    key={item.d}
                    onClick={() => toggleDay(item.d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                      selected
                        ? "bg-[var(--hq-primary)] text-white"
                        : "bg-[var(--hq-secondary)] text-[var(--hq-muted)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1.5">
              Icon
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((ic) => (
                <button
                  type="button"
                  key={ic}
                  onClick={() => setForm({ ...form, icon: ic })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border ${
                    form.icon === ic
                      ? "border-[var(--hq-primary)] bg-[var(--hq-secondary)] text-[var(--hq-primary)]"
                      : "border-[var(--hq-border)] text-[var(--hq-muted)]"
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1.5">
              Accent Color
            </label>
            <div className="flex items-center gap-2 pt-1">
              {COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setForm({ ...form, color: c })}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    form.color === c ? "scale-115 ring-2 ring-offset-2 ring-[var(--hq-primary)]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--hq-muted)] mb-1">
            Notes (optional)
          </label>
          <Textarea
            rows={2}
            placeholder="Any reminders, rules, or helpful context..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : form.id ? "Update Habit" : "Create Habit"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
