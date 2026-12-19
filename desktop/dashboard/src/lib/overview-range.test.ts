import { describe, expect, it } from "vitest";
import { ALL_TIME_START, getRangeForPeriod } from "./date-range";
import {
  aggregateRowsByMonth,
  aggregateRowsByWeek,
  daySpan,
  firstRecordedMonth,
  formatMonthYear,
  getRangePresetRange,
  matchRangePreset,
  monthKeyShift,
  monthSpan,
  RANGE_PRESET_TAB,
  RANGE_PRESETS,
  rangeGrain,
  trimAllTimeMonths,
  windowStart,
} from "./overview-range";

// 2026-12-19 is a Saturday, so the weeks below end on clean Sundays.
const TODAY = "2026-12-19";
const UTC = { timeZone: "UTC", now: new Date("2026-12-19T12:00:00Z") };

function day(key: string, tokens: number, extra: Record<string, unknown> = {}) {
  return {
    day: key,
    total_tokens: tokens,
    billable_total_tokens: tokens,
    input_tokens: tokens,
    output_tokens: 0,
    conversation_count: 1,
    ...extra,
  };
}

const gap = (key: string, extra: Record<string, unknown> = {}) => ({
  day: key,
  total_tokens: null,
  billable_total_tokens: null,
  missing: true,
  future: false,
  ...extra,
});

describe("overview-range: the tab ranges", () => {
  it("asks for everything on Total, from the earliest day there can be", () => {
    expect(getRangeForPeriod("total", UTC)).toEqual({ from: ALL_TIME_START, to: TODAY });
    expect(ALL_TIME_START).toBe("1970-01-01");
  });

  it("makes Year twelve named months: from the first day of the month eleven back", () => {
    expect(getRangeForPeriod("year", UTC)).toEqual({ from: "2026-01-01", to: TODAY });
    expect(getRangeForPeriod("year", { timeZone: "UTC", now: new Date("2026-01-15T12:00:00Z") }))
      .toEqual({ from: "2025-02-01", to: "2026-01-15" });
  });

  it("leaves the other tabs as they were", () => {
    expect(getRangeForPeriod("month", UTC)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(getRangeForPeriod("week", UTC)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });
});

describe("overview-range: daySpan and rangeGrain", () => {
  it("counts both ends, and nothing for a date that is not a plain day", () => {
    expect(daySpan("2026-12-01", "2026-12-19")).toBe(19);
    expect(daySpan("2026-12-19", "2026-12-19")).toBe(1);
    expect(daySpan("2026-12-20", "2026-12-19")).toBe(0);
    expect(daySpan("", "2026-12-19")).toBe(0);
    expect(daySpan(null, TODAY)).toBe(0);
    expect(daySpan("2026-02-30", TODAY)).toBe(0);
  });

  it("follows the period for the tabs", () => {
    expect(rangeGrain({ period: "day", from: TODAY, to: TODAY })).toBe("hourly");
    expect(rangeGrain({ period: "week", from: "2026-12-14", to: "2026-12-20" })).toBe("daily");
    expect(rangeGrain({ period: "month", from: "2026-12-01", to: "2026-12-31" })).toBe("daily");
    expect(rangeGrain({ period: "total", from: ALL_TIME_START, to: TODAY })).toBe("monthly");
  });

  it("gives a custom range a day, a week or a month per bar by its span", () => {
    expect(rangeGrain({ period: "custom", from: "2026-12-19", to: TODAY })).toBe("daily");
    // 92 days is the 19th of September to today; one day more is a week per bar.
    expect(rangeGrain({ period: "custom", from: "2026-09-19", to: TODAY })).toBe("daily");
    expect(rangeGrain({ period: "custom", from: "2026-09-18", to: TODAY })).toBe("weekly");
    expect(rangeGrain({ period: "custom", from: "2025-12-01", to: TODAY })).toBe("weekly");
    // Two years is 731 days, the 19th of December 2024; the 18th is a month per bar.
    expect(rangeGrain({ period: "custom", from: "2024-12-19", to: TODAY })).toBe("weekly");
    expect(rangeGrain({ period: "custom", from: "2024-12-18", to: TODAY })).toBe("monthly");
  });
});

describe("overview-range: merging daily rows", () => {
  it("merges a week into one row keyed by its Monday, Monday to Sunday", () => {
    const rows = [
      day("2026-12-14", 10),
      day("2026-12-15", 20, { models: { "gpt-5": 12, "claude": 8 } }),
      day("2026-12-16", 30, { models: { "claude": 30 } }),
      gap("2026-12-17"),
      day("2026-12-18", 40),
      day("2026-12-19", 50),
      day("2026-12-20", 60),
    ];
    const weeks = aggregateRowsByWeek(rows, { from: "2026-12-14", to: "2026-12-20" });
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({
      day: "2026-12-14",
      weekStart: "2026-12-14",
      weekEnd: "2026-12-20",
      total_tokens: 210,
      input_tokens: 210,
      conversation_count: 6,
      missing: false,
      future: false,
      models: { "gpt-5": 12, claude: 38 },
    });
  });

  it("says the days a partial first and last week cover, and keeps the order", () => {
    const rows = [
      gap("2026-12-16"),
      day("2026-12-17", 5),
      day("2026-12-21", 7),
      day("2026-12-22", 9),
      gap("2026-12-23", { missing: false, future: true }),
    ];
    const weeks = aggregateRowsByWeek(rows, { from: "2026-12-16", to: "2026-12-23" });
    expect(weeks.map((week) => [week.day, week.weekStart, week.weekEnd, week.billable_total_tokens])).toEqual([
      ["2026-12-14", "2026-12-16", "2026-12-20", 5],
      ["2026-12-21", "2026-12-21", "2026-12-23", 16],
    ]);
  });

  it("keeps a week with nothing recorded apart from the ones with usage", () => {
    const rows = [
      gap("2026-12-07"),
      gap("2026-12-08"),
      day("2026-12-15", 5),
      gap("2026-12-22", { missing: false, future: true }),
      gap("2026-12-23", { missing: false, future: true }),
    ];
    const weeks = aggregateRowsByWeek(rows, { from: "2026-12-07", to: "2026-12-23" });
    expect(weeks.map((week) => [week.day, week.missing, week.future, week.total_tokens])).toEqual([
      ["2026-12-07", true, false, null],
      ["2026-12-14", false, false, 5],
      ["2026-12-21", false, true, null],
    ]);
  });

  it("adds up cost and counts as numbers", () => {
    const weeks = aggregateRowsByWeek([
      day("2026-12-14", 10, { total_cost_usd: "0.5", conversation_count: 2 }),
      day("2026-12-15", 20, { total_cost_usd: 0.25, conversation_count: 3 }),
    ]);
    expect(weeks[0].total_cost_usd).toBe(0.75);
    expect(weeks[0].conversation_count).toBe(5);
  });

  it("takes a missing list or rows without a day as empty", () => {
    expect(aggregateRowsByWeek(null)).toEqual([]);
    expect(aggregateRowsByWeek([{ month: "2026-12" }, { day: "not-a-day" }])).toEqual([]);
  });

  it("merges a month the same way, in the shape of the server's monthly rows", () => {
    const months = aggregateRowsByMonth([
      day("2026-11-30", 10),
      day("2026-12-01", 20),
      day("2026-12-19", 30),
      gap("2027-01-01", { missing: false, future: true }),
    ]);
    expect(months).toHaveLength(3);
    expect(months[0]).toMatchObject({ month: "2026-11", total_tokens: 10, missing: false });
    expect(months[1]).toMatchObject({ month: "2026-12", total_tokens: 50, conversation_count: 2 });
    expect(months[2]).toMatchObject({ month: "2027-01", future: true });
    expect(months[0]).not.toHaveProperty("day");
  });
});

describe("overview-range: where Total starts", () => {
  const month = (key: string, tokens: number, extra: Record<string, unknown> = {}) => ({
    month: key,
    total_tokens: tokens,
    billable_total_tokens: tokens,
    ...extra,
  });

  it("finds the first month with usage", () => {
    expect(firstRecordedMonth([month("2026-01", 0), month("2025-11", 7), month("2026-02", 0)])).toBe("2025-11");
    expect(firstRecordedMonth([month("2026-01", 0)])).toBeNull();
    expect(firstRecordedMonth([])).toBeNull();
    expect(firstRecordedMonth(null)).toBeNull();
  });

  it("starts the rows at the first month with usage", () => {
    const rows = [
      month("2024-01", 0), month("2024-02", 0), month("2024-03", 5), month("2024-04", 9), month("2026-12", 3),
    ];
    expect(trimAllTimeMonths(rows, TODAY).map((row) => row.month))
      .toEqual(["2024-03", "2024-04", "2026-12"]);
  });

  it("keeps twelve months at the least, so a record that began this month is not one lone bar", () => {
    const monthOf = (shift: number) => monthKeyShift(TODAY, shift) ?? "";
    const rows = Array.from({ length: 40 }, (_, index) => month(monthOf(index - 39), index === 39 ? 5 : 0));
    const trimmed = trimAllTimeMonths(rows, TODAY);
    expect(trimmed).toHaveLength(12);
    expect(trimmed[0].month).toBe("2026-01");
    expect(trimmed[11].month).toBe("2026-12");
  });

  it("shows the last two years when nothing is recorded, and nothing when there are no rows", () => {
    const monthOf = (shift: number) => monthKeyShift(TODAY, shift) ?? "";
    const rows = Array.from({ length: 60 }, (_, index) => month(monthOf(index - 59), 0));
    expect(trimAllTimeMonths(rows, TODAY)).toHaveLength(24);
    expect(trimAllTimeMonths([], TODAY)).toEqual([]);
  });

  it("does not sort what is not a month", () => {
    expect(trimAllTimeMonths([{ day: "2026-12-19", total_tokens: 5 }], TODAY)).toEqual([]);
  });
});

describe("overview-range: the quick picks", () => {
  it("has the twelve picks, and four of them are what a tab shows", () => {
    expect(RANGE_PRESETS).toHaveLength(12);
    expect(RANGE_PRESET_TAB).toEqual({ today: "day", thisMonth: "month", last12Months: "year", all: "total" });
  });

  it("stands each pick for its days", () => {
    expect(RANGE_PRESETS.map((id) => [id, getRangePresetRange(id, TODAY)])).toEqual([
      ["today", { from: "2026-12-19", to: "2026-12-19" }],
      ["yesterday", { from: "2026-12-18", to: "2026-12-18" }],
      ["last7", { from: "2026-12-13", to: "2026-12-19" }],
      ["last14", { from: "2026-12-06", to: "2026-12-19" }],
      ["last30", { from: "2026-11-20", to: "2026-12-19" }],
      ["last90", { from: "2026-09-21", to: "2026-12-19" }],
      ["thisMonth", { from: "2026-12-01", to: "2026-12-31" }],
      ["lastMonth", { from: "2026-11-01", to: "2026-11-30" }],
      ["thisYear", { from: "2026-01-01", to: "2026-12-19" }],
      ["lastYear", { from: "2025-01-01", to: "2025-12-31" }],
      ["last12Months", { from: "2026-01-01", to: "2026-12-19" }],
      ["all", { from: ALL_TIME_START, to: "2026-12-19" }],
    ]);
  });

  it("counts a leap day in February and a leap year back", () => {
    expect(getRangePresetRange("lastMonth", "2024-03-15")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(getRangePresetRange("lastYear", "2024-03-15")).toEqual({ from: "2023-01-01", to: "2023-12-31" });
  });

  it("gives nothing for a name there is no pick for, or a day that is not one", () => {
    expect(getRangePresetRange("fortnight", TODAY)).toBeNull();
    expect(getRangePresetRange("today", "yesterday")).toBeNull();
  });

  it("matches the picks that are a tab to that tab's own range", () => {
    for (const [id, tab] of Object.entries(RANGE_PRESET_TAB)) {
      expect(getRangePresetRange(id, TODAY)).toEqual(getRangeForPeriod(tab, UTC));
    }
  });

  it("names a range that is a pick today, and only then", () => {
    expect(matchRangePreset("2026-11-20", "2026-12-19", TODAY)).toBe("last30");
    expect(matchRangePreset("2026-01-01", "2026-12-19", TODAY)).toBe("thisYear");
    expect(matchRangePreset("2026-12-01", "2026-12-31", TODAY)).toBe("thisMonth");
    expect(matchRangePreset("2026-11-21", "2026-12-19", TODAY)).toBeNull();
    // The same two days are yesterday's "last 30 days", not today's.
    expect(matchRangePreset("2026-11-20", "2026-12-19", "2026-12-20")).toBeNull();
    expect(matchRangePreset(null, "2026-12-19", TODAY)).toBeNull();
    expect(matchRangePreset("2026-12-01", "2026-12-02", null)).toBeNull();
  });
});

describe("overview-range: months", () => {
  it("moves a month key by whole months, across years either way", () => {
    expect(monthKeyShift(TODAY, -11)).toBe("2026-01");
    expect(monthKeyShift(TODAY, -12)).toBe("2025-12");
    expect(monthKeyShift(TODAY, 1)).toBe("2027-01");
    expect(monthKeyShift("2026-01-15", -1)).toBe("2025-12");
    expect(monthKeyShift("", 3)).toBeNull();
  });

  it("counts the months between two month keys, both ends in", () => {
    expect(monthSpan("2024-12", "2026-12")).toBe(25);
    expect(monthSpan("2026-12", "2026-12")).toBe(1);
    expect(monthSpan("2026-12", "2024-12")).toBe(25);
    expect(monthSpan("", "2026-12")).toBe(0);
  });

  it("starts a window on the first day of the month that opens it", () => {
    expect(windowStart(TODAY, 24)).toBe("2025-01-01");
    expect(windowStart(TODAY, 1)).toBe("2026-12-01");
    expect(windowStart(null, 12)).toBeNull();
  });

  it("writes a month with its year in the dashboard's language", () => {
    expect(formatMonthYear("2024-03", "en")).toBe("March 2024");
    expect(formatMonthYear("2024-03", "zh-CN")).toBe("2024年3月");
    expect(formatMonthYear("2024-03", "de")).toBe("März 2024");
    expect(formatMonthYear("2024-03", null)).toBe("March 2024");
    expect(formatMonthYear("2024-3", "en")).toBe("");
    expect(formatMonthYear(null, "en")).toBe("");
  });
});
