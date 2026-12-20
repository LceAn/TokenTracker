import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AchievementsSection } from "./AchievementsSection.jsx";

const LABELS = vi.hoisted(() => ({
  "achievements.scope.local": "Local",
  "achievements.scope.account": "Account-wide",
  "achievements.page.local_note": "The badges this device computes stay on this device.",
  "achievements.title.name": "Title",
  "achievements.showcase.name": "Showcase",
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
// The wall of the cloud's badges, drawn for what a test passes in.
const wall = (props) => <AchievementsSection scope="cloud" {...props} />;

// The badges on the wall, in the order they are drawn, by their names.
const drawn = () => screen.getAllByRole("button").map((cell) => {
  const match = cell.getAttribute("aria-label").match(/"name":"achievements\.badge\.([a-z_]+)\.name"/);
  return match ? match[1] : null;
});
const cellOf = (id) => screen.getByRole("button", { name: new RegExp(`achievements\\.badge\\.${id}\\.name`) });

describe("what the user wears, on the wall", () => {
  it("marks the badge worn as a title and the ones in the showcase, each on its own coin", () => {
    render(wall({
      achievements: [earned("streak", 2), earned("multitool", 1), earned("big_day", 1)],
      isOwn: true, titleId: "streak", showcase: ["multitool", "big_day"],
    }));
    expect(within(cellOf("streak")).getByLabelText("Title")).toBeInTheDocument();
    expect(within(cellOf("streak")).queryByLabelText("Showcase")).toBeNull();
    expect(within(cellOf("multitool")).getByLabelText("Showcase")).toBeInTheDocument();
    expect(within(cellOf("multitool")).queryByLabelText("Title")).toBeNull();
    expect(within(cellOf("big_day")).getByLabelText("Showcase")).toBeInTheDocument();
    // Every other badge carries neither.
    expect(screen.getAllByLabelText("Title")).toHaveLength(1);
    expect(screen.getAllByLabelText("Showcase")).toHaveLength(2);
  });

  it("marks nothing where nothing is worn", () => {
    render(wall({ achievements: [earned("streak", 2)], isOwn: true }));
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByLabelText("Showcase")).toBeNull();
  });

  it("marks no badge its user does not hold, however it is named", () => {
    // marathoner is in the showcase as the instance kept it, but nobody earned it here.
    render(wall({
      achievements: [earned("streak", 2), earned("marathoner", 0)],
      isOwn: true, titleId: "marathoner", showcase: ["marathoner", "no_such_badge"],
    }));
    expect(screen.queryByLabelText("Title")).toBeNull();
    expect(screen.queryByLabelText("Showcase")).toBeNull();
  });

  it("keeps the wall's own order on the achievements page, and leads with the showcase on a profile", () => {
    const badges = [earned("token_titan", 3), earned("streak", 2), earned("multitool", 1), earned("big_day", 1)];
    const { unmount } = render(wall({ achievements: badges, isOwn: true, showcase: ["multitool", "token_titan"] }));
    // By tier, and of one tier by the catalog's order: big_day comes before multitool there.
    expect(drawn().slice(0, 4)).toEqual(["token_titan", "streak", "big_day", "multitool"]);
    unmount();
    render(wall({ achievements: badges, isOwn: true, showcase: ["multitool", "token_titan"], leadWithShowcase: true }));
    // The showcase leads in the order chosen; the rest follow as they were, the locked ones after them.
    expect(drawn()).toEqual(["multitool", "token_titan", "streak", "big_day",
      "wordsmith", "marathoner", "weekend_warrior", "momentum", "polyglot", "trendsetter", "podium", "veteran"]);
  });

  it("leads a visitor's wall the same way, with the badges they hold alone", () => {
    render(wall({
      achievements: [earned("token_titan", 3), earned("streak", 2), earned("multitool", 1), earned("podium", 0)],
      showcase: ["multitool", "podium"], leadWithShowcase: true,
    }));
    expect(drawn()).toEqual(["multitool", "token_titan", "streak"]);
    expect(within(cellOf("multitool")).getByLabelText("Showcase")).toBeInTheDocument();
  });
});
