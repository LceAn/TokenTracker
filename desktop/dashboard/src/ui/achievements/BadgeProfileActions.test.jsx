import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BadgeProfileActions } from "./BadgeProfileActions.jsx";
import { SHOWCASE_MAX } from "../../lib/badge-profile";

// The words come back as their keys; the toasts are stood in for.
const toast = vi.hoisted(() => ({ said: [] }));
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));
vi.mock("../components/Toast.jsx", () => ({
  showToast: (note) => { toast.said.push(note); },
}));

const held = (id, tier = 1) => ({ id, tier, metric_value: 50, thresholds: [1, 10, 100, 1000], achieved: {}, meta: {} });
const OTHERS = ["token_titan", "big_day", "wordsmith", "marathoner", "polyglot", "trendsetter"];

// What `useBadgeProfile` gives, as a test sets it.
function profileOf({ titleId = null, showcase = [], wearTitle, showFirst, supported = true } = {}) {
  return {
    supported,
    titleId,
    showcase,
    wearTitle: wearTitle || vi.fn(async () => ({ ok: true })),
    showFirst: showFirst || vi.fn(async () => ({ ok: true })),
  };
}
// The two switches, drawn for a badge and what the account wears.
const switches = (props) => <BadgeProfileActions badge={props.badge} profile={props.profile} />;
const mount = (props) => render(switches(props));
const button = (name) => screen.getByRole("button", { name });
const settled = (name) => vi.waitFor(() => { expect(button(name)).toBeEnabled(); });

describe("wearing a badge as a title, and showing it first", () => {
  it("is offered for a badge the user holds, on an instance that keeps titles, and for nothing else", () => {
    const { container, rerender } = mount({ badge: held("streak"), profile: profileOf() });
    expect(container.querySelector("[data-badge-profile-actions]")).not.toBeNull();
    expect(button("achievements.title.set")).toHaveAttribute("aria-pressed", "false");
    expect(button("achievements.showcase.add")).toHaveAttribute("aria-pressed", "false");

    // No switches passed in — a page that has none; an instance that keeps none.
    rerender(switches({ badge: held("streak"), profile: undefined }));
    expect(container.textContent).toBe("");
    rerender(switches({ badge: held("streak"), profile: profileOf({ supported: false }) }));
    expect(container.textContent).toBe("");
    // A badge not earned yet.
    rerender(switches({ badge: held("streak", 0), profile: profileOf() }));
    expect(container.textContent).toBe("");
    // One a device computes: the instance keeps none of those to be worn.
    rerender(switches({ badge: held("project_hopper"), profile: profileOf() }));
    expect(container.textContent).toBe("");
  });

  it("wears the badge when asked, and takes the title off when it is worn", async () => {
    const wearTitle = vi.fn(async () => ({ ok: true }));
    const { rerender } = mount({ badge: held("streak"), profile: profileOf({ wearTitle }) });
    fireEvent.click(button("achievements.title.set"));
    expect(wearTitle).toHaveBeenCalledWith("streak");
    await settled("achievements.title.set");
    // While it is the title, the same switch says so and takes it off.
    rerender(switches({ badge: held("streak"), profile: profileOf({ titleId: "streak", wearTitle }) }));
    expect(button("achievements.title.clear")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "achievements.title.set" })).toBeNull();
    fireEvent.click(button("achievements.title.clear"));
    expect(wearTitle).toHaveBeenLastCalledWith(null);
    await settled("achievements.title.clear");
  });

  it("puts the badge in the showcase and takes it out, whatever else is in it", async () => {
    const showFirst = vi.fn(async () => ({ ok: true }));
    const { rerender } = mount({ badge: held("streak"), profile: profileOf({ showcase: ["multitool"], showFirst }) });
    fireEvent.click(button("achievements.showcase.add"));
    expect(showFirst).toHaveBeenCalledWith("streak", true);
    await settled("achievements.showcase.add");
    rerender(switches({ badge: held("streak"), profile: profileOf({ showcase: ["multitool", "streak"], showFirst }) }));
    expect(button("achievements.showcase.remove")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("achievements.showcase.remove"));
    expect(showFirst).toHaveBeenLastCalledWith("streak", false);
    await settled("achievements.showcase.remove");
  });

  it("offers nothing more to the showcase once it is full, and says why", () => {
    const full = OTHERS.slice(0, SHOWCASE_MAX);
    const { rerender } = mount({ badge: held("streak"), profile: profileOf({ showcase: full }) });
    expect(button("achievements.showcase.add")).toBeDisabled();
    expect(button("achievements.showcase.add")).toHaveAttribute("title", "achievements.showcase.full");
    expect(button("achievements.title.set")).toBeEnabled();
    // One already in it can still come out.
    rerender(switches({ badge: held("token_titan"), profile: profileOf({ showcase: full }) }));
    expect(button("achievements.showcase.remove")).toBeEnabled();
    // With room for one more, it is offered.
    rerender(switches({ badge: held("streak"), profile: profileOf({ showcase: full.slice(1) }) }));
    expect(button("achievements.showcase.add")).toBeEnabled();
    expect(button("achievements.showcase.add")).not.toHaveAttribute("title");
  });

  it("says so when the instance did not save it", async () => {
    toast.said = [];
    const wearTitle = vi.fn(async () => ({ ok: false, status: 400 }));
    mount({ badge: held("streak"), profile: profileOf({ wearTitle }) });
    fireEvent.click(button("achievements.title.set"));
    await vi.waitFor(() => { expect(toast.said).toHaveLength(1); });
    expect(toast.said[0]).toMatchObject({ title: "achievements.profile.error.failed" });
  });

  it("waits for the answer before another change", async () => {
    let answer;
    const wearTitle = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
    mount({ badge: held("streak"), profile: profileOf({ wearTitle }) });
    fireEvent.click(button("achievements.title.set"));
    expect(button("achievements.title.set")).toBeDisabled();
    expect(button("achievements.showcase.add")).toBeDisabled();
    answer({ ok: true });
    await settled("achievements.title.set");
  });
});
