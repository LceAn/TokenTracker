// This fork: the grain a range is drawn at, the quick picks of the Custom
// popover, and what "total" starts at. Upstream keeps its own helpers
// (date-range, daily-breakdown, details); what the fork adds lives here, so
// a sync touches as few upstream files as possible.
//
// The grain follows the span of the range:
//   up to 92 days        one bar a day
//   93 days to 2 years   one bar a week, merged on this side from the daily rows
//   longer               one bar a month, merged the same way
// "total" is drawn by month from the monthly rows the server sends.

import { ALL_TIME_START, formatDateUTC } from "./date-range";
import { sortDetailRows } from "./detail-sort";

export type RangeGrain = "hourly" | "daily" | "weekly" | "monthly";

type Row = Record<string, any>;

export const DAILY_GRAIN_MAX_DAYS = 92;
// Two years, leap day included.
export const WEEKLY_GRAIN_MAX_DAYS = 731;

// "total" asks the monthly endpoint for this many months. The local API
// ignores the number and answers with every month it has; a cloud function
// gives back at most 36 (report-account.ts), so a larger number would only
// make the mock data longer.
export const ALL_TIME_MONTHS_REQUEST = 36;

const DAY = 86_400_000;

const SUM_KEYS = [
  "total_tokens",
  "billable_total_tokens",
  "input_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
  "conversation_count",
  "total_cost_usd",
];

const TOKEN_KEYS = [
  "total_tokens",
  "billable_total_tokens",
  "input_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
];

function parseDayKey(value: unknown): Date | null {
  const raw = String(value ?? "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return formatDateUTC(date) === raw ? date : null;
}

function addDays(date: Date, amount: number): Date {
  return new Date(date.getTime() + amount * DAY);
}

function monthKeyOf(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Days in the range, first and last counted; 0 when an end is not a plain date. */
export function daySpan(from?: string | null, to?: string | null): number {
  const start = parseDayKey(from);
  const end = parseDayKey(to);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / DAY) + 1;
}

/** Months from the month of a "YYYY-MM-DD" day, as a "YYYY-MM" key. */
export function monthKeyShift(dayKey?: string | null, months = 0): string | null {
  const date = parseDayKey(dayKey);
  if (!date) return null;
  const cursor = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  return `${Math.floor(cursor / 12)}-${String((cursor % 12) + 1).padStart(2, "0")}`;
}

/** Months between two "YYYY-MM" keys, both counted. */
export function monthSpan(fromMonth?: string | null, toMonth?: string | null): number {
  const parse = (value: unknown) => {
    const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ""));
    return match ? Number(match[1]) * 12 + Number(match[2]) : NaN;
  };
  const from = parse(fromMonth);
  const to = parse(toMonth);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.abs(to - from) + 1;
}

/** First day of the month `months` back from the month of `to`. */
export function windowStart(to?: string | null, months = 1): string | null {
  const month = monthKeyShift(to, -(Math.max(1, months) - 1));
  return month ? `${month}-01` : null;
}

/** The grain a range is drawn at. */
export function rangeGrain({
  period,
  from,
  to,
}: { period?: string | null; from?: string | null; to?: string | null }): RangeGrain {
  if (period === "day") return "hourly";
  if (period === "total") return "monthly";
  if (period !== "custom") return "daily";
  const span = daySpan(from, to);
  if (span > WEEKLY_GRAIN_MAX_DAYS) return "monthly";
  if (span > DAILY_GRAIN_MAX_DAYS) return "weekly";
  return "daily";
}

function emptyBucket(key: { day?: string; month?: string }): Row {
  return {
    ...key,
    total_tokens: null,
    billable_total_tokens: null,
    input_tokens: null,
    cached_input_tokens: null,
    cache_creation_input_tokens: null,
    output_tokens: null,
    reasoning_output_tokens: null,
    conversation_count: null,
    total_cost_usd: null,
    missing: true,
    future: false,
  };
}

function addInto(target: Row, row: Row) {
  for (const key of SUM_KEYS) {
    if (row[key] == null || row[key] === "") continue;
    const value = Number(row[key]);
    if (!Number.isFinite(value)) continue;
    target[key] = Number(target[key] ?? 0) + value;
  }
  const models = row.models;
  if (models && typeof models === "object" && !Array.isArray(models)) {
    const into = target.models ?? (target.models = {});
    for (const [name, raw] of Object.entries(models)) {
      const value = Number(raw);
      if (Number.isFinite(value)) into[name] = Number(into[name] ?? 0) + value;
    }
  }
}

function finishBuckets(buckets: Map<string, Row>, sortKey: "day" | "month"): Row[] {
  // A bucket counts as recorded when any of its days is; it is still to come
  // only when every day in it is.
  for (const bucket of buckets.values()) {
    if (bucket.observed) {
      bucket.missing = false;
      bucket.future = false;
    } else if (bucket.arrived) {
      bucket.future = false;
    } else {
      bucket.missing = false;
      bucket.future = true;
    }
    delete bucket.observed;
    delete bucket.arrived;
  }
  return Array.from(buckets.values()).sort((a, b) => (a[sortKey] < b[sortKey] ? -1 : a[sortKey] > b[sortKey] ? 1 : 0));
}

/**
 * Daily rows merged into weeks, Monday to Sunday as the Week tab counts them.
 * A week's `day` is its Monday; `weekStart` and `weekEnd` are the days the
 * range actually covers when it begins or ends inside the week.
 */
export function aggregateRowsByWeek(
  rows: Row[] | null | undefined,
  { from, to }: { from?: string | null; to?: string | null } = {},
): Row[] {
  const weeks = new Map<string, Row>();
  const firstBound = parseDayKey(from);
  const lastBound = parseDayKey(to);
  for (const row of Array.isArray(rows) ? rows : []) {
    const date = parseDayKey(row?.day);
    if (!date) continue;
    const monday = new Date(date);
    monday.setUTCDate(monday.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const key = formatDateUTC(monday);
    let week = weeks.get(key);
    if (!week) {
      week = emptyBucket({ day: key });
      week.weekStart = firstBound && firstBound > monday ? formatDateUTC(firstBound) : key;
      weeks.set(key, week);
    }
    if (!row.future) week.arrived = true;
    if (row.missing || row.future) continue;
    week.observed = true;
    addInto(week, row);
  }
  const list = finishBuckets(weeks, "day");
  for (const week of list) {
    const monday = parseDayKey(week.day);
    if (!monday) continue;
    const sunday = formatDateUTC(addDays(monday, 6));
    week.weekEnd = lastBound && lastBound.getTime() < monday.getTime() + 6 * DAY
      ? formatDateUTC(lastBound)
      : sunday;
  }
  return list;
}

/** Daily rows merged into months, in the shape of the server's monthly rows. */
export function aggregateRowsByMonth(rows: Row[] | null | undefined): Row[] {
  const months = new Map<string, Row>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const date = parseDayKey(row?.day);
    if (!date) continue;
    const key = monthKeyOf(date);
    let month = months.get(key);
    if (!month) {
      month = emptyBucket({ month: key });
      months.set(key, month);
    }
    if (!row.future) month.arrived = true;
    if (row.missing || row.future) continue;
    month.observed = true;
    addInto(month, row);
  }
  return finishBuckets(months, "month");
}

function hasTokens(row: any): boolean {
  return TOKEN_KEYS.some((key) => {
    const value = Number(row?.[key]);
    return row?.[key] != null && row?.[key] !== "" && Number.isFinite(value) && value !== 0;
  });
}

/** The first month with any usage, as a "YYYY-MM" key, or null. */
export function firstRecordedMonth(rows: Row[] | null | undefined): string | null {
  const ordered = sortDetailRows(Array.isArray(rows) ? rows.filter((row) => row?.month) : [], {
    key: "month",
    dir: "asc",
  });
  const first = ordered.find((row) => !row?.future && hasTokens(row));
  return first ? String(first.month) : null;
}

/**
 * "total": the monthly rows from the first month with usage on, so the chart
 * does not open on years of empty months. Twelve months at the least, so a
 * record that began this month is not one lone bar. With nothing recorded at
 * all, the last two years, which is what the tab used to show.
 */
export function trimAllTimeMonths(rows: Row[] | null | undefined, todayKey?: string | null): Row[] {
  const ordered = sortDetailRows(Array.isArray(rows) ? rows.filter((row) => row?.month) : [], {
    key: "month",
    dir: "asc",
  });
  if (!ordered.length) return [];
  const firstIndex = ordered.findIndex((row) => !row?.future && hasTokens(row));
  if (firstIndex === -1) return ordered.slice(-24);
  const floor = monthKeyShift(todayKey, -11);
  const floorIndex = floor ? ordered.findIndex((row) => String(row.month) >= floor) : -1;
  // Usage older than twelve months: from the first month of it. Newer: from
  // twelve months back, so the chart is never one or two bars.
  const start = floorIndex >= 0 ? Math.min(floorIndex, firstIndex) : firstIndex;
  return ordered.slice(start);
}

/** The quick picks of the Custom popover, in the order they are listed. */
export const RANGE_PRESETS = Object.freeze([
  "today",
  "yesterday",
  "last7",
  "last14",
  "last30",
  "last90",
  "thisMonth",
  "lastMonth",
  "thisYear",
  "lastYear",
  "last12Months",
  "all",
] as const);

export type RangePreset = (typeof RANGE_PRESETS)[number];

// A pick that is exactly what a tab shows goes to that tab, so each range has
// one place and the tab strip says which one is on.
export const RANGE_PRESET_TAB: Readonly<Record<string, string>> = Object.freeze({
  today: "day",
  thisMonth: "month",
  last12Months: "year",
  all: "total",
});

/** The days a pick stands for on a given day, or null for a pick there is no name for. */
export function getRangePresetRange(id: string, todayKey: string): { from: string; to: string } | null {
  const today = parseDayKey(todayKey);
  if (!today || !(RANGE_PRESETS as readonly string[]).includes(id)) return null;
  const day = (amount: number) => formatDateUTC(addDays(today, amount));
  const monthStart = (delta: number) => `${monthKeyShift(todayKey, delta)}-01`;
  const monthEnd = (delta: number) =>
    formatDateUTC(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + delta + 1, 0)));
  switch (id) {
    case "today":
      return { from: todayKey, to: todayKey };
    case "yesterday":
      return { from: day(-1), to: day(-1) };
    case "last7":
      return { from: day(-6), to: todayKey };
    case "last14":
      return { from: day(-13), to: todayKey };
    case "last30":
      return { from: day(-29), to: todayKey };
    case "last90":
      return { from: day(-89), to: todayKey };
    case "thisMonth":
      return { from: monthStart(0), to: monthEnd(0) };
    case "lastMonth":
      return { from: monthStart(-1), to: monthEnd(-1) };
    case "thisYear": {
      return { from: `${today.getUTCFullYear()}-01-01`, to: todayKey };
    }
    case "lastYear": {
      const year = today.getUTCFullYear() - 1;
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    }
    case "last12Months":
      return { from: monthStart(-11), to: todayKey };
    case "all":
      return { from: ALL_TIME_START, to: todayKey };
    default:
      return null;
  }
}

/** The pick a range is the same as today, or null. */
export function matchRangePreset(from?: string | null, to?: string | null, todayKey?: string | null): RangePreset | null {
  if (!from || !to || !todayKey) return null;
  for (const id of RANGE_PRESETS) {
    const range = getRangePresetRange(id, todayKey);
    if (range && range.from === from && range.to === to) return id;
  }
  return null;
}

/** "March 2024" in the dashboard's language, from a "YYYY-MM" key. */
export function formatMonthYear(monthKey?: string | null, locale?: string | null): string {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey ?? ""));
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  try {
    return new Intl.DateTimeFormat(locale?.trim() || "en", {
      year: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(date);
  } catch (_error) {
    return String(monthKey);
  }
}
