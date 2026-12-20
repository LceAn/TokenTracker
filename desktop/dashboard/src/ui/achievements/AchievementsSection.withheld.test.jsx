import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AchievementsSection } from "./AchievementsSection.jsx";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

const held = (id, tier) => ({
  id,
  tier,
  metric_value: 50,
  thresholds: [1, 10, 100, 1000],
  lower_is_better: false,
  next_threshold: tier >= 4 ? null : 100,
  achieved: { bronze: "2026-06-01T00:00:00Z", silver: null, gold: null, diamond: null },
  meta: {},
});
const locked = (id) => ({ id, tier: 0 });
const WITHHELD = [{ id: "podium", minimum_users: 100 }];
const MARK = "achievements.withheld.mark:" + JSON.stringify({ count: 100 });
const marks = () => screen.queryAllByLabelText(/achievements\.withheld\.mark/);
// The wall of the cloud's badges, drawn for what a test passes in.
const wall = (props) => <AchievementsSection scope="cloud" {...props} />;
const cellOf = (id) => screen.getByRole("button", { name: new RegExp(`achievements\\.badge\\.${id}\\.name`) });

describe("a badge the instance withholds while its board is too small for it, on the wall", () => {
  it("is locked, and marked beside its name with what the board has to hold", () => {
    render(wall({ achievements: [held("streak", 2)], isOwn: true, withheld: WITHHELD }));
    const cell = cellOf("podium");
    const mark = within(cell).getByLabelText(MARK);
    expect(mark).toHaveAttribute("data-badge-withheld", "podium");
    expect(marks()).toHaveLength(1);
    // Not worn, whatever else is said: it is not held.
    expect(within(cell).queryByLabelText("achievements.title.name")).toBeNull();
  });

  it("marks no badge the instance does not name, nor one its user holds", () => {
    render(wall({
      achievements: [held("podium", 3), held("streak", 1)],
      isOwn: true,
      withheld: [{ id: "podium", minimum_users: 100 }, { id: "no_such_badge", minimum_users: 3 }],
    }));
    expect(marks()).toEqual([]);
  });

  it("marks nothing on a visitor's wall, nor where the instance says nothing", () => {
    const visitor = render(wall({ achievements: [held("podium", 3), locked("streak")], withheld: WITHHELD }));
    expect(marks()).toEqual([]);
    visitor.unmount();
    render(wall({ achievements: [locked("podium")], isOwn: true }));
    expect(marks()).toEqual([]);
  });

  it("takes what the answer says as it comes, and nothing else", () => {
    render(wall({ achievements: [locked("podium")], isOwn: true, withheld: "podium" }));
    expect(marks()).toEqual([]);
  });
});
