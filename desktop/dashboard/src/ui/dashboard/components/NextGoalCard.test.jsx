import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const wall = vi.hoisted(() => ({ goal: null, atTop: false, earned: 0, total: 16, settled: true }));
vi.mock("../../../hooks/use-badge-goal.js", () => ({
  useBadgeGoal: () => ({ badges: [], goal: wall.goal, atTop: wall.atTop, earned: wall.earned, total: wall.total, settled: wall.settled }),
}));
vi.mock("../../../lib/copy", () => ({ copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) }));
vi.mock("../../../lib/format-tokens", () => ({ formatTokensCompact: (value) => `${value} tokens` }));

import { NextGoalCard } from "./NextGoalCard.jsx";

const goalFor = (id, tier, left) => ({ badge: { id, tier: tier - 1, metric_value: 1 }, entry: { id, format: "days" }, tier, progress: 0.5, left });
const NAME = "achievements.badge.streak.name";

function mount() {
  return render(
    <MemoryRouter>
      <NextGoalCard />
    </MemoryRouter>,
  );
}

describe("NextGoalCard (this fork)", () => {
  beforeEach(() => {
    wall.goal = null;
    wall.atTop = false;
    wall.earned = 0;
    wall.settled = true;
  });

  it("is not there while the badges are being brought", () => {
    wall.settled = false;
    const view = mount();
    expect(view.container).toBeEmptyDOMElement();
  });

  it("stays away where there is nothing yet to aim at", () => {
    const view = mount();
    expect(view.container).toBeEmptyDOMElement();
  });

  it("says which badge is nearest its next tier, and how much is left, as the way to the achievements page", () => {
    wall.goal = goalFor("streak", 2, 2);
    wall.earned = 3;
    mount();
    const way = screen.getByRole("link", { name: new RegExp(NAME) });
    expect(way.getAttribute("href")).toBe("/achievements");
    expect(way.textContent).toContain("achievements.tier.silver");
    expect(screen.getByText('achievements.goal.remaining:{"amount":"2 achievements.unit.days"}')).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "achievements.goal.title" })).toBeInTheDocument();
    expect(screen.getByText('achievements.goal.count:{"earned":3,"total":16}')).toBeInTheDocument();
    const bar = [...way.querySelectorAll("span[style]")].find((node) => node.style.width.endsWith("%"));
    expect(bar.style.width).toBe("50%");
  });

  it("says every badge is at its top tier, where that is so", () => {
    wall.atTop = true;
    wall.earned = 16;
    mount();
    expect(screen.getByText("achievements.goal.done")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
