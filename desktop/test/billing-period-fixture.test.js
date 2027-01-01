"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { addUtcMonths } = require("./helpers/add-utc-months");

test("synthetic subscriptions clamp to the target UTC month and preserve event timestamps", () => {
  for (const [start, months, expected] of [
    ["2026-12-31", 1, "2027-01-31"],
    ["2027-01-31", 1, "2027-02-28"],
    ["2028-01-30", 1, "2028-02-29"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2027-08-31", 1, "2027-09-30"],
    ["2027-11-28", 3, "2028-02-28"],
  ]) {
    const suffix = "T23:59:59.123Z";
    const event = new Date(start + suffix);
    const end = addUtcMonths(event, months);
    assert.equal(end.toISOString(), expected + suffix);
    assert.equal(event.toISOString(), start + suffix);
  }
});

test("successive test periods meet without a gap over a short February", () => {
  const first = addUtcMonths("2026-12-31T15:14:30.000Z", 1);
  assert.equal(addUtcMonths(first.toISOString(), 1).toISOString(), "2027-02-28T15:14:30.000Z");
});
