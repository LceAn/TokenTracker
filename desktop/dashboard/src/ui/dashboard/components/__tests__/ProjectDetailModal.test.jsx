import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { copy } from "../../../../lib/copy";
import { ProjectDetailModal } from "../ProjectDetailModal.jsx";

const detailOptions = [];

vi.mock("../../../../hooks/use-project-usage-detail", () => ({
  useProjectUsageDetail: (options) => {
    detailOptions.push(options);
    return {
      loading: false,
      error: null,
      data: {
        project_key: options.projectKey,
        from: options.from,
        to: options.to,
        days_active: 1,
        range_total_tokens: 300,
        totals: {
          total_tokens: 300,
          billable_total_tokens: 300,
          input_tokens: 100,
          cached_input_tokens: 50,
          conversation_count: 2,
        },
        daily: [{ day: options.from, total_tokens: 300, billable_total_tokens: 300 }],
        sources: [],
      },
    };
  },
}));

// The chart needs its own data shape and has its own tests; only the range
// matters here.
vi.mock("../TrendMonitor.jsx", () => ({ TrendMonitor: () => null, getModelColor: () => "" }));

const entry = { project_key: "acme/alpha", project_ref: "https://github.com/acme/alpha" };

function mount(query) {
  detailOptions.length = 0;
  render(<ProjectDetailModal entry={entry} query={query} onClose={() => {}} />);
}

describe("ProjectDetailModal range", () => {
  it("shows the dates of a range of whole days", () => {
    mount({ from: "2026-12-01", to: "2026-12-07" });

    expect(screen.getByText("2026-12-01 – 2026-12-07")).toBeVisible();
    expect(detailOptions[0]).toMatchObject({ from: "2026-12-01", to: "2026-12-07" });
    expect(screen.getByText(copy("dashboard.projects.detail.stat_total"))).toBeVisible();
  });

  it("shows the times of the range and asks the detail endpoint for the same window", () => {
    mount({ from: "2026-12-10", to: "2026-12-10", fromTime: "09:00", toTime: "17:00" });

    expect(screen.getByText("2026-12-10 09:00 – 2026-12-10 17:00")).toBeVisible();
    expect(detailOptions[0]).toMatchObject({
      from: "2026-12-10",
      to: "2026-12-10",
      fromTime: "09:00",
      toTime: "17:00",
    });
  });

  it("shows a start time on its own", () => {
    mount({ from: "2026-12-10", to: "2026-12-11", fromTime: "09:00" });

    expect(screen.getByText("2026-12-10 09:00 – 2026-12-11")).toBeVisible();
    expect(detailOptions[0]).toMatchObject({ fromTime: "09:00", toTime: undefined });
  });
});
