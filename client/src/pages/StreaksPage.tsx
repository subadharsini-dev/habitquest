import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Flame, Trophy } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Card } from "../components/ui/Primitives";
import { ContributionHeatmap, StreakBadge } from "../components/streaks/StreakVisuals";

interface CalendarSummary {
  today: string;
  month: string;
  overallStreak: {
    currentStreak: number;
    longestStreak: number;
    totalCompletedDays: number;
  };
  habitStreaks: Array<{
    habitId: string;
    name: string;
    color: string;
    isPaused: boolean;
    currentStreak: number;
    longestStreak: number;
    totalCompletedDays: number;
  }>;
  monthDays: Array<{
    date: string;
    scheduled: number;
    completed: number;
    status: "FUTURE" | "REST" | "PERFECT" | "PARTIAL" | "MISSED" | "PENDING";
  }>;
}

export function StreaksPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [summary, setSummary] = useState<CalendarSummary | null>(null);
  const [heatmap, setHeatmap] = useState<Array<{ date: string; count: number; level: number }>>([]);

  const load = useCallback(async () => {
    try {
      const [calRes, anaRes] = await Promise.all([
        apiRequest<CalendarSummary>(`/habits/calendar/summary?month=${month}`, {
          cacheKey: `calendar_${month}`,
        }),
        apiRequest<{ heatmap: Array<{ date: string; count: number; level: number }> }>(
          `/analytics?range=30d`,
          { cacheKey: "analytics_heatmap" }
        ),
      ]);
      setSummary(calRes);
      setHeatmap(anaRes.heatmap);
    } catch {
      // handled gracefully
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  };

  const firstWeekday = (() => {
    const [y, m] = month.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return dow === 0 ? 6 : dow - 1; // Mon-first offset
  })();

  const statusStyles: Record<string, string> = {
    PERFECT: "bg-[#65B98A]/20 text-[#3B9463] dark:text-[#7CD3A2] border-[#65B98A]/40",
    PARTIAL: "bg-[#8B70D6]/15 text-[var(--hq-primary)] border-[#8B70D6]/30",
    MISSED: "bg-[#E06C75]/15 text-[#C64954] dark:text-[#F08E96] border-[#E06C75]/30",
    PENDING: "bg-[#F2A65A]/15 text-[#C47425] border-[#F2A65A]/40",
    REST: "bg-[var(--hq-secondary)]/40 text-[var(--hq-muted)] border-transparent",
    FUTURE: "opacity-40 border-transparent",
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">My Streaks &amp; Calendar</h1>
        <p className="text-xs text-[var(--hq-muted)] mt-0.5">
          Personal overall streak and individual habit streaks — completely independent from Duo challenges.
        </p>
      </div>

      {/* Overall Personal Streak Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F2A65A]/15 text-[#F2A65A] flex items-center justify-center">
            <Flame className="w-6 h-6 fill-current" />
          </div>
          <div>
            <div className="text-xs text-[var(--hq-muted)] font-semibold">Current Overall Streak</div>
            <div className="text-2xl font-extrabold">
              {summary?.overallStreak.currentStreak ?? 0} days
            </div>
          </div>
        </Card>
        <Card className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--hq-secondary)] text-[var(--hq-primary)] flex items-center justify-center">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[var(--hq-muted)] font-semibold">Longest Overall Streak</div>
            <div className="text-2xl font-extrabold">
              {summary?.overallStreak.longestStreak ?? 0} days
            </div>
          </div>
        </Card>
        <Card className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#65B98A]/15 text-[#65B98A] flex items-center justify-center">
            <CalendarDays className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs text-[var(--hq-muted)] font-semibold">Total Perfect Days</div>
            <div className="text-2xl font-extrabold">
              {summary?.overallStreak.totalCompletedDays ?? 0} days
            </div>
          </div>
        </Card>
      </div>

      {/* GitHub-style Contribution Heatmap */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base">Contribution Heatmap (Last 180 Days)</h2>
          <span className="text-xs text-[var(--hq-muted)]">Hover squares for daily counts</span>
        </div>
        <ContributionHeatmap data={heatmap} />
      </Card>

      {/* Monthly Calendar + Individual Habit Streaks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Monthly Completion History ({month})</h2>
            <div className="flex items-center gap-1">
              <button
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg hover:bg-[var(--hq-secondary)] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg hover:bg-[var(--hq-secondary)] cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-[var(--hq-muted)]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {summary?.monthDays.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.completed}/${day.scheduled} completed (${day.status})`}
                className={`rounded-xl border p-2 text-center ${statusStyles[day.status]}`}
              >
                <div className="text-xs font-extrabold">{Number(day.date.slice(8, 10))}</div>
                <div className="text-[10px] mt-0.5">
                  {day.scheduled > 0 ? `${day.completed}/${day.scheduled}` : "Rest"}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-[11px] text-[var(--hq-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#65B98A]/30 inline-block" /> Perfect Day
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#8B70D6]/25 inline-block" /> Partial
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#E06C75]/25 inline-block" /> Missed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[var(--hq-secondary)] inline-block" /> Rest / Unscheduled
            </span>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base">Individual Habit Streaks</h2>
          {!summary || summary.habitStreaks.length === 0 ? (
            <p className="text-xs text-[var(--hq-muted)]">No active habits yet.</p>
          ) : (
            <div className="space-y-3">
              {summary.habitStreaks.map((hs) => (
                <div
                  key={hs.habitId}
                  className="p-3 rounded-xl border border-[var(--hq-border)] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm truncate">{hs.name}</span>
                    <StreakBadge days={hs.currentStreak} />
                  </div>
                  <div className="flex justify-between text-[11px] text-[var(--hq-muted)]">
                    <span>Longest: {hs.longestStreak}d</span>
                    <span>Total completed: {hs.totalCompletedDays}d</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
