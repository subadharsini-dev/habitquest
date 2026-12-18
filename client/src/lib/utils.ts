import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export function formatReadableDate(dateStr?: string): string {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return "Deadline passed";
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  return `${mins}m ${secs}s left`;
}

export const HABIT_CATEGORIES = [
  { value: "HEALTH", label: "Health", color: "#65B98A" },
  { value: "FITNESS", label: "Fitness", color: "#F2A65A" },
  { value: "LEARNING", label: "Learning", color: "#8B70D6" },
  { value: "PRODUCTIVITY", label: "Productivity", color: "#5B8DEF" },
  { value: "PERSONAL_DEV", label: "Personal Development", color: "#E07A9F" },
  { value: "LIFESTYLE", label: "Lifestyle", color: "#4EB5A9" },
  { value: "CUSTOM", label: "Custom", color: "#858294" },
] as const;

export const TRACKING_TYPES = [
  {
    value: "CHECKBOX",
    label: "Checkbox",
    desc: "Simple done / not done (e.g., Eat dry fruits, Read a book)",
  },
  {
    value: "NUMERIC",
    label: "Numeric Counter",
    desc: "Accumulate entries across the day (e.g., 2,000 ml water, 10,000 steps)",
  },
  {
    value: "TIME",
    label: "Time Target",
    desc: "Wake up before 6:30 AM or sleep before 10:30 PM",
  },
  {
    value: "DURATION",
    label: "Duration (Hours & Mins)",
    desc: "Study/exercise minimum or screen-time maximum limit",
  },
  {
    value: "LEETCODE",
    label: "Coding & LeetCode",
    desc: "Log problem #, difficulty, topic, language, code & approach",
  },
] as const;

export const MOTIVATIONAL_QUOTES = [
  "Small daily wins compound into extraordinary transformations.",
  "Consistency beats intensity — show up for yourself today.",
  "Protect your personal streak, and cheer on your duo partner!",
  "Every completed habit is a vote for the person you are becoming.",
  "Focus on today's square in the grid. Momentum will handle the rest.",
];
