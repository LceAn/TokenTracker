import { describe, expect, it, vi } from "vitest";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseThemeText } from "../../lib/theme/schema";
import { askedLabel, askedNames, themeUnlocked, unlockMissing, unlockOf, unlockText } from "./unlock";

// The words come back as their keys. A line that takes a parameter comes back
// as its key and the parameter.
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

const built = (id) => parseThemeText(JSON.stringify(BUILT_IN_THEMES.find((theme) => theme.id === id))).theme;
const withUnlock = (id, unlock) => parseThemeText(JSON.stringify({ ...built("amber"), id, unlock })).theme;
const HELD = [{ id: "streak", tier: 2 }, { id: "veteran", tier: 1 }, { id: "token_titan", tier: 1 }];

describe("what a theme asks before it may be worn (this fork)", () => {
  it("is a badge and a tier for three of the themes that come with the app, and nothing for the other two", () => {
    expect(unlockOf(built("amber"))).toEqual({ badge: "streak", tier: 2 });
    expect(unlockOf(built("violet"))).toEqual({ badge: "token_titan", tier: 2 });
    expect(unlockOf(built("sakura"))).toEqual({ badge: "veteran", tier: 1 });
    expect(unlockOf(built("sea-salt"))).toBeNull();
    expect(unlockOf(built("graphite"))).toBeNull();
  });

  it("is read for the app's own themes only: one brought in is worn as it is, whatever it says", () => {
    const ask = { badge: "streak", tier: 4 };
    expect(unlockOf(withUnlock("my-amber", ask))).toBeNull();
    expect(unlockOf(withUnlock("my-accent", ask))).toBeNull();
    expect(unlockOf(null)).toBeNull();
    expect(unlockOf({ id: "amber" })).toBeNull();
  });

  it("is read only for a badge an instance works out, and in the four tiers", () => {
    // The badges a device computes are not the ones the page reads of an account.
    expect(unlockOf(withUnlock("amber", { badge: "night_owl", tier: 2 }))).toBeNull();
    expect(unlockOf(withUnlock("amber", { badge: "no-such-badge", tier: 2 }))).toBeNull();
    expect(unlockOf(withUnlock("amber", { badge: "streak", tier: 9 }))).toEqual({ badge: "streak", tier: 4 });
    expect(unlockOf(withUnlock("amber", { badge: "streak", tier: 0 }))).toEqual({ badge: "streak", tier: 1 });
    expect(unlockOf(withUnlock("amber", { badge: "streak" }))).toEqual({ badge: "streak", tier: 1 });
  });

  it("opens the theme once the badge is held at that tier or above, and not before", () => {
    expect(themeUnlocked(built("amber"), HELD)).toBe(true);
    expect(themeUnlocked(built("violet"), HELD)).toBe(false);
    expect(themeUnlocked(built("violet"), [...HELD, { id: "token_titan", tier: 4 }])).toBe(true);
    expect(themeUnlocked(built("sakura"), [{ id: "veteran", tier: 0 }])).toBe(false);
    expect(themeUnlocked(built("amber"), [])).toBe(false);
    expect(themeUnlocked(built("amber"), undefined)).toBe(false);
  });

  it("asks nothing of a theme that asks nothing, whoever holds what", () => {
    for (const badges of [undefined, [], HELD]) {
      expect(themeUnlocked(built("sea-salt"), badges)).toBe(true);
      expect(themeUnlocked(withUnlock("my-amber", { badge: "streak", tier: 4 }), badges)).toBe(true);
      expect(unlockMissing(withUnlock("my-amber", { badge: "streak", tier: 4 }), badges)).toBeNull();
    }
  });

  it("says of a shut theme what is still wanted, and nothing of an open one", () => {
    expect(unlockMissing(built("violet"), HELD)).toEqual({ badge: "token_titan", tier: 2 });
    expect(unlockMissing(built("amber"), HELD)).toBeNull();
    expect(unlockMissing(built("graphite"), [])).toBeNull();
  });

  it("names the badge and the tier, for the card and for a refused paste", () => {
    expect(askedNames({ badge: "streak", tier: 2 })).toEqual({ badge: "achievements.badge.streak.name", tier: "achievements.tier.silver" });
    expect(askedNames({ badge: "veteran", tier: 1 })).toEqual({ badge: "achievements.badge.veteran.name", tier: "achievements.tier.bronze" });
    expect(askedLabel({ badge: "streak", tier: 2 })).toBe("achievements.badge.streak.name · achievements.tier.silver");
    expect(unlockText({ badge: "streak", tier: 2 })).toBe('settings.theme.unlock.with:{"badge":"achievements.badge.streak.name","tier":"achievements.tier.silver"}');
    expect(unlockText({ badge: "streak", tier: 2 }, { signedIn: false })).toBe('settings.theme.unlock.sign_in:{"badge":"achievements.badge.streak.name","tier":"achievements.tier.silver"}');
  });
});
