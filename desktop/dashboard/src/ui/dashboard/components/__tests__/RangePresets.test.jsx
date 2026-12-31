import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { copy } from "../../../../lib/copy";
import { RANGE_PRESETS } from "../../../../lib/overview-range";
import { RangePresets } from "../RangePresets.jsx";

describe("RangePresets (this fork)", () => {
  it("lists the twelve quick picks in order, each naming itself", () => {
    render(<RangePresets todayKey="2026-12-19" onPick={vi.fn()} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.dataset.preset)).toEqual([...RANGE_PRESETS]);
    expect(buttons[0]).toHaveTextContent(copy("usage.range.preset.today"));
    expect(buttons[11]).toHaveTextContent(copy("usage.range.preset.all"));
    expect(screen.getByRole("group", { name: copy("usage.range.presets") })).toBeTruthy();
  });

  it("applies a pick when it is chosen, and says which one is on", () => {
    const onPick = vi.fn();
    render(<RangePresets todayKey="2026-12-19" activeId="last30" onPick={onPick} />);

    fireEvent.click(screen.getByRole("button", { name: copy("usage.range.preset.last7") }));
    expect(onPick).toHaveBeenCalledWith("last7");

    expect(screen.getByRole("button", { name: copy("usage.range.preset.last30") })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: copy("usage.range.preset.today") })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows the days a pick stands for, except for All", () => {
    render(<RangePresets todayKey="2026-12-19" onPick={vi.fn()} />);

    expect(screen.getByRole("button", { name: copy("usage.range.preset.last30") })).toHaveAttribute(
      "title",
      new Date().getFullYear() === 2026 ? "Nov 20 — Dec 19" : "Nov 20 — Dec 19, 2026",
    );
    expect(screen.getByRole("button", { name: copy("usage.range.preset.lastYear") })).toHaveAttribute(
      "title",
      "Jan 1 — Dec 31, 2025",
    );
    expect(screen.getByRole("button", { name: copy("usage.range.preset.all") })).not.toHaveAttribute("title");
  });
});
