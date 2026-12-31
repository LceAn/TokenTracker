import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { copy } from "../../../../lib/copy";
import { DataDetails } from "../DataDetails.jsx";

// This fork: when the range is long enough, the first tab lists the weeks or
// the months the chart is drawn in, newest first and a page at a time.
vi.mock("../TrendMonitorZoomModal", () => ({ TrendMonitorZoomModal: () => null }));

const setDetailsPage = vi.fn();

const weeks = [
  { day: "2026-12-14", weekStart: "2026-12-14", weekEnd: "2026-12-19", billable_total_tokens: 30 },
  { day: "2026-12-07", weekStart: "2026-12-07", weekEnd: "2026-12-13", billable_total_tokens: 20 },
];

function renderDetails(props) {
  return render(
    <DataDetails
      copy={copy}
      dailyBreakdownRows={[{ day: "2026-12-19", total_tokens: 1000 }]}
      dailyBreakdownColumns={[{ key: "day", label: "Day" }, { key: "total_tokens", label: "Total" }]}
      detailsColumns={[{ key: "day", label: "Date" }, { key: "total_tokens", label: "Total" }]}
      toggleSort={() => {}}
      renderDetailDate={(row) => (row.weekEnd ? `${row.weekStart} – ${row.weekEnd}` : String(row.day))}
      renderDetailCell={(row, key) => (key === "total_tokens" ? String(row.billable_total_tokens) : "")}
      DETAILS_PAGED_PERIODS={new Set(["custom", "total"])}
      period="custom"
      detailsPageCount={1}
      detailsPage={0}
      setDetailsPage={() => {}}
      {...props}
    />,
  );
}

describe("DataDetails list for a long range (this fork)", () => {
  it("keeps header and body in the same order and reserves space for sorting", () => {
    const toggleSort = vi.fn();
    renderDetails({
      toggleSort,
      dailyBreakdownRows: [{ day: "2026-12-19", output_tokens: 12, input_tokens: 40 }],
      dailyBreakdownColumns: [
        { key: "day", label: "Date" },
        { key: "output_tokens", label: "Output" },
        { key: "input_tokens", label: "Input" },
      ],
      renderDetailCell: (row, key) => row[key],
      dailyBreakdownAriaSortFor: key => key === "day" ? "descending" : "none",
      dailyBreakdownSortIconFor: key => key === "day" ? "▼" : "",
    });
    const table = screen.getByRole("table");
    expect(table.querySelectorAll("th .tt-detail-sort")).toHaveLength(3);
    expect([...table.querySelectorAll("td")].map(cell => cell.textContent)).toEqual(["2026-12-19", "12", "40"]);
    expect(screen.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Output" }));
    expect(toggleSort).toHaveBeenCalledWith("output_tokens");
  });

  it("keeps the last thirty days, one row a day, for a short range", () => {
    renderDetails();
    expect(screen.getByRole("tab", { name: copy("dashboard.daily.title") })).toBeVisible();
    expect(screen.getByText("2026-12-19")).toBeTruthy();
    expect(screen.queryByText(copy("details.tab.weekly"))).toBeNull();
  });

  it("lists the weeks with a title of their own and a Week column", () => {
    renderDetails({ rangeGrain: "weekly", pagedDetails: weeks });
    expect(screen.getByRole("tab", { name: copy("details.tab.weekly") })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: copy("details.column.week") })).toBeTruthy();
    expect(screen.getByText("2026-12-14 – 2026-12-19")).toBeTruthy();
    expect(screen.getByText("2026-12-07 – 2026-12-13")).toBeTruthy();
    expect(screen.queryByText("2026-12-19")).toBeNull();
  });

  it("lists the months when the range is two years or more", () => {
    renderDetails({
      rangeGrain: "monthly",
      pagedDetails: [{ month: "2026-11", billable_total_tokens: 50 }],
    });
    expect(screen.getByRole("tab", { name: copy("details.tab.monthly") })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: copy("details.column.month") })).toBeTruthy();
  });

  it("turns the pages of a long list, and only of that list", () => {
    renderDetails({
      rangeGrain: "weekly",
      pagedDetails: weeks,
      detailsPageCount: 3,
      detailsPage: 1,
      setDetailsPage: setDetailsPage,
    });
    expect(screen.getByText("2 / 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy("details.pagination.next") }));
    expect(setDetailsPage).toHaveBeenCalled();

    setDetailsPage.mockClear();
    renderDetails({ detailsPageCount: 3 });
    expect(screen.queryByText("1 / 3")).toBeNull();
  });
});
