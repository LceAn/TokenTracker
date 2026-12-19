import { describe, expect, it } from "vitest";
import { enUS, zhCN, ko } from "date-fns/locale";
import { formatRangeDates } from "../range-label";

const TODAY = new Date(2026, 11, 19);

describe("formatRangeDates (this fork)", () => {
  it("leaves the year out inside the current one, and says it across two", () => {
    expect(formatRangeDates("2026-12-01", "2026-12-19", enUS, TODAY)).toBe("Dec 1 — Dec 19");
    expect(formatRangeDates("2025-01-01", "2026-12-19", enUS, TODAY)).toBe("Jan 1, 2025 — Dec 19, 2026");
  });

  it("says the year of a range that is altogether in another year", () => {
    expect(formatRangeDates("2025-03-01", "2025-04-05", enUS, TODAY)).toBe("Mar 1 — Apr 5, 2025");
    expect(formatRangeDates("2027-01-01", "2027-01-03", enUS, TODAY)).toBe("Jan 1 — Jan 3, 2027");
  });

  it("writes a single day once", () => {
    expect(formatRangeDates("2026-12-19", "2026-12-19", enUS, TODAY)).toBe("Dec 19");
    expect(formatRangeDates("2025-12-19", "2025-12-19", enUS, TODAY)).toBe("Dec 19, 2025");
  });

  it("uses each language's own order once the year is in", () => {
    expect(formatRangeDates("2025-12-01", "2026-12-19", zhCN, TODAY)).toBe("2025年12月1日 — 2026年12月19日");
    expect(formatRangeDates("2026-12-01", "2026-12-19", zhCN, TODAY)).toBe("12月1日 — 12月19日");
    expect(formatRangeDates("2025-12-01", "2026-12-19", ko, TODAY)).toBe("2025년 12월 1일 — 2026년 12월 19일");
  });

  it("gives nothing for a day that is not one", () => {
    expect(formatRangeDates("", "2026-12-19", enUS, TODAY)).toBe("");
    expect(formatRangeDates(null, null, enUS, TODAY)).toBe("");
  });
});
