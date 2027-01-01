import { describe, expect, it } from "vitest";
import { getMockUsageDaily, getMockUsageModelBreakdown, getMockUsageSummary } from "./mock-data";

describe("DuneTally demo usage", () => {
  it("keeps dates unchanged as the calendar and rolling ranges overlap", () => {
    const month = { from: "2026-12-01", to: "2026-12-31", seed: "readme" };
    const week = { ...month, from: "2026-12-25" };
    const rows = getMockUsageDaily(week).data;
    expect(getMockUsageDaily(month).data.slice(-7)).toEqual(rows);
    expect(getMockUsageSummary(week).totals.total_tokens).toBe(
      rows.reduce((sum, row) => sum + row.total_tokens, 0),
    );
  });

  it("keeps the demo tool breakdown recognizable and reconciled with the total", () => {
    const range = { from: "2026-12-01", to: "2026-12-31", seed: "readme" };
    const { sources } = getMockUsageModelBreakdown(range);
    const total = getMockUsageSummary(range).totals.total_tokens;
    const withModels = sources.flatMap(source => source.models);
    expect(withModels.every(model => model.model && model.model !== "unknown")).toBe(true);
    const grouped = sources.reduce((sum, source) => sum + source.totals.total_tokens, 0);
    expect(Math.abs(total - grouped)).toBeLessThanOrEqual(sources.length);
  });
});
