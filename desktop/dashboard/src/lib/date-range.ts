import { getLocalDateParts } from "./timezone";

type DateRangeOptions = {
  timeZone?: string;
  offsetMinutes?: number;
  now?: Date;
};

// This fork: "total" asks for everything. The earliest date a source can
// carry stands for "no start", as it already does for the leaderboard's total
// window, because the request has to be the same on the local API (which
// matches every day against it) and on a cloud function (which requires a
// from).
export const ALL_TIME_START = "1970-01-01";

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

  // This fork: "year" is the last twelve months, from the first day of the
  // month eleven back to today.
  if (period === "year") {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
    return { from: formatDateUTC(start), to };
  }

  // This fork: "total" is everything, not the last 24 months. The page
  // starts the chart at the first month that has usage.
  if (period === "total") {
    return { from: ALL_TIME_START, to };
  }

  // Default to week (safe fallback)
  return getRangeForPeriod("week");
}
