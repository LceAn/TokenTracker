import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeatureGuide } from "./FeatureGuide.jsx";
import { PLAN_COLUMNS, PLAN_GROUPS } from "../../lib/plan-comparison";

vi.mock("../../lib/copy", () => ({
  copy: (key) => key,
}));

// The guide is a table with no data fetching of its own: what it shows comes
// from lib/plan-comparison.js. The tests hold the shape — one column per plan,
// one row per capability, a mark in every cell — rather than the wording.
function renderGuide() {
  return render(<FeatureGuide />);
}

function rowFor(itemId) {
  const label = screen.getByRole("rowheader", { name: `settings.plans.item.${itemId}` });
  return label.closest("tr");
}

describe("FeatureGuide", () => {
  it("offers the three ways to run it as columns", () => {
    renderGuide();
    for (const column of PLAN_COLUMNS) {
      expect(screen.getByRole("columnheader", { name: new RegExp(column.label) })).toBeInTheDocument();
      expect(screen.getByText(column.hint)).toBeInTheDocument();
    }
  });

  it("lists every capability once, grouped", () => {
    renderGuide();
    for (const group of PLAN_GROUPS) {
      expect(screen.getByText(group.title)).toBeInTheDocument();
      for (const item of group.items) {
        expect(screen.getByRole("rowheader", { name: item.title })).toBeInTheDocument();
      }
    }
  });

  it("marks each capability in every column, and says what the mark means", () => {
    renderGuide();
    const cells = within(rowFor("leaderboard")).getAllByRole("cell");
    expect(cells).toHaveLength(PLAN_COLUMNS.length);
    // Both clouds have the leaderboard; the apps on their own do not.
    expect(within(cells[0]).getByText("settings.plans.value.no")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.yes")).toBeInTheDocument();
  });

  it("gives a half mark where only part of a capability is there", () => {
    renderGuide();
    const cells = within(rowFor("share")).getAllByRole("cell");
    // A share card is made on this machine or on either site; a public link
    // needs the official cloud's profile page.
    expect(within(cells[0]).getByText("settings.plans.value.partial")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.partial")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.yes")).toBeInTheDocument();
  });

  it("keeps a capability of the fork's apps away from the official column", () => {
    renderGuide();
    const cells = within(rowFor("switch")).getAllByRole("cell");
    expect(within(cells[0]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.no")).toBeInTheDocument();
  });

  // What 2.2.0 and 2.2.1 added, so that the table is not a version behind.
  it.each(["prices", "notes", "sidebar"])("lists %s as this fork's, there without the official cloud", (itemId) => {
    renderGuide();
    const cells = within(rowFor(itemId)).getAllByRole("cell");
    expect(within(cells[0]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.no")).toBeInTheDocument();
  });

  it("keeps a custom picture with the account, away from the apps on their own and from the official cloud", () => {
    renderGuide();
    const cells = within(rowFor("avatar")).getAllByRole("cell");
    expect(within(cells[0]).getByText("settings.plans.value.no")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.no")).toBeInTheDocument();
  });

  it("gives the badges partly where only the ones a device works out itself are there", () => {
    renderGuide();
    const cells = within(rowFor("achievements")).getAllByRole("cell");
    // Three of the fifteen badges are worked out on the device; the other
    // twelve are worked out on the official cloud.
    expect(within(cells[0]).getByText("settings.plans.value.partial")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.value.partial")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.value.yes")).toBeInTheDocument();
  });

  it("explains the marks in a legend", () => {
    renderGuide();
    // The legend is the strip that names all three marks; a row of the table
    // names its own marks only.
    const marks = ["settings.plans.value.yes", "settings.plans.value.partial", "settings.plans.value.no"];
    const legend = screen.getAllByText(marks[1])
      .map((node) => node.closest(".border-t"))
      .find((strip) => strip && marks.every((mark) => strip.textContent.includes(mark)));
    expect(legend).not.toBeNull();
    expect(within(legend).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(legend).getByText("settings.plans.value.no")).toBeInTheDocument();
  });
});
