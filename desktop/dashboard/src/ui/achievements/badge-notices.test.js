import { beforeEach, describe, expect, it } from "vitest";
import { SEEN_KEY, forgetFirstLooks, newsIn, noteBadges, readSeen } from "./badge-notices.js";

// This fork: what is news among the badges. The record of what was seen is
// this browser's own, under one key; the tests read it back the same way. What
// was first looked at in a run is forgotten before each test, as a new run of
// the app forgets it.
const stored = () => JSON.parse(window.localStorage.getItem(SEEN_KEY));
const badge = (id, tier) => ({ id, tier, metric_value: tier });

describe("what was seen", () => {
  beforeEach(() => {
    window.localStorage.clear();
    forgetFirstLooks();
  });

  it("is taken as it is the first time a place is looked at, and nothing is news", () => {
    expect(noteBadges("device", [badge("streak", 2), badge("podium", 0)])).toEqual([]);
    expect(stored()).toEqual({ device: { streak: 2 } });
  });

  it("makes nothing news for the rest of the run it was first looked at in", () => {
    noteBadges("device", [badge("streak", 1)]);
    // The account's badges are laid over the device's own a moment later.
    expect(noteBadges("device", [badge("streak", 3), badge("veteran", 2)])).toEqual([]);
    expect(stored()).toEqual({ device: { streak: 3, veteran: 2 } });
    // The next run: what is earned since is news.
    forgetFirstLooks();
    expect(noteBadges("device", [badge("streak", 4)])).toEqual([expect.objectContaining({ id: "streak", tier: 4, before: 3 })]);
  });

  it("is kept apart for each place badges come from", () => {
    noteBadges("device", [badge("streak", 2)]);
    expect(noteBadges("account:user-1", [badge("streak", 1)])).toEqual([]);
    expect(stored()).toEqual({ device: { streak: 2 }, "account:user-1": { streak: 1 } });
  });

  it("is nothing, when there is nothing to keep it in", () => {
    window.localStorage.setItem(SEEN_KEY, "not a record");
    expect(readSeen()).toEqual({});
    expect(noteBadges("device", [badge("streak", 1)])).toEqual([]);
    expect(stored()).toEqual({ device: { streak: 1 } });
  });
});

describe("news", () => {
  beforeEach(() => {
    window.localStorage.clear();
    forgetFirstLooks();
    // What a run before this one saw.
    noteBadges("device", [badge("streak", 1), badge("podium", 2)]);
    forgetFirstLooks();
  });

  it("is a badge earned, and a badge moved up a tier", () => {
    expect(noteBadges("device", [badge("streak", 1), badge("podium", 2), badge("veteran", 1)])).toEqual([
      { id: "veteran", badge: badge("veteran", 1), tier: 1, before: 0 },
    ]);
    expect(stored()).toEqual({ device: { streak: 1, podium: 2, veteran: 1 } });
  });

  it("is said once: what was news is seen the next time", () => {
    expect(noteBadges("device", [badge("streak", 2), badge("podium", 2), badge("veteran", 1)])).toEqual([
      expect.objectContaining({ id: "streak", tier: 2, before: 1 }),
      expect.objectContaining({ id: "veteran", tier: 1, before: 0 }),
    ]);
    expect(noteBadges("device", [badge("streak", 2), badge("podium", 2), badge("veteran", 1)])).toEqual([]);
  });

  it("is the greatest leap first", () => {
    const news = noteBadges("device", [badge("streak", 2), badge("podium", 4)]);
    expect(news.map((item) => item.id)).toEqual(["podium", "streak"]);
    expect(news[0].before).toBe(2);
  });

  it("is not a tier standing lower for a moment", () => {
    expect(noteBadges("device", [badge("streak", 0), badge("podium", 1)])).toEqual([]);
    expect(stored()).toEqual({ device: { streak: 1, podium: 2 } });
  });

  it("is not what another place holds, nor was first looked at in this run", () => {
    expect(noteBadges("account:user-1", [badge("streak", 4)])).toEqual([]);
    expect(noteBadges("device", [badge("streak", 1), badge("podium", 2)])).toEqual([]);
  });

  it("is read off a list, without looking at anything", () => {
    expect(newsIn({ streak: 1 }, [badge("streak", 2), badge("podium", 0)])).toEqual([
      { id: "streak", badge: badge("streak", 2), tier: 2, before: 1 },
    ]);
    expect(newsIn(undefined, [badge("streak", 1)])).toEqual([{ id: "streak", badge: badge("streak", 1), tier: 1, before: 0 }]);
  });
});

describe("nothing to look at", () => {
  beforeEach(() => {
    window.localStorage.clear();
    forgetFirstLooks();
  });

  it("is nothing, and remembers nothing", () => {
    expect(noteBadges(null, [badge("streak", 1)])).toEqual([]);
    expect(noteBadges("device", null)).toEqual([]);
    expect(noteBadges("device", "streak")).toEqual([]);
    expect(stored()).toBeNull();
  });
});
