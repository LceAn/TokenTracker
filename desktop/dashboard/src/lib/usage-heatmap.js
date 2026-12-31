import { activityScale } from "./activity-heatmap";
import { resolveDisplayTokens } from "./model-breakdown";

// Use the same time-zone adjusted buckets as the usage table. In particular,
// never expand "total" into a daily calendar starting at the Unix epoch.
export function buildUsageHeatmap({ period, from, to, rows, annual, timeWindow }) {
  const key = period === "day" ? "hour" : period === "total" ? "month" : "day";
  const precision = key === "month" ? 7 : 10;
  const inRange = (row) => {
    const date = String(row?.[key] || "").slice(0, precision);
    return date >= from.slice(0, precision) && date <= to.slice(0, precision);
  };
  const source = (rows || []).filter(inRange);
  const details = new Map();
  if (key === "day" && !timeWindow) {
    for (const week of annual?.weeks || []) {
      for (const entry of week || []) {
        if (entry?.models) details.set(entry.day, entry);
      }
    }
  }

  const cells = source.map(row => {
    const day = key === "hour" ? row.hour.slice(0, 16).replace("T", " ") : row[key];
    const value = row.missing || row.future ? 0 : Math.max(0, resolveDisplayTokens(row));
    const extra = details.get(day);
    const models = row.models || (extra && Number(extra.billable_total_tokens ?? extra.value ?? extra.total_tokens) === value
      ? extra.models : null);
    return { day, value, grain: key, models, missing: !!row.missing, future: !!row.future };
  }).sort((a, b) => a.day.localeCompare(b.day));
  const { levelFor } = activityScale(cells.map(cell => cell.value));
  for (const cell of cells) cell.level = levelFor(cell.value);

  const calendar = key === "day" && cells.length > 62;
  const weekday = cells.length && key === "day" ? (new Date(cells[0].day + "T00:00:00Z").getUTCDay() + 6) % 7 : 0;
  const offset = calendar || cells.length > 7 ? weekday : 0;
  // The long calendar reads down each week. Short calendars and time
  // intervals read across, keeping partial first and last weeks aligned.
  const columns = calendar ? Math.ceil((offset + cells.length) / 7)
    : key === "hour" ? 6 : key === "month" ? Math.min(6, cells.length) : 7;
  const depth = calendar ? 7 : Math.ceil((offset + cells.length) / columns);
  const weeks = cells.length ? Array.from({ length: columns }, () => Array(depth).fill(null)) : [];
  cells.forEach((cell, i) => {
    const index = offset + i;
    const col = calendar ? Math.floor(index / 7) : index % columns;
    const row = calendar ? index % 7 : Math.floor(index / columns);
    weeks[col][row] = cell;
  });
  return { weeks, from, to, week_starts_on: "mon", grain: key, calendar, weekday: offset ? 0 : weekday };
}
