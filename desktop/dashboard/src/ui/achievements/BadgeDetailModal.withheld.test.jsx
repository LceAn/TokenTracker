import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BadgeDetailModal } from "./BadgeDetailModal.jsx";

// The words come back as their keys. The coin is stood in for, and the dialog
// is drawn the way the Windows app draws it, inline.
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));
vi.mock("../../lib/native-bridge.js", () => ({ isNativeWindowsApp: () => true }));
vi.mock("./Badge3DCoin", () => ({ Badge3DCoin: () => <div data-testid="coin" /> }));

// The badge of places, as an instance keeps it.
const badge = (id, tier) => ({ id, tier, metric_value: 50, thresholds: [100, 30, 10, 3], lower_is_better: true, next_threshold: 100, achieved: {}, meta: {} });
const WITHHELD = [{ id: "podium", minimum_users: 100 }];
const SAID = "achievements.withheld.sentence:" + JSON.stringify({ count: 100 });
const way = () => screen.queryByText(/achievements\.modal\.progress_to_next/);
// The detail, drawn for a badge and what the page passes in of what is withheld.
const detail = (props) => <BadgeDetailModal badge={props.badge} onClose={() => {}} withheld={props.withheld} />;
const mount = (props) => render(detail(props));

describe("a badge's detail when the instance withholds it (this fork)", () => {
  it("says why it stays locked and what the board has to hold, in place of the way to a tier", () => {
    const { container } = mount({ badge: badge("podium", 0), withheld: WITHHELD });
    const note = container.querySelector("[data-badge-withheld]");
    expect(note).not.toBeNull();
    expect(note).toHaveTextContent(SAID);
    expect(way()).toBeNull();
    // No figure is shown for it: there is no place kept.
    expect(container.querySelector("dd")).toHaveTextContent("···");
  });

  it("keeps the way to a tier where nothing is withheld, and for a badge its user holds however the instance names it", () => {
    const plain = mount({ badge: badge("podium", 0) });
    expect(plain.container.querySelector("[data-badge-withheld]")).toBeNull();
    expect(way()).not.toBeNull();
    plain.unmount();
    const earned = mount({ badge: badge("podium", 3), withheld: WITHHELD });
    expect(earned.container.querySelector("[data-badge-withheld]")).toBeNull();
  });

  it("is not moved by what is withheld of another badge", () => {
    const { container } = mount({ badge: badge("streak", 0), withheld: WITHHELD });
    expect(container.querySelector("[data-badge-withheld]")).toBeNull();
    expect(way()).not.toBeNull();
  });
});
