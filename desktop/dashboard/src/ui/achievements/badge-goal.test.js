import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/copy", () => ({ copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) }));

import { BADGE_CATALOG } from "./badge-catalog.js";
import { distanceToNext, earnedCount, everyBadgeAtTop, nextGoal, nextTierOf, sayDistance } from "./badge-goal.js";

// This fork: the badge nearest its next tier. The figures here are a record's
// own — a value and the next threshold on its ladder — not the ladder: the
// ladder lives with whoever works the badge out.
const streakAt = (tier, value) => ({ id: "streak", tier, metric_value: value, next_threshold: tier >= 4 ? null : [3, 7, 30, 100][tier] });
const podiumAt = (tier, rank) => ({ id: "podium", tier, metric_value: rank, next_threshold: tier >= 4 ? null : [100, 30, 10, 3][tier], lower_is_better: true });

describe("the tier a badge is working towards", () => {
  it("is the one above, and nothing at the top", () => {
    expect(nextTierOf({ tier: 0 })).toBe(1);
    expect(nextTierOf({ tier: 3 })).toBe(4);
    expect(nextTierOf({ tier: 4 })).toBeNull();
    expect(nextTierOf(undefined)).toBe(1);
  });
});

describe("how much is left", () => {
  it("is the way up to the next threshold", () => {
    const step = distanceToNext(streakAt(1, 5));
    expect(step.tier).toBe(2);
    expect(step.left).toBe(2);
    expect(step.progress).toBeCloseTo(5 / 7, 5);
  });

  it("is the way down for a rank", () => {
    const step = distanceToNext(podiumAt(1, 37));
    expect(step.tier).toBe(2);
    expect(step.left).toBe(7);
    expect(step.progress).toBeCloseTo(30 / 37, 5);
  });

  it("cannot be said at the top tier, with no figure, or with no threshold", () => {
    expect(distanceToNext(streakAt(4, 400))).toBeNull();
    expect(distanceToNext(podiumAt(0, null))).toBeNull();
    expect(distanceToNext({ id: "streak", tier: 0, metric_value: 1, next_threshold: 0 })).toBeNull();
    expect(distanceToNext({ id: "no-such-badge", tier: 0, metric_value: 1, next_threshold: 5 })).toBeNull();
    expect(distanceToNext(null)).toBeNull();
  });

  it("leaves out a badge already past its threshold, whose tier has not caught up", () => {
    expect(distanceToNext({ id: "streak", tier: 1, metric_value: 9, next_threshold: 7 })).toBeNull();
  });
});

describe("the next goal", () => {
  it("is the badge with the most of the way behind it", () => {
    const goal = nextGoal([
      { id: "marathoner", tier: 0, metric_value: 1, next_threshold: 7 },
      streakAt(1, 5),
      podiumAt(0, null),
      streakAt(4, 400),
    ]);
    expect(goal.badge.id).toBe("streak");
    expect(goal.tier).toBe(2);
  });

  it("is nothing where nothing has been measured yet", () => {
    expect(nextGoal([streakAt(0, 0), { id: "marathoner", tier: 0, metric_value: null, next_threshold: 7 }])).toBeNull();
    expect(nextGoal([])).toBeNull();
    expect(nextGoal(undefined)).toBeNull();
  });

  it("takes a rank in only where someone is placed, and not yet past the place that earns the tier", () => {
    expect(nextGoal([podiumAt(0, 150), streakAt(0, 1)]).badge.id).toBe("podium");
    expect(nextGoal([podiumAt(0, 80), streakAt(0, 1)]).badge.id).toBe("streak");
  });
});

describe("saying what is left", () => {
  it("names what the badge counts after the figure", () => {
    expect(sayDistance(distanceToNext(streakAt(1, 5)))).toBe("2 achievements.unit.days");
    expect(sayDistance(distanceToNext(podiumAt(1, 37)))).toBe("7 achievements.unit.places");
    expect(sayDistance(distanceToNext({ id: "token_titan", tier: 0, metric_value: 90000000, next_threshold: 100000000 }))).toMatch(/ achievements\.unit\.tokens$/);
  });

  it("lets a multiplier say itself", () => {
    expect(sayDistance(distanceToNext({ id: "momentum", tier: 0, metric_value: 3.2, next_threshold: 6 }))).toBe("2.8×");
  });
});

describe("counting", () => {
  const every = (tier) => BADGE_CATALOG.map((entry) => ({ id: entry.id, tier }));

  it("counts what is earned, at any tier", () => {
    expect(earnedCount([streakAt(1, 5), podiumAt(0, 150), null])).toBe(1);
    expect(earnedCount([])).toBe(0);
  });

  it("knows when every badge is at its top tier, and only then", () => {
    expect(everyBadgeAtTop(every(4))).toBe(true);
    expect(everyBadgeAtTop([...every(4).slice(1), streakAt(3, 50)])).toBe(false);
    expect(everyBadgeAtTop(every(4).slice(1))).toBe(false);
    expect(everyBadgeAtTop([])).toBe(false);
    expect(everyBadgeAtTop(undefined)).toBe(false);
  });
});
