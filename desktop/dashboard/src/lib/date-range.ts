import { getLocalDateParts } from "./timezone";

type DateRangeOptions = {
  timeZone?: string;
  offsetMinutes?: number;
  now?: Date;
};

export function formatDateUTC(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

export function formatDateLocal(d: any) {
  const date = d instanceof Date ? d : new Date(d);
  if (!Number.isFinite(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateString(yyyyMmDd: any) {
  if (!yyyyMmDd) return null;
  const raw = String(yyyyMmDd).trim();
  const parts = raw.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return null;
  }
  const dt = new Date(Date.UTC(y, m, d));
  if (!Number.isFinite(dt.getTime())) return null;
  return formatDateUTC(dt) === raw ? dt : null;
}

function formatDateParts(parts: any) {
  if (!parts) return "";
  const y = parts.year;
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  if (!y || !m || !d) return "";
  return `${y}-${m}-${d}`;
}

export function getRangeForPeriod(
  period: any,
  { timeZone, offsetMinutes, now }: DateRangeOptions = {},
) {
  const baseDate = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const parts = getLocalDateParts({ timeZone, offsetMinutes, date: baseDate });
  if (!parts) {
    const fallbackKey = formatDateLocal(new Date());
    return { from: fallbackKey, to: fallbackKey };
  }
  const to = formatDateParts(parts);
  const today = parseDateString(to);
  if (!today) return { from: to, to };

  if (period === "day") {
    return { from: to, to };
  }

  if (period === "week") {
    const fromDate = new Date(today);
    const day = fromDate.getUTCDay();
    const offset = (day + 6) % 7; // Monday start
    fromDate.setUTCDate(fromDate.getUTCDate() - offset);
    const toDate = new Date(fromDate);
    toDate.setUTCDate(toDate.getUTCDate() + 6);
    return { from: formatDateUTC(fromDate), to: formatDateUTC(toDate) };
  }

  if (period === "month") {
    const fromDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const toDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
    return { from: formatDateUTC(fromDate), to: formatDateUTC(toDate) };
  }

  // "total": last 24 months (local month window).
  if (period === "total") {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 23, 1));
    return { from: formatDateUTC(start), to };
  }

  // Default to week (safe fallback)
  return getRangeForPeriod("week");
}

// --- Time of day on a custom range (xiufengsun/TokenTracker#1073) ---
// Usage is stored in half-hour buckets, so a custom range can also carry a
// start and an end time. Both are optional: without a start the range begins
// at 00:00, without an end it runs to the end of the last day.

// Minutes after midnight that close the last day when no end time is set.
const END_OF_DAY_MINUTES = 24 * 60;

/** "HH:mm" as a time input reports it; "" for anything that is not a clock time. */
export function normalizeTimeOfDay(value: any): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return "";
  const hours = Number(match[1]);
  if (hours > 23 || Number(match[2]) > 59) return "";
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
}

function timeMinutesOrDefault(value: any, fallback: number): number {
  const time = normalizeTimeOfDay(value);
  return time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : fallback;
}

function dayMinuteStamp(day: any, minutes: number): number | null {
  if (typeof day !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime()) || formatDateUTC(date) !== day) return null;
  return date.getTime() + minutes * 60_000;
}

/**
 * Whether a range with times spans anything: its start must come before its
 * end. Compared as clock time, which is also how the range is entered; the
 * server turns both ends into instants in the page's zone.
 */
export function isTimeRangeValid({
  from,
  to,
  fromTime,
  toTime,
}: { from?: any; to?: any; fromTime?: any; toTime?: any } = {}): boolean {
  const start = dayMinuteStamp(from, timeMinutesOrDefault(fromTime, 0));
  const end = dayMinuteStamp(to, timeMinutesOrDefault(toTime, END_OF_DAY_MINUTES));
  return start !== null && end !== null && start < end;
}

/**
 * Cache key segment of a time window. Empty without a window, so every key
 * that existed before times were introduced stays byte for byte the same.
 */
export function timeWindowCacheKey(fromTime: any, toTime: any): string {
  const from = normalizeTimeOfDay(fromTime);
  const to = normalizeTimeOfDay(toTime);
  if (!from && !to) return "";
  const compact = (time: string, fallback: string) => (time ? time.replace(":", "") : fallback);
  return `.t${compact(from, "0000")}-${compact(to, "2400")}`;
}
