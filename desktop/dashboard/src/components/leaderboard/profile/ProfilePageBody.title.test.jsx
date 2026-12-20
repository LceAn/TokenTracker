import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfilePageBody } from "./ProfilePageBody.jsx";

const viewer = vi.hoisted(() => ({ id: "another-user" }));
// What the page hands the wall of badges, as each test reads it.
const wall = vi.hoisted(() => ({ props: [] }));
vi.mock("../../../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({ signedIn: Boolean(viewer.id), user: viewer.id ? { id: viewer.id } : null }),
}));
vi.mock("../../../hooks/use-instance-function.js", () => ({ useInstanceFunction: () => false }));
vi.mock("../../../ui/dashboard/components/LikeButton.jsx", () => ({
  LikeButton: () => <button type="button">{"like"}</button>,
}));
vi.mock("../../../ui/dashboard/components/ActivityHeatmap.jsx", () => ({
  ActivityHeatmap: () => <div data-testid="heatmap" />,
}));
vi.mock("../../../ui/achievements/AchievementsSection.jsx", () => ({
  AchievementsSection: (props) => {
    wall.props.push(props);
    return <ul data-testid="achievements">{(props.achievements || []).map((badge) => <li key={badge.id}>{badge.id}</li>)}</ul>;
  },
}));

// A profile as an instance sends it, with the badges it holds and what it wears of them.
const profile = (over = {}) => ({
  user: { user_id: "profile-user", display_name: "Dana Doe", github_url: null, rank: 3, pro_active: false, badge_title: null, ...over.user },
  period: { kind: "total", from: "2025-12-20", to: "2026-12-20" },
  totals: { source: "leaderboard_snapshot", total_tokens: 12_500_000, estimated_cost_usd: 234.5, active_days: 312, avg_per_day_usd: 0.64 },
  streak: { current_days: 5, longest_days: 40 },
  best_day: { date: "2026-10-01", total_tokens: 900_000, estimated_cost_usd: 9 },
  models: { count: 0, breakdown: [] },
  by_provider: [],
  heatmap: [],
  daily_trend: [],
  badges: [{ id: "token_titan", tier: 3 }, { id: "streak", tier: 2 }, { id: "multitool", tier: 1 }],
  badges_include_unearned: false,
  showcase: [],
  ...over,
});
const page = (data) => (
  <MemoryRouter>
    <ProfilePageBody data={data} currency="USD" rate={1} />
  </MemoryRouter>
);

afterEach(() => {
  viewer.id = "another-user";
  wall.props = [];
});

// This fork: the title a user wears, and the badges shown first.
describe("what a profile shows of the title and the showcase", () => {
  it("stands the title beside the name", () => {
    const { container } = render(page(profile({ user: { badge_title: { id: "streak", tier: 2 } } })));
    const chip = container.querySelector('[data-badge-title="streak"]');
    expect(chip).not.toBeNull();
    expect(chip).toHaveTextContent("On Fire");
    expect(chip.getAttribute("title")).toContain("Silver");
  });

  it("stands nothing there for a user who wears none, or for what is not a badge", () => {
    const { container, unmount } = render(page(profile()));
    expect(container.querySelector("[data-badge-title]")).toBeNull();
    unmount();
    const odd = render(page(profile({ user: { badge_title: { id: "no_such_badge", tier: 2 } } })));
    expect(odd.container.querySelector("[data-badge-title]")).toBeNull();
  });

  it("hands the wall the showcase to lead with, in the order the profile names", () => {
    render(page(profile({ showcase: ["multitool", "token_titan"] })));
    expect(wall.props).toHaveLength(1);
    expect(wall.props[0]).toMatchObject({ showcase: ["multitool", "token_titan"], leadWithShowcase: true, scope: "cloud" });
    expect(wall.props[0].achievements.map((badge) => badge.id)).toEqual(["token_titan", "streak", "multitool"]);
  });

  it("hands the wall an empty list where the profile has none", () => {
    render(page(profile({ showcase: [] })));
    expect(wall.props[0].showcase).toEqual([]);
  });
});
