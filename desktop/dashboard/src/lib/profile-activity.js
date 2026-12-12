// What a profile page draws of a user's days. The server sends one point for
// every day of the period ({ date, total_tokens }); a chart shows them by
// month, by week or by day. Which one a period opens on follows from how
// long the period is, so that two weeks of use are not one lonely bar.

export const ACTIVITY_RANGES = ["month", "week", "day"];

// How many buckets each range shows, counting back from the latest day.
export const ACTIVITY_BUCKET_COUNTS = { month: 12, week: 12, day: 30 };

const DAY_MS = 86400000;

const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

function dayTime(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  if (!match) return null;
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(time) ? time : null;
}

/**
 * The first day of the week a day is in, Monday. A day that is not a date
 * has none.
 */
export function weekStartOf(date) {
  const time = dayTime(date);
  if (time === null) return null;
  const weekday = new Date(time).getUTCDay();
  return isoDay(time - ((weekday + 6) % 7) * DAY_MS);
}

/** The bucket a day belongs to under a range: its month, its week's Monday, or itself. */
export function bucketKeyFor(range, date) {
  const day = String(date || "");
  if (dayTime(day) === null) return null;
  if (range === "month") return day.slice(0, 7);
  if (range === "week") return weekStartOf(day);
  return day;
}

/**
 * Put the days into buckets under a range, in order of their first day. Each
 * carries its tokens, how many days it counts and how many of those had use,
 * and the latest day in it. `latest` marks the bucket the last day falls in:
 * the month, week or day still going on.
 *
 * @returns {{ buckets: Array<{ key: string, start: string, end: string, tokens: number, days: number, activeDays: number, latest: boolean }>, max: number, total: number }}
 */
export function bucketActivity(rows, range) {
  const buckets = [];
  const byKey = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const date = String(row?.date || "");
    const key = bucketKeyFor(range, date);
    if (!key) continue;
    const tokens = Math.max(0, Number(row?.total_tokens) || 0);
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = { key, start: date, end: date, tokens: 0, days: 0, activeDays: 0, latest: false };
      byKey.set(key, bucket);
      buckets.push(bucket);
    }
    if (date < bucket.start) bucket.start = date;
    if (date > bucket.end) bucket.end = date;
    bucket.tokens += tokens;
    bucket.days += 1;
    if (tokens > 0) bucket.activeDays += 1;
  }
  buckets.sort((a, b) => a.key.localeCompare(b.key));
  // The server's days come in order, the latest being the period's last day.
  // A list that is not in order is read by its last entry all the same.
  const lastKey = Array.isArray(rows) && rows.length ? bucketKeyFor(range, rows[rows.length - 1]?.date) : null;
  for (const bucket of buckets) {
    if (bucket.key === lastKey) bucket.latest = true;
  }
  return {
    buckets,
    max: buckets.reduce((most, bucket) => Math.max(most, bucket.tokens), 0),
    total: buckets.reduce((sum, bucket) => sum + bucket.tokens, 0),
  };
}

/**
 * The range a period opens on. Days suit a few weeks, weeks a few months,
 * and months a year.
 */
export function openingRange(dayCount) {
  const days = Number(dayCount) || 0;
  if (days < 60) return "day";
  if (days < 200) return "week";
  return "month";
}

/**
 * The ranges a period has bars enough to show. A few days have no months
 * worth the name: twelve days are one month and a bit.
 */
export function offeredRanges(rows, least = 4) {
  return ACTIVITY_RANGES.filter((range) => bucketActivity(rows, range).buckets.length >= least);
}

/**
 * The range the chart is on: the one asked for while it is offered, else the
 * one the period opens on, else the first offered. None, when no range has
 * bars enough.
 */
export function chooseRange(offered, asked, dayCount) {
  const list = Array.isArray(offered) ? offered : [];
  if (list.includes(asked)) return asked;
  const opening = openingRange(dayCount);
  if (list.includes(opening)) return opening;
  return list[0] || null;
}

/**
 * A month, a week or a day, named for what is shown when a bar is pointed
 * at: a month with its year, as a year's chart has two Januaries in it. On
 * the axis (`axis`), where a name has one bar's width to fit in, a month is
 * its name alone.
 *
 * @param {string} range
 * @param {{ start: string, end: string }} bucket
 * @param {string} locale a language tag, as copy() is translating into
 * @param {{ axis?: boolean }} [options]
 */
export function bucketLabel(range, bucket, locale, { axis = false } = {}) {
  const start = dayTime(bucket.start);
  if (start === null) return bucket.key;
  try {
    if (range === "month") {
      const month = axis ? { month: "short" } : { month: "short", year: "numeric" };
      return new Intl.DateTimeFormat(locale, { ...month, timeZone: "UTC" }).format(start);
    }
    return new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric", timeZone: "UTC" }).format(start);
  } catch {
    return range === "month" ? bucket.key : bucket.start;
  }
}

/**
 * How many axis labels fit: the first and the last always, and one in every
 * few between, so that twelve bars do not read as one word.
 */
export function axisLabelIndexes(count, slots = 6) {
  if (count <= 0) return [];
  if (count <= slots) return Array.from({ length: count }, (_, index) => index);
  const step = Math.ceil(count / (slots - 1));
  const shown = new Set([0, count - 1]);
  for (let index = 0; index < count - 1; index += step) shown.add(index);
  return [...shown].sort((a, b) => a - b);
}
