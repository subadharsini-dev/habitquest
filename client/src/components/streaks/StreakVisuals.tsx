import React from "react";
import { Flame } from "lucide-react";

export function CircularDailyProgress({
  percentage,
  completed,
  total,
}: {
  percentage: number;
  completed: number;
  total: number;
}) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percentage));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center w-32 h-32 shrink-0">
      <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--hq-secondary)"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={clamped === 100 ? "var(--hq-success)" : "var(--hq-primary)"}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-extrabold text-[var(--hq-text)]">{clamped}%</span>
        <span className="text-[11px] font-medium text-[var(--hq-muted)]">
          {completed}/{total} done
        </span>
      </div>
    </div>
  );
}

export function ContributionHeatmap({
  data,
}: {
  data: Array<{ date: string; count: number; level: number }>;
}) {
  // Group into columns of 7 days (weeks)
  const weeks: Array<Array<{ date: string; count: number; level: number }>> = [];
  for (let i = 0; i < data.length; i += 7) {
    weeks.push(data.slice(i, i + 7));
  }

  const levelColors = [
    "bg-[var(--hq-secondary)]/70 dark:bg-white/5",
    "bg-[#8B70D6]/30",
    "bg-[#8B70D6]/55",
    "bg-[#8B70D6]/80",
    "bg-[#65B98A]",
  ];

  return (
    <div className="overflow-x-auto hq-scrollbar pb-2">
      <div className="inline-flex gap-1.5">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-1.5">
            {week.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.count} habit${day.count === 1 ? "" : "s"} completed`}
                className={`w-3.5 h-3.5 rounded-[4px] transition-colors ${levelColors[day.level] ?? levelColors[0]}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 mt-3 text-xs text-[var(--hq-muted)]">
        <span>Less</span>
        {levelColors.map((cls, i) => (
          <span key={i} className={`w-3 h-3 rounded-[3px] inline-block ${cls}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

export function StreakBadge({
  days,
  label = "day streak",
  tone = "personal",
}: {
  days: number;
  label?: string;
  tone?: "personal" | "duo";
}) {
  const active = days > 0;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
        active
          ? tone === "duo"
            ? "bg-[#65B98A]/15 text-[#3B9463] dark:text-[#7CD3A2]"
            : "bg-[#F2A65A]/15 text-[#C47425] dark:text-[#F6BA7E]"
          : "bg-[var(--hq-secondary)] text-[var(--hq-muted)]"
      }`}
    >
      <Flame className={`w-3.5 h-3.5 ${active ? "fill-current" : ""}`} />
      {days} {label}
    </span>
  );
}
