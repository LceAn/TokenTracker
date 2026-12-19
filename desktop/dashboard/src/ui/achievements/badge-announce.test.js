import { beforeEach, describe, expect, it, vi } from "vitest";

// The toasts, the paper and the way to a page are stood in for: what is said
// is read back off them.
const shown = vi.hoisted(() => ({ toasts: [], bursts: 0, went: [] }));
vi.mock("../components/Toast.jsx", () => ({ showToast: (options) => shown.toasts.push(options) }));
vi.mock("./badge-confetti.js", () => ({
  burstConfetti: () => {
    shown.bursts += 1;
    return true;
  },
}));
vi.mock("../../lib/navigation-request.js", () => ({
  requestNavigation: (to) => {
    shown.went.push(to);
    return true;
  },
}));
vi.mock("../../lib/copy", () => ({ copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) }));

import { announceBadges } from "./badge-announce.js";

const earned = (id, tier) => ({ id, tier, before: 0 });
const moved = (id, tier, before) => ({ id, tier, before });
const said = (key, params) => `${key}:${JSON.stringify(params)}`;

describe("saying what was earned", () => {
  beforeEach(() => {
    shown.toasts = [];
    shown.bursts = 0;
    shown.went = [];
  });

  it("is one toast naming the badge and its tier, with the way to the achievements page in it", () => {
    expect(announceBadges([earned("streak", 2)], { confetti: false })).toBe(true);
    expect(shown.toasts).toHaveLength(1);
    expect(shown.toasts[0].title).toBe(said("achievements.notice.earned", { badge: "achievements.badge.streak.name", tier: "achievements.tier.silver" }));
    expect(shown.toasts[0].data.action.label).toBe("achievements.notice.view");
    shown.toasts[0].data.action.onClick();
    expect(shown.went).toEqual(["/achievements"]);
  });

  it("is said as a move up for a badge that was already held", () => {
    announceBadges([moved("podium", 3, 1)], { confetti: false });
    expect(shown.toasts[0].title).toBe(said("achievements.notice.up", { badge: "achievements.badge.podium.name", tier: "achievements.tier.gold" }));
  });

  it("is a toast each for two, and one for more, naming the first and how many more", () => {
    announceBadges([earned("streak", 1), earned("veteran", 1)], { confetti: false });
    expect(shown.toasts).toHaveLength(2);
    announceBadges([earned("streak", 1), moved("podium", 4, 1), earned("veteran", 1)], { confetti: false });
    expect(shown.toasts).toHaveLength(3);
    const last = shown.toasts[2].title;
    expect(last.startsWith("achievements.notice.more:")).toBe(true);
    expect(last).toContain('"count":2');
    expect(last).toContain("achievements.notice.up");
    expect(last).toContain("achievements.badge.podium.name");
  });

  it("lets the paper fall once, where it may", () => {
    announceBadges([earned("streak", 1), earned("veteran", 1)]);
    expect(shown.bursts).toBe(1);
    announceBadges([earned("streak", 2)], { confetti: false });
    expect(shown.bursts).toBe(1);
  });

  it("is nothing when there is nothing, or nothing earned", () => {
    expect(announceBadges([], { confetti: false })).toBe(false);
    expect(announceBadges([earned("streak", 0), null], { confetti: false })).toBe(false);
    expect(announceBadges(undefined, { confetti: false })).toBe(false);
    expect(shown.toasts).toEqual([]);
    expect(shown.bursts).toBe(0);
  });
});
