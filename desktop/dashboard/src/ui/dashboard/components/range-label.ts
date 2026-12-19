// This fork: the days a range covers, written so the reader can tell how long
// it is. The calendar's formatDateShort leaves the year out, which reads as
// one year when "Jan 1 — Dec 19" is in fact twenty-four months — which is
// what the Total tab used to open on.
import { format, type Locale } from "date-fns";

function parseDay(value: unknown): Date | null {
  if (!value) return null;
  const parts = String(value).split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isFinite(date.getTime()) ? date : null;
}

function formatDay(date: Date, locale: Locale | undefined, withYear: boolean): string {
  const options = locale ? { locale } : undefined;
  const code = locale?.code || "en-US";
  // The Latin pattern reads "12月 1, 2025" in these; the languages have their own order.
  if (code === "zh-CN" || code === "zh-TW" || code === "ja") {
    return format(date, withYear ? "yyyy年M月d日" : "M月d日", options);
  }
  if (code === "ko") {
    return format(date, withYear ? "yyyy년 M월 d일" : "M월 d일", options);
  }
  return format(date, withYear ? "MMM d, yyyy" : "MMM d", options);
}

/**
 * "Dec 1 — Dec 19" inside one year, "Dec 1, 2025 — Jan 3, 2026" across two,
 * and a single day as one date. A year that is not the current one is always
 * said.
 */
export function formatRangeDates(
  from: unknown,
  to: unknown,
  locale: Locale | undefined,
  today: Date = new Date(),
): string {
  const start = parseDay(from);
  const end = parseDay(to);
  if (!start || !end) return "";
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  const thisYear = today.getFullYear();
  if (start.getTime() === end.getTime()) return formatDay(end, locale, endYear !== thisYear);
  const acrossYears = startYear !== endYear;
  return `${formatDay(start, locale, acrossYears)} — ${formatDay(end, locale, acrossYears || endYear !== thisYear)}`;
}
