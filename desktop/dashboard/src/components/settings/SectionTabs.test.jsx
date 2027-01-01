import React, { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { SectionTabs } from "./SectionTabs.jsx";

vi.mock("../../lib/copy", () => ({ copy: (key) => key }));

function Examples() {
  const [value, select] = useState("a");
  return <SectionTabs
    ariaLabel="section"
    options={[{ id: "a", label: "first" }, { id: "b", label: "last" }]}
    value={value}
    onChange={select}
  />;
}

afterEach(() => vi.unstubAllGlobals());

it("offers a full list only on overflow, selects the last tab and makes it visible", async () => {
  const user = userEvent.setup();
  const callbacks = new Set();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { this.callback = callback; }
    observe() { callbacks.add(this.callback); }
    disconnect() { callbacks.delete(this.callback); }
  });
  render(<Examples />);
  expect(screen.queryByRole("combobox")).toBeNull();
  const track = screen.getByRole("tablist");
  const strip = track.parentElement;
  const bar = strip.parentElement;
  const end = screen.getByRole("tab", { name: "last" });
  let width = 180;
  Object.defineProperty(bar, "clientWidth", { get: () => width });
  Object.defineProperty(strip, "clientWidth", { get: () => width - 44 });
  Object.defineProperty(strip, "scrollWidth", { value: 292 });
  // A glass track may be constrained even though its children overflow.
  Object.defineProperty(track, "offsetWidth", { get: () => Math.min(292, width) });
  Object.defineProperty(track, "scrollWidth", { value: 292 });
  strip.getBoundingClientRect = () => ({ left: 0, right: width - 44 });
  end.getBoundingClientRect = () => ({ left: 190 - strip.scrollLeft, right: 289 - strip.scrollLeft });
  const resize = () => act(() => { for (const callback of Array.from(callbacks)) callback(); });
  resize();
  const picker = screen.getByRole("combobox", { name: "settings.nav.all_tabs" });
  await user.selectOptions(picker, "b");
  expect(end).toHaveAttribute("aria-selected", "true");
  expect(strip.scrollLeft).toBeGreaterThan(0);
  width = 300;
  resize();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(end).toHaveAttribute("aria-selected", "true");
});
