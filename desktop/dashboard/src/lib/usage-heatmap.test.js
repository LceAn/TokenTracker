import { describe, expect, it } from "vitest";
import { buildUsageHeatmap } from "./usage-heatmap";

const from = "2024-02-01";
const daily = length => Array.from({ length }, (_, i) => ({
  day: new Date(Date.UTC(2024, 1, 1 + i)).toISOString().slice(0, 10),
  billable_total_tokens: 10 + i, total_tokens: 12345,
}));
const all = result => result.weeks.flat().filter(Boolean);

describe("range heatmap", () => {
  it("filters out stale rows and preserves the half-hour local clock and billable amount", () => {
    const rows = [
      { hour: "2024-01-31T23:30:00", total_tokens: 324 },
      { hour: "2024-02-01T00:30:00", total_tokens: 1024, billable_total_tokens: 9 },
      { hour: "2024-02-01T00:00:00", total_tokens: 11 },
    ];
    const map = buildUsageHeatmap({ period: "day", from, to: from, rows });
    expect(map.grain).toBe("hour");
    expect(all(map).map(c => [c.day, c.value])).toEqual([["2024-02-01 00:00", 11], ["2024-02-01 00:30", 9]]);
  });

  it("keeps a short custom interval in chronological order starting on the actual weekday", () => {
    const map = buildUsageHeatmap({ period: "custom", from, to: "2024-02-04", rows: daily(12) });
    expect(map.weekday).toBe(3);
    expect(map.calendar).toBe(false);
    expect(all(map).map(c => c.value)).toEqual([10, 11, 12, 13]);
    expect(all(map).at(-1).level).toBeGreaterThan(all(map)[0].level);
  });

  it("aligns leap February to Monday and handles missing and future records", () => {
    const rows = daily(29);
    rows[5].missing = true;
    rows[28].future = true;
    const map = buildUsageHeatmap({ period: "month", from, to: "2024-02-29", rows });
    expect(map.weeks[3][0].day).toBe(from);
    expect(map.weeks[0][0]).toBeNull();
    expect(map.weeks[1][1]).toMatchObject({ missing: true, value: 0, level: 0 });
    expect(map.weeks[3][4]).toMatchObject({ future: true, value: 0, level: 0 });
    expect(all(map)).toHaveLength(29);
  });

  it("fits a long range exactly, including both partial weeks", () => {
    const rows = daily(366);
    const map = buildUsageHeatmap({ period: "custom", from, to: rows.at(-1).day, rows });
    expect(map.calendar).toBe(true);
    expect(all(map).map(c => c.day)).toEqual(rows.map(r => r.day));
    expect(map.weeks[0][3].day).toBe(from);
  });

  it("shows only available months for total and does not pad an empty period", () => {
    const args = { period: "total", from: "1970-01-01", to: from };
    const map = buildUsageHeatmap({ ...args, rows: [{ month: "2024-02", total_tokens: 13 }] });
    expect(map.grain).toBe("month");
    expect(all(map)).toHaveLength(1);
    expect(buildUsageHeatmap(args).weeks).toEqual([]);
  });

  it("uses annual model detail only when its bucket matches the filtered day's amount", () => {
    const models = { sample: 10 };
    const args = { period: "custom", from, to: from, rows: daily(1), annual: { weeks: [[{ day: from, value: 10, models }]] } };
    expect(all(buildUsageHeatmap(args))[0].models).toEqual(models);
    expect(all(buildUsageHeatmap({ ...args, timeWindow: "partial" }))[0].models).toBeNull();
    expect(all(buildUsageHeatmap({ ...args, rows: [{ day: from, total_tokens: 2 }] }))[0].models).toBeNull();
  });
});
