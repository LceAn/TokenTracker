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

const badge = (id, tier) => ({ id, tier, metric_value: 50, thresholds: [1, 10, 100, 1000], lower_is_better: false, next_threshold: tier >= 4 ? null : 100, achieved: {}, meta: {} });
const profile = {
  supported: true,
  titleId: "streak",
  showcase: ["multitool"],
  wearTitle: vi.fn(async () => ({ ok: true })),
  showFirst: vi.fn(async () => ({ ok: true })),
};
// The detail, drawn for a badge and what the page passes in of the switches.
const detail = (props) => <BadgeDetailModal badge={props.badge} onClose={() => {}} profile={props.profile} />;
const mount = (props) => render(detail(props));

describe("a badge's detail on an instance that keeps titles", () => {
  it("carries the two switches for a badge the user holds, when the page passes them in", () => {
    const { container } = mount({ badge: badge("multitool", 1), profile });
    const switches = container.querySelector("[data-badge-profile-actions]");
    expect(switches).not.toBeNull();
    expect(switches).toHaveTextContent("achievements.showcase.remove");
    expect(screen.getByRole("button", { name: "achievements.title.set" })).toBeInTheDocument();
  });

  it("says on the switches what is worn: the title here is another badge", () => {
    mount({ badge: badge("streak", 2), profile });
    expect(screen.getByRole("button", { name: "achievements.title.clear" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "achievements.showcase.add" })).toHaveAttribute("aria-pressed", "false");
  });

  it("carries none where the page passed none in, or for a badge not earned yet", () => {
    const { container, unmount } = mount({ badge: badge("streak", 2) });
    expect(container.querySelector("[data-badge-profile-actions]")).toBeNull();
    unmount();
    const locked = mount({ badge: badge("marathoner", 0), profile });
    expect(locked.container.querySelector("[data-badge-profile-actions]")).toBeNull();
  });
});
