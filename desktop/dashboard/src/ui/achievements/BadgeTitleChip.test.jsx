import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BadgeTitleChip, isHeld, leadWithShowcase, wornTitle } from "./BadgeTitleChip.jsx";

// The words come back as their keys, with what they take beside them.
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

const held = (id, tier = 1) => ({ id, tier });

describe("the title a user wears", () => {
  it("is the badge and its tier when it is one this dashboard knows, and nothing otherwise", () => {
    expect(wornTitle({ id: "streak", tier: 2 })).toEqual(held("streak", 2));
    expect(wornTitle({ id: "streak", tier: "3" })).toEqual(held("streak", 3));
    for (const none of [null, undefined, {}, { id: "streak", tier: 0 }, { id: "streak" }, { id: "no_such_badge", tier: 2 }, { id: 7, tier: 2 }, "streak"]) {
      expect(wornTitle(none)).toBeNull();
    }
    expect(isHeld(held("streak"))).toBe(true);
    expect(isHeld({ id: "streak", tier: 0 })).toBe(false);
    expect(isHeld(null)).toBe(false);
  });

  it("is a chip with the badge's coin and name, saying in a tooltip what it is", () => {
    const { container } = render(<BadgeTitleChip title={{ id: "streak", tier: 2 }} />);
    const chip = container.querySelector('[data-badge-title="streak"]');
    expect(chip).not.toBeNull();
    expect(chip).toHaveTextContent("achievements.badge.streak.name");
    expect(chip.getAttribute("title")).toBe('achievements.title.tooltip:{"name":"achievements.badge.streak.name","tier":"achievements.tier.silver"}');
    expect(chip.querySelector("img")).toHaveAttribute("src", "/achievements/streak.png");
  });

  it("is a size up beside a page's heading", () => {
    const { container } = render(<BadgeTitleChip title={{ id: "streak", tier: 1 }} size="md" className="ml-1" />);
    const chip = container.querySelector("[data-badge-title]");
    expect(chip.className).toContain("text-xs");
    expect(chip.className).toContain("ml-1");
  });

  it("is not drawn for a user who wears none, or for what is not a badge", () => {
    const { container } = render(
      <>
        <BadgeTitleChip title={null} />
        <BadgeTitleChip title={{ id: "no_such_badge", tier: 2 }} />
        <BadgeTitleChip title={{ id: "streak", tier: 0 }} />
      </>,
    );
    expect(container.querySelector("[data-badge-title]")).toBeNull();
    expect(screen.queryByText("achievements.title.tooltip")).toBeNull();
  });
});

describe("the order a profile shows badges in", () => {
  // As a wall sorts them: by tier, then the catalog's order.
  const sorted = [held("token_titan", 3), held("streak", 2), held("multitool", 1), held("big_day", 1), { id: "podium", tier: 0 }];

  it("has the ones in the showcase first, in the order chosen, and the rest after them as they were", () => {
    expect(leadWithShowcase(sorted, ["big_day", "token_titan"]).map((badge) => badge.id))
      .toEqual(["big_day", "token_titan", "streak", "multitool", "podium"]);
    expect(leadWithShowcase(sorted, ["streak"]).map((badge) => badge.id))
      .toEqual(["streak", "token_titan", "multitool", "big_day", "podium"]);
  });

  it("leaves out one the user does not hold, or that is no badge on the list, and each is there once", () => {
    expect(leadWithShowcase(sorted, ["podium", "no_such_badge", "streak", "streak"]).map((badge) => badge.id))
      .toEqual(["streak", "token_titan", "multitool", "big_day", "podium"]);
  });

  it("changes nothing with no showcase, or with one that names none of the list", () => {
    expect(leadWithShowcase(sorted, null)).toEqual(sorted);
    expect(leadWithShowcase(sorted, [])).toEqual(sorted);
    expect(leadWithShowcase(sorted, ["no_such_badge", "podium"])).toEqual(sorted);
    expect(leadWithShowcase(null, ["streak"])).toEqual([]);
  });
});
