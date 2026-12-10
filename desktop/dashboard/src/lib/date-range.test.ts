import { describe, expect, it } from "vitest";
import { isTimeRangeValid, normalizeTimeOfDay, timeWindowCacheKey } from "./date-range";

describe("time of day on a custom range", () => {
  it("keeps a clock time as a time input reports it and takes nothing else", () => {
    expect(normalizeTimeOfDay("09:05")).toBe("09:05");
    expect(normalizeTimeOfDay(" 9:05 ")).toBe("09:05");
    expect(normalizeTimeOfDay("23:59")).toBe("23:59");
    for (const value of ["", null, undefined, "9am", "24:00", "12:60", "09:00:30", "0900"]) {
      expect(normalizeTimeOfDay(value)).toBe("");
    }
  });

  it("orders the range as clock time, an absent start being midnight and an absent end the end of the day", () => {
    const day = { from: "2026-07-17", to: "2026-07-17" };
    expect(isTimeRangeValid(day)).toBe(true);
    expect(isTimeRangeValid({ ...day, fromTime: "09:00", toTime: "10:00" })).toBe(true);
    expect(isTimeRangeValid({ ...day, fromTime: "23:00" })).toBe(true);
    expect(isTimeRangeValid({ ...day, toTime: "00:30" })).toBe(true);
    // The bucket that starts at the end time is outside, so equal ends are empty.
    expect(isTimeRangeValid({ ...day, fromTime: "10:00", toTime: "10:00" })).toBe(false);
    expect(isTimeRangeValid({ ...day, fromTime: "10:00", toTime: "09:00" })).toBe(false);
    expect(isTimeRangeValid({ ...day, toTime: "00:00" })).toBe(false);
    expect(isTimeRangeValid({ from: "2026-07-18", to: "2026-07-17" })).toBe(false);
    expect(isTimeRangeValid({ from: "2026-07-17", to: "2026-07-18", fromTime: "22:00", toTime: "02:00" })).toBe(true);
    expect(isTimeRangeValid({ from: "", to: "2026-07-17" })).toBe(false);
    expect(isTimeRangeValid({ from: "2026-02-30", to: "2026-07-17" })).toBe(false);
  });

  it("leaves cache keys as they were without a window and adds one segment with one", () => {
    expect(timeWindowCacheKey("", "")).toBe("");
    expect(timeWindowCacheKey(undefined, null)).toBe("");
    expect(timeWindowCacheKey("9am", "")).toBe("");
    expect(timeWindowCacheKey("09:00", "17:30")).toBe(".t0900-1730");
    expect(timeWindowCacheKey("", "17:30")).toBe(".t0000-1730");
    expect(timeWindowCacheKey("09:00", "")).toBe(".t0900-2400");
  });
});
