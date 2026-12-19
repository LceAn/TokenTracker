import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CompareTable } from "./CompareTable.jsx";
import { PLAN_COLUMNS, PLAN_GROUPS, PLAN_VALUES } from "../../lib/plan-comparison";

// This fork: the comparison of the three ways of running Token Tracker as the
// web page shows it. The table is the one under About in the app
// (lib/plan-comparison.js); what is tested here is what a visitor can do with
// it: the filters, the search, and the one column a phone shows.
vi.mock("../../lib/copy", () => ({ copy: (key) => key }));

const ITEMS = PLAN_GROUPS.flatMap((group) => group.items);
const ITEM_PREFIX = "settings.plans.item.";
const NOTHING = "no such capability anywhere";

// The words a row is searched by: its title, its note and what its cells say.
function wordsOf(entry) {
  return [entry.title, entry.note, ...Object.values(entry.cells)];
}

// A capability whose title is in no other row's words, so that finding it
// finds one row.
function loneItem() {
  return ITEMS.find(function isLone(entry) {
    const needle = entry.title.toLowerCase();
    const named = ITEMS.filter((other) => wordsOf(other).some((key) => key.toLowerCase().includes(needle)));
    return named.length === 1;
  });
}

function mount(props) {
  return render(<CompareTable {...props} />);
}

const table = () => screen.getByRole("table");
const filterButton = (name) => screen.getByRole("button", { name });
const searchBox = () => screen.getByRole("searchbox", { name: "features.web.search" });

// The ids of the capabilities shown, read off the title of each row.
function shownIds() {
  const heads = within(table()).queryAllByRole("rowheader").filter(function isRow(head) {
    return head.getAttribute("scope") === "row";
  });
  return heads.map((head) => head.querySelector("div").textContent.slice(ITEM_PREFIX.length));
}

// The ways of running it that have a column.
function columnIds() {
  return within(table())
    .getAllByRole("columnheader")
    .map(function columnOf(head) {
      return head.getAttribute("data-column");
    })
    .filter(function named(id) {
      return id !== null;
    });
}

describe("CompareTable (this fork)", () => {
  it("shows every capability against all three ways", () => {
    mount();
    expect(shownIds()).toEqual(ITEMS.map((entry) => entry.id));
    expect(columnIds()).toEqual(PLAN_COLUMNS.map((column) => column.id));
    const rows = within(table()).getAllByRole("row").filter(function hasRowHeader(row) {
      return row.querySelector("th[scope='row']") !== null;
    });
    expect(rows).toHaveLength(ITEMS.length);
    for (const row of rows) {
      expect(within(row).getAllByRole("cell").map((cell) => cell.getAttribute("data-column"))).toEqual(columnIds());
    }
    // The community edition's column is the one marked out.
    expect(within(table()).getByRole("columnheader", { name: /settings\.plans\.column\.community/ })).toHaveAttribute(
      "data-column",
      "community",
    );
  });

  it("narrows to the rows where the three ways do not answer alike, and back again", () => {
    mount();
    fireEvent.click(filterButton("features.web.filter.differ"));
    const kept = new Set(shownIds());
    expect(kept.size).toBeGreaterThan(0);
    expect(kept.size).toBeLessThan(ITEMS.length);
    for (const entry of ITEMS) {
      const answers = new Set(PLAN_COLUMNS.map((column) => entry.values[column.id]));
      expect(kept.has(entry.id)).toBe(answers.size > 1);
    }
    fireEvent.click(filterButton("features.web.filter.all"));
    expect(shownIds()).toEqual(ITEMS.map((entry) => entry.id));
  });

  it("narrows to what the community edition has and the original project's cloud does not", () => {
    mount();
    fireEvent.click(filterButton("features.web.filter.fork"));
    const kept = new Set(shownIds());
    expect(kept.size).toBeGreaterThan(0);
    expect(kept.size).toBeLessThan(ITEMS.length);
    for (const entry of ITEMS) {
      const alone = entry.values.community === "yes" && entry.values.official !== "yes";
      expect(kept.has(entry.id)).toBe(alone);
    }
  });

  it("finds a capability by its title, whatever the case", () => {
    mount();
    const wanted = loneItem();
    fireEvent.change(searchBox(), { target: { value: wanted.title.toUpperCase() } });
    expect(shownIds()).toEqual([wanted.id]);
    fireEvent.change(searchBox(), { target: { value: "" } });
    expect(shownIds()).toEqual(ITEMS.map((entry) => entry.id));
  });

  it("finds a capability by what a cell says under its mark", () => {
    mount();
    const withCell = ITEMS.find((entry) => Object.keys(entry.cells).length > 0);
    const said = Object.values(withCell.cells)[0];
    fireEvent.change(searchBox(), { target: { value: said } });
    expect(shownIds()).toEqual([withCell.id]);
  });

  it("keeps a row hidden that the filter in hand has put away, even when the search names it", () => {
    mount();
    fireEvent.click(filterButton("features.web.filter.fork"));
    const putAway = ITEMS.find((entry) => !shownIds().includes(entry.id));
    fireEvent.change(searchBox(), { target: { value: putAway.title } });
    expect(shownIds()).not.toContain(putAway.id);
  });

  it("says there is nothing to be found, rather than showing an empty table", () => {
    mount();
    fireEvent.change(searchBox(), { target: { value: NOTHING } });
    expect(shownIds()).toEqual([]);
    expect(within(table()).getByText("features.web.searchNone")).toBeInTheDocument();
  });

  it("shows the one column a phone looks at, and says so, whatever the filter", () => {
    mount({ lookedAt: "official" });
    expect(columnIds()).toEqual(["official"]);
    expect(screen.getByText("features.web.oneColumn")).toBeInTheDocument();
    const cells = within(table()).getAllByRole("cell").map((cell) => cell.getAttribute("data-column"));
    expect(cells).toEqual(ITEMS.map(() => "official"));
    fireEvent.click(filterButton("features.web.filter.differ"));
    expect(columnIds()).toEqual(["official"]);
  });

  it("does not speak of one column where they all are shown", () => {
    mount();
    expect(screen.queryByText("features.web.oneColumn")).toBeNull();
  });

  it("says what each mark means under the table, as well as in the cells", () => {
    mount();
    for (const value of PLAN_VALUES) {
      const said = screen.getAllByText(`settings.plans.value.${value}`);
      expect(said.some((node) => !table().contains(node))).toBe(true);
    }
  });
});
