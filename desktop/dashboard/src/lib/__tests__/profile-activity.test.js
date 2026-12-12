import { describe, expect, it } from "vitest";
import {
  ACTIVITY_RANGES,
  axisLabelIndexes,
  bucketActivity,
  bucketKeyFor,
  bucketLabel,
  chooseRange,
  offeredRanges,
  openingRange,
  weekStartOf,
} from "../profile-activity.js";

// One point a day, as the server sends a period: in order, the last one the period's last day.
const series = (from, days, tokensOf) => {
  const [y, m, d] = from.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    return { date, total_tokens: tokensOf ? tokensOf(index, date) : 10 };
  });
};

describe("a profile's days, put into buckets", () => {
  it("groups a year by month and sums each month's tokens", () => {
    const { buckets, max, total } = bucketActivity(series("2026-01-01", 365, (index) => (index % 5 === 0 ? 0 : 10)), "month");
    expect(buckets.map((bucket) => bucket.key)).toEqual([
      "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
      "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
    ]);
    expect(buckets[1]).toMatchObject({ start: "2026-02-01", end: "2026-02-28", days: 28, tokens: 230, activeDays: 23 });
    expect(max).toBe(250);
    expect(total).toBe(2920);
  });

  it("marks the bucket the last day is in as the one still going on", () => {
    const { buckets } = bucketActivity(series("2026-11-20", 50), "month");
    expect(buckets.map((bucket) => bucket.latest)).toEqual([false, false, true]);
  });

  it("starts a week on Monday, the day before the week's Monday being in the week before", () => {
    // 2026-01-01 is a Thursday.
    expect(weekStartOf("2026-01-01")).toBe("2025-12-29");
    expect(weekStartOf("2026-01-04")).toBe("2025-12-29");
    expect(weekStartOf("2026-01-05")).toBe("2026-01-05");
    expect(weekStartOf("2026-01-06")).toBe("2026-01-05");
    const { buckets } = bucketActivity(series("2026-01-01", 14), "week");
    expect(buckets.map((bucket) => bucket.key)).toEqual(["2025-12-29", "2026-01-05", "2026-01-12"]);
    expect(buckets[0].days).toBe(4);
  });

  it("keeps each day on its own under the day range", () => {
    const { buckets } = bucketActivity(series("2026-12-01", 10), "day");
    expect(buckets).toHaveLength(10);
    expect(buckets[3]).toMatchObject({ key: "2026-12-04", start: "2026-12-04", end: "2026-12-04", days: 1 });
  });

  it("leaves out a day that is not a date, and counts nothing negative", () => {
    const { buckets, total } = bucketActivity([
      { date: "2026-03-01", total_tokens: 30 },
      { date: "not a day", total_tokens: 1000 },
      { date: "2026-03-02", total_tokens: -5 },
      { date: "2026-03-03" },
    ], "day");
    expect(buckets.map((bucket) => bucket.key)).toEqual(["2026-03-01", "2026-03-02", "2026-03-03"]);
    expect(total).toBe(30);
    expect(buckets[1].activeDays).toBe(0);
  });

  it("answers an empty list with no buckets and nothing to scale by", () => {
    expect(bucketActivity(null, "month")).toEqual({ buckets: [], max: 0, total: 0 });
    expect(bucketActivity([], "day")).toEqual({ buckets: [], max: 0, total: 0 });
    expect(bucketKeyFor("month", undefined)).toBeNull();
  });

  it("puts a list that is not in order in order, and reads the latest from its last entry", () => {
    const { buckets } = bucketActivity([
      { date: "2026-05-04", total_tokens: 1 },
      { date: "2026-03-02", total_tokens: 2 },
      { date: "2026-04-06", total_tokens: 3 },
    ], "week");
    expect(buckets.map((bucket) => bucket.key)).toEqual(["2026-03-02", "2026-04-06", "2026-05-04"]);
    expect(buckets.map((bucket) => bucket.latest)).toEqual([false, true, false]);
  });
});

describe("which range a period opens on", () => {
  it("is days for a few weeks, weeks for a few months and months for a year", () => {
    expect(openingRange(0)).toBe("day");
    expect(openingRange(30)).toBe("day");
    expect(openingRange(59)).toBe("day");
    expect(openingRange(60)).toBe("week");
    expect(openingRange(199)).toBe("week");
    expect(openingRange(200)).toBe("month");
    expect(openingRange(365)).toBe("month");
  });

});

describe("which ranges a period offers, and which one is shown", () => {
  it("offers a range while it has four bars to show", () => {
    expect(offeredRanges(series("2026-01-01", 365))).toEqual(["month", "week", "day"]);
    expect(offeredRanges(series("2026-01-01", 130))).toEqual(["month", "week", "day"]);
    expect(offeredRanges(series("2026-01-01", 90))).toEqual(["week", "day"]);
    expect(offeredRanges(series("2026-01-01", 30))).toEqual(["week", "day"]);
    expect(offeredRanges(series("2026-01-01", 10))).toEqual(["day"]);
    expect(offeredRanges(series("2026-01-01", 3))).toEqual([]);
    expect(offeredRanges(null)).toEqual([]);
  });

  it("shows the range asked for while it is offered, and else the one the period opens on", () => {
    expect(chooseRange(["month", "week", "day"], "week", 365)).toBe("week");
    expect(chooseRange(["month", "week", "day"], null, 365)).toBe("month");
    expect(chooseRange(["month", "week", "day"], "month", 130)).toBe("month");
    expect(chooseRange(["week", "day"], "month", 30)).toBe("day");
    expect(chooseRange(["day"], "month", 10)).toBe("day");
    expect(chooseRange([], "day", 3)).toBeNull();
  });
});

describe("a bucket's name", () => {
  it("names a month by the language the page is in", () => {
    const march = { start: "2026-03-01", end: "2026-03-31", key: "2026-03" };
    expect(bucketLabel("month", march, "zh-CN")).toBe("2026年3月");
    expect(bucketLabel("month", march, "en")).toBe("Mar 2026");
  });

  it("names a week by the day it starts on, and a day by itself", () => {
    const week = { start: "2026-03-02", end: "2026-03-08", key: "2026-03-02" };
    expect(bucketLabel("week", week, "en")).toBe("3/2");
    expect(bucketLabel("day", { start: "2026-03-02", end: "2026-03-02", key: "2026-03-02" }, "zh-CN")).toBe("3/2");
  });

  it("names a month by the month alone on the axis, where it has one bar's width", () => {
    const january = { start: "2026-01-01", end: "2026-01-31", key: "2026-01" };
    expect(bucketLabel("month", january, "zh-CN", { axis: true })).toBe("1月");
    expect(bucketLabel("month", january, "en", { axis: true })).toBe("Jan");
    expect(bucketLabel("week", { start: "2026-03-02", end: "2026-03-08", key: "2026-03-02" }, "en", { axis: true })).toBe("3/2");
  });

  it("has the bucket's key to fall back on", () => {
    expect(bucketLabel("month", { start: "", end: "", key: "2026-03" }, "en")).toBe("2026-03");
    expect(bucketLabel("day", { start: "not a day", end: "", key: "x" }, "en")).toBe("x");
  });
});

describe("which bars are named on the axis", () => {
  it("names every bar while they are few", () => {
    expect(axisLabelIndexes(0)).toEqual([]);
    expect(axisLabelIndexes(1)).toEqual([0]);
    expect(axisLabelIndexes(6)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("names the first and the last, and a few evenly between", () => {
    expect(axisLabelIndexes(12)).toEqual([0, 3, 6, 9, 11]);
    expect(axisLabelIndexes(30)).toEqual([0, 6, 12, 18, 24, 29]);
  });
});
