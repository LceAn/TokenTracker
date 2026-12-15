import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AchievementsSection } from "./AchievementsSection.jsx";
import { AchievementBadge } from "./AchievementBadge.jsx";
import { BADGE_CATALOG, highestBadge, sortBadges } from "./badge-catalog.js";
import { badgeProgress } from "./achievement-format.js";

// What the markers on the badges a device computes are labelled by.
const LABELS = vi.hoisted(() => ({
  "achievements.scope.local": "Local",
  "achievements.scope.account": "Account-wide",
  "achievements.page.local_note": "The badges this device computes stay on this device.",
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));

const earned = (id, tier) => ({
  id,
  tier,
  metric_value: 50,
  thresholds: [1, 10, 100, 1000],
  lower_is_better: false,
  next_threshold: tier >= 4 ? null : 100,
  achieved: { bronze: "2026-06-01T00:00:00Z", silver: null, gold: null, diamond: null },
  meta: {},
});

describe("AchievementsSection", () => {
  it("own view renders the full catalog for the scope (earned + locked)", () => {
    render(
      <AchievementsSection achievements={[earned("streak", 2)]} isOwn scope="cloud" />,
    );
    const cloudCount = BADGE_CATALOG.filter((b) => b.scope === "cloud").length;
    expect(screen.getAllByRole("button")).toHaveLength(cloudCount);
  });

  it("visitor view renders earned badges only", () => {
    render(
      <AchievementsSection
        achievements={[earned("streak", 2), earned("podium", 0)]}
        isOwn={false}
        scope="cloud"
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("visitor view with nothing earned renders nothing", () => {
    const { container } = render(
      <AchievementsSection achievements={[]} isOwn={false} scope="cloud" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("tolerates a missing achievements payload (older backends)", () => {
    const { container } = render(
      <AchievementsSection achievements={undefined} isOwn={false} scope="cloud" />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe("AchievementsSection and the badges a device computes", () => {
  const localIds = BADGE_CATALOG.filter((badge) => badge.scope === "local").map((badge) => badge.id);
  const marked = (container, label) => container.querySelectorAll(`span[aria-label="${label}"]`);
  const own = () => localIds.map((id) => earned(id, 1));

  it("marks the four a device computes as this device's own by default, and no badge of the cloud's", () => {
    const { container } = render(<AchievementsSection achievements={own()} isOwn columns="wide" />);
    expect(localIds).toEqual(["project_hopper", "project_devotion", "model_devotion", "night_owl"]);
    expect(marked(container, "Local")).toHaveLength(4);
    expect(marked(container, "Account-wide")).toHaveLength(0);
    for (const marker of marked(container, "Local"))
      expect(marker.getAttribute("title")).toBe("The badges this device computes stay on this device.");
    expect(screen.getAllByRole("button")).toHaveLength(BADGE_CATALOG.length);
  });

  it("labels them the account's when its answer is in use, with the same note to hover", () => {
    const { container } = render(<AchievementsSection achievements={own()} isOwn deviceBadgeScope="account" columns="wide" />);
    expect(marked(container, "Local")).toHaveLength(0);
    expect(marked(container, "Account-wide")).toHaveLength(4);
    for (const marker of marked(container, "Account-wide")) expect(marker.getAttribute("title")).toBe("Account-wide");
    // The badges themselves are shown as they are: earned first, locked after.
    expect(screen.getAllByRole("button")).toHaveLength(BADGE_CATALOG.length);
  });

  it("keeps the device's own label for anything but the account's answer", () => {
    for (const deviceBadgeScope of ["local", undefined, "device", "", null, true]) {
      const { container } = render(
        <AchievementsSection achievements={own()} isOwn deviceBadgeScope={deviceBadgeScope} columns="wide" />,
      );
      expect(marked(container, "Local")).toHaveLength(4);
      expect(marked(container, "Account-wide")).toHaveLength(0);
    }
  });

  it("labels nothing on a wall that shows no badge a device computes", () => {
    const { container } = render(<AchievementsSection achievements={own()} isOwn scope="cloud" deviceBadgeScope="account" />);
    expect(marked(container, "Local")).toHaveLength(0);
    expect(marked(container, "Account-wide")).toHaveLength(0);
    expect(screen.getAllByRole("button")).toHaveLength(BADGE_CATALOG.length - 4);
  });
});

describe("AchievementBadge", () => {
  it("renders artwork for a known badge", () => {
    const { container } = render(<AchievementBadge badgeId="token_titan" tier={3} />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toContain("/achievements/");
  });

  it("desaturates locked badges", () => {
    const { container } = render(<AchievementBadge badgeId="token_titan" tier={0} />);
    const img = container.querySelector("img");
    expect(img?.style.filter).toContain("grayscale");
  });

  it("gives page-scale artwork more room than the tier ring", () => {
    const { container } = render(<AchievementBadge badgeId="token_titan" tier={3} size="lg" />);
    const badge = container.firstElementChild;
    expect(badge?.style.width).toBe("108px");
    expect(badge?.style.padding).toBe("2px");
  });
});

describe("badge helpers", () => {
  it("sortBadges orders by tier desc then catalog order", () => {
    const sorted = sortBadges([
      { id: "veteran", tier: 2 },
      { id: "token_titan", tier: 2 },
      { id: "streak", tier: 4 },
    ]);
    expect(sorted.map((b) => b.id)).toEqual(["streak", "token_titan", "veteran"]);
  });

  it("highestBadge ignores unearned entries", () => {
    expect(highestBadge([{ id: "streak", tier: 0 }])).toBeNull();
    expect(highestBadge([{ id: "streak", tier: 1 }, { id: "podium", tier: 3 }])?.id).toBe("podium");
  });

  it("badgeProgress inverts for lower_is_better metrics and clamps", () => {
    expect(badgeProgress({ metric_value: 50, next_threshold: 100, lower_is_better: false, tier: 1 })).toBe(0.5);
    expect(
      badgeProgress({ metric_value: 60, next_threshold: 30, lower_is_better: true, tier: 1 }),
    ).toBe(0.5);
    expect(badgeProgress({ metric_value: 500, next_threshold: 100, lower_is_better: false, tier: 1 })).toBe(1);
  });
});
