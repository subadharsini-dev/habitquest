export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

export function getZonedParts(date: Date, timezone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  timeStr: string;
} {
  let tz = timezone || "UTC";
  try {
    // Validate timezone
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(date);
  } catch {
    tz = "UTC";
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour") === 24 ? 0 : get("hour");
  const minute = get("minute");
  const second = get("second");

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hour)}:${pad(minute)}`,
  };
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split("-").map(Number);
  const [y2, m2, d2] = toDateStr.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

export function getLogicalDate(
  now: Date = new Date(),
  timezone: string = "UTC",
  dailyResetTime: string = "00:00"
): string {
  const zoned = getZonedParts(now, timezone);
  const currentMins = zoned.hour * 60 + zoned.minute;
  const resetMins = parseTimeToMinutes(dailyResetTime);
  if (currentMins < resetMins) {
    return addDays(zoned.dateStr, -1);
  }
  return zoned.dateStr;
}

export function getWeekRange(
  dateStr: string,
  weekStart: "MONDAY" | "SUNDAY" = "MONDAY"
): { weekStartDate: string; weekEndDate: string } {
  const dow = getDayOfWeek(dateStr); // 0=Sun..6=Sat
  const offset = weekStart === "MONDAY" ? (dow === 0 ? -6 : 1 - dow) : -dow;
  const weekStartDate = addDays(dateStr, offset);
  const weekEndDate = addDays(weekStartDate, 6);
  return { weekStartDate, weekEndDate };
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function isBeforeChallengeDeadline(
  now: Date,
  timezone: string,
  logicalDate: string,
  dailyDeadline: string
): boolean {
  const zoned = getZonedParts(now, timezone);
  if (zoned.dateStr < logicalDate) return true;
  if (zoned.dateStr > logicalDate) return false;
  const curMins = zoned.hour * 60 + zoned.minute;
  const deadlineMins = parseTimeToMinutes(dailyDeadline);
  return curMins <= deadlineMins;
}

export function getRemainingDeadlineSeconds(
  now: Date,
  timezone: string,
  logicalDate: string,
  dailyDeadline: string
): number {
  const zoned = getZonedParts(now, timezone);
  if (zoned.dateStr > logicalDate) return 0;
  const curSecs = zoned.hour * 3600 + zoned.minute * 60 + zoned.second;
  const deadlineSecs = parseTimeToMinutes(dailyDeadline) * 60 + 59;
  if (zoned.dateStr < logicalDate) {
    const daysAhead = diffDays(zoned.dateStr, logicalDate);
    return daysAhead * 86400 + deadlineSecs - curSecs;
  }
  return Math.max(0, deadlineSecs - curSecs);
}

export function isHabitScheduledOnDate(
  dateStr: string,
  startDate: string,
  frequency: "DAILY" | "WEEKLY" | "CUSTOM",
  daysOfWeek: number[]
): boolean {
  if (dateStr < startDate) return false;
  if (frequency === "DAILY") {
    return daysOfWeek.length === 0 || daysOfWeek.includes(getDayOfWeek(dateStr));
  }
  const dow = getDayOfWeek(dateStr);
  if (daysOfWeek.length > 0) {
    return daysOfWeek.includes(dow);
  }
  // Default weekly habit schedule: same weekday as startDate
  return dow === getDayOfWeek(startDate);
}
