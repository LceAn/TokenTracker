import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { copy } from "../../../../lib/copy";
import { DateRangePopover } from "../DateRangePopover.jsx";

const ZONE_LABEL = "Asia/Shanghai (UTC+08:00)";

function mount(props = {}) {
  const onApply = vi.fn();
  const onCancel = vi.fn();
  render(
    <DateRangePopover
      from="2026-12-01"
      to="2026-12-07"
      onApply={onApply}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onApply, onCancel };
}

const startInput = () => screen.getByLabelText(copy("usage.overview.time_start"));
const endInput = () => screen.getByLabelText(copy("usage.overview.time_end"));
const applyButton = () => screen.getByRole("button", { name: copy("shared.action.apply") });

async function click(element) {
  await act(async () => {
    await userEvent.setup().click(element);
  });
}

describe("DateRangePopover", () => {
  it("offers no time inputs unless they are asked for", async () => {
    const { onApply } = mount();

    expect(screen.queryByLabelText(copy("usage.overview.time_start"))).toBeNull();
    expect(screen.queryByLabelText(copy("usage.overview.time_end"))).toBeNull();
    expect(screen.queryByText(copy("usage.overview.time_legend"))).toBeNull();
    expect(screen.getByText("Dec 1, 2026 — Dec 7, 2026")).toBeVisible();

    await click(applyButton());
    // Two arguments, as before the time of day existed.
    expect(onApply.mock.calls).toEqual([["2026-12-01", "2026-12-07"]]);
  });

  it("applies empty times as a range of whole days", async () => {
    const { onApply } = mount({ showTimes: true, timeZoneLabel: ZONE_LABEL });

    expect(startInput().value).toBe("");
    expect(endInput().value).toBe("");
    expect(screen.getByText("Dec 1, 2026 — Dec 7, 2026")).toBeVisible();

    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-01", "2026-12-07", { fromTime: "", toTime: "" }],
    ]);
  });

  it("passes the start and end times with the dates on apply", async () => {
    const { onApply } = mount({ showTimes: true, timeZoneLabel: ZONE_LABEL });

    fireEvent.change(startInput(), { target: { value: "09:00" } });
    fireEvent.change(endInput(), { target: { value: "17:00" } });
    expect(screen.getByText("Dec 1, 2026, 09:00 — Dec 7, 2026, 17:00")).toBeVisible();

    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-01", "2026-12-07", { fromTime: "09:00", toTime: "17:00" }],
    ]);
  });

  it("applies a start time on its own", async () => {
    const { onApply } = mount({ showTimes: true });

    fireEvent.change(startInput(), { target: { value: "09:00" } });
    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-01", "2026-12-07", { fromTime: "09:00", toTime: "" }],
    ]);
  });

  it("opens with the times already chosen for the range", () => {
    mount({ showTimes: true, fromTime: "08:30", toTime: "12:00" });

    expect(startInput().value).toBe("08:30");
    expect(endInput().value).toBe("12:00");
    expect(screen.getByText("Dec 1, 2026, 08:30 — Dec 7, 2026, 12:00")).toBeVisible();
  });

  it("reads one day as a clock span and keeps the times when the range grows", async () => {
    const { onApply } = mount({ showTimes: true, from: "2026-12-10", to: "2026-12-10" });

    fireEvent.change(startInput(), { target: { value: "09:00" } });
    fireEvent.change(endInput(), { target: { value: "17:00" } });
    expect(screen.getByText("Dec 10, 2026, 09:00 — 17:00")).toBeVisible();

    // The calendar widens a finished range up to the clicked day.
    await click(screen.getByRole("button", { name: /December 11th, 2026/ }));
    expect(screen.getByText("Dec 10, 2026, 09:00 — Dec 11, 2026, 17:00")).toBeVisible();

    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-10", "2026-12-11", { fromTime: "09:00", toTime: "17:00" }],
    ]);
  });

  it("keeps an end time that is not after the start from being applied", async () => {
    const { onApply } = mount({ showTimes: true, from: "2026-12-10", to: "2026-12-10" });

    expect(applyButton()).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(startInput(), { target: { value: "17:00" } });
    fireEvent.change(endInput(), { target: { value: "09:00" } });
    expect(screen.getByRole("alert")).toHaveTextContent(copy("usage.overview.time_invalid"));
    expect(applyButton()).toBeDisabled();
    fireEvent.click(applyButton());
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.change(endInput(), { target: { value: "18:00" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(applyButton()).toBeEnabled();
    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-10", "2026-12-10", { fromTime: "17:00", toTime: "18:00" }],
    ]);
  });

  it("lets the same clock times stand when the range covers two days", async () => {
    const { onApply } = mount({ showTimes: true, from: "2026-12-10", to: "2026-12-11" });

    fireEvent.change(startInput(), { target: { value: "17:00" } });
    fireEvent.change(endInput(), { target: { value: "09:00" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(applyButton()).toBeEnabled();

    await click(applyButton());
    expect(onApply.mock.calls).toEqual([
      ["2026-12-10", "2026-12-11", { fromTime: "17:00", toTime: "09:00" }],
    ]);
  });

  it("names the zone the times are read in and the step usage is recorded in", () => {
    mount({ showTimes: true, timeZoneLabel: ZONE_LABEL });

    const note = screen.getByText(
      copy("usage.overview.time_grain_note", { zone: ZONE_LABEL }),
    );
    expect(note).toBeVisible();
    expect(note.textContent).toContain(ZONE_LABEL);
    expect(note.textContent).toMatch(/30/);
    expect(startInput()).toHaveAttribute("type", "time");
    expect(endInput()).toHaveAttribute("type", "time");
    expect(screen.getByRole("group", { name: copy("usage.overview.time_legend") })).toContainElement(
      startInput(),
    );
  });

  it("closes without applying when cancelled", async () => {
    const { onApply, onCancel } = mount({ showTimes: true });

    fireEvent.change(startInput(), { target: { value: "09:00" } });
    await click(screen.getByRole("button", { name: copy("shared.action.cancel") }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });
});
