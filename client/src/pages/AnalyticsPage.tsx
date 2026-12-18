import React, { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Code2, Droplets, ExternalLink, Sparkles, TrendingUp } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Badge, Button, Card, Input } from "../components/ui/Primitives";
import { ContributionHeatmap } from "../components/streaks/StreakVisuals";

interface AnalyticsPayload {
  range: { startDate: string; endDate: string; today: string };
  consistencyScore: number;
  totalCompletedSlots: number;
  totalScheduledSlots: number;
  dailySeries: Array<{ date: string; completed: number; scheduled: number; rate: number }>;
  heatmap: Array<{ date: string; count: number; level: number }>;
  habitPerformance: Array<{
    id: string;
    name: string;
    completionRate: number;
    currentStreak: number;
    longestStreak: number;
  }>;
  waterTrend: Array<{ date: string; amount: number }>;
  wakeUpTrends: Array<{ date: string; time: string; minutes: number; habitName: string }>;
  screenTimeTrend: Array<{ date: string; minutes: number }>;
  leetcodeHistory: Array<{
    id: string;
    date: string;
    number: number | null;
    title: string | null;
    difficulty: string | null;
    topic: string | null;
    language: string | null;
    url: string | null;
    approach: string | null;
  }>;
  leetcodeStats: { totalSolved: number; easy: number; medium: number; hard: number };
  xpTrend: Array<{ date: string; xp: number }>;
}

export function AnalyticsPage() {
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "custom">("30d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<AnalyticsPayload | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ range });
    if (range === "custom" && from && to) {
      params.set("from", from);
      params.set("to", to);
    }
    const res = await apiRequest<AnalyticsPayload>(`/analytics?${params.toString()}`, {
      cacheKey: `analytics_${range}_${from}_${to}`,
    });
    setData(res);
  }, [from, range, to]);

  useEffect(() => {
    if (range !== "custom" || (from && to)) {
      void load();
    }
  }, [load, range, from, to]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Analytics &amp; Insights</h1>
          <p className="text-xs text-[var(--hq-muted)] mt-0.5">
            Track consistency, hydration, wake-up times, screen time, XP, and LeetCode solutions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["7d", "30d", "90d", "custom"] as const).map((r) => (
            <Button
              key={r}
              size="sm"
              variant={range === r ? "primary" : "outline"}
              onClick={() => setRange(r)}
            >
              {r === "7d" ? "Last 7 Days" : r === "30d" ? "Last 30 Days" : r === "90d" ? "Last 3 Months" : "Custom"}
            </Button>
          ))}
          {range === "custom" && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="h-8 w-36 text-xs"
              />
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="h-8 w-36 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="text-xs font-semibold text-[var(--hq-muted)]">Consistency Score</div>
          <div className="text-3xl font-extrabold text-[var(--hq-primary)] mt-1">
            {data?.consistencyScore ?? 0}%
          </div>
          <div className="text-[11px] text-[var(--hq-muted)] mt-1">
            {data?.totalCompletedSlots ?? 0} of {data?.totalScheduledSlots ?? 0} scheduled completions
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-semibold text-[var(--hq-muted)]">LeetCode Problems Solved</div>
          <div className="text-3xl font-extrabold mt-1">
            {data?.leetcodeStats.totalSolved ?? 0}
          </div>
          <div className="text-[11px] text-[var(--hq-muted)] mt-1">
            Easy: {data?.leetcodeStats.easy ?? 0} • Med: {data?.leetcodeStats.medium ?? 0} • Hard:{" "}
            {data?.leetcodeStats.hard ?? 0}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-semibold text-[var(--hq-muted)]">Reporting Window</div>
          <div className="text-lg font-extrabold mt-1">
            {data?.range.startDate} → {data?.range.endDate}
          </div>
          <div className="text-[11px] text-[var(--hq-muted)] mt-1">Real-time database metrics</div>
        </Card>
      </div>

      {/* Heatmap */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Habit Contribution Heatmap</h2>
        <ContributionHeatmap data={data?.heatmap ?? []} />
      </Card>

      {/* Main Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--hq-primary)]" /> Daily Completion Rate (%)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailySeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#8B70D6"
                  fill="#8B70D6"
                  fillOpacity={0.22}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-base">Individual Habit Completion (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.habitPerformance ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar dataKey="completionRate" fill="#65B98A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Droplets className="w-4 h-4 text-[#6BA8E5]" /> Water Consumption Trend
          </h3>
          <div className="h-56">
            {data && data.waterTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.waterTrend}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="amount" fill="#6BA8E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--hq-muted)]">
                Log a water/hydration numeric habit to view your trend.
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--hq-warning)]" /> XP Earned Trend
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.xpTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Line type="monotone" dataKey="xp" stroke="#F2A65A" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Wake-up & Screen Time Trends */}
      {((data?.wakeUpTrends.length ?? 0) > 0 || (data?.screenTimeTrend.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {(data?.wakeUpTrends.length ?? 0) > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="font-bold text-base">Wake-up / Time Habit Trend</h3>
              <div className="space-y-2 max-h-52 overflow-y-auto hq-scrollbar">
                {data?.wakeUpTrends.map((w, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between text-xs py-1.5 border-b border-[var(--hq-border)]"
                  >
                    <span className="font-semibold">{w.date}</span>
                    <span className="text-[var(--hq-muted)]">{w.habitName}</span>
                    <Badge variant="default">{w.time}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {(data?.screenTimeTrend.length ?? 0) > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="font-bold text-base">Screen Time Trend (Minutes)</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.screenTimeTrend ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="minutes" fill="#E07A9F" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* LeetCode Problem History */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Code2 className="w-5 h-5 text-[var(--hq-primary)]" /> LeetCode Problem History
        </h2>
        {!data || data.leetcodeHistory.length === 0 ? (
          <p className="text-xs text-[var(--hq-muted)]">
            No LeetCode problems logged in this period yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[var(--hq-border)] text-[var(--hq-muted)]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Problem</th>
                  <th className="py-2 pr-3">Difficulty</th>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="py-2 pr-3">Language</th>
                  <th className="py-2">Approach</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hq-border)]">
                {data.leetcodeHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{item.date}</td>
                    <td className="py-2.5 pr-3 font-bold">
                      {item.number ? `#${item.number} ` : ""}
                      {item.title}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block ml-1.5 text-[var(--hq-primary)]"
                        >
                          <ExternalLink className="w-3 h-3 inline" />
                        </a>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          item.difficulty === "EASY"
                            ? "success"
                            : item.difficulty === "HARD"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {item.difficulty || "MEDIUM"}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3">{item.topic || "-"}</td>
                    <td className="py-2.5 pr-3">{item.language || "-"}</td>
                    <td className="py-2.5 max-w-xs truncate text-[var(--hq-muted)]">
                      {item.approach || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
