import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoadmapPage } from "./RoadmapPage.jsx";

// The page is given the plan the build carries; reading the file is
// lib/roadmap's story.
const plan = vi.hoisted(() => ({ value: null }));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));

vi.mock("../../lib/roadmap", () => ({
  roadmap: () => plan.value,
}));

const NEXT = [
  "This version tidies the interface.",
  "",
  "| Item | What you will see | Size | State | Related |",
  "| --- | --- | --- | --- | --- |",
  "| A tidier interface | Settings is grouped | M | Done, waiting for release | — |",
  "| The setup wizard | Says it is the community edition | M | Planned | — |",
  "",
  "#### Waiting on something else",
  "",
  "| Item | What it waits for | Related |",
  "| --- | --- | --- |",
  "| Sync to the official cloud | The official cloud's side of it | [#1119](https://github.com/xiufengsun/TokenTracker/issues/1119) |",
].join("\n");
const LATER = "- An update channel on macOS and Linux.\n- A community instance registry.";

afterEach(cleanup);

describe("RoadmapPage", () => {
  it("titles the next version and shows its plan as the file wrote it", () => {
    plan.value = { version: "2.1.1", body: NEXT, later: LATER };
    render(<RoadmapPage />);

    expect(screen.getByText('settings.roadmap.next:{"version":"2.1.1"}')).toBeInTheDocument();
    const [planned, waiting] = screen.getAllByRole("table");
    expect(within(planned).getAllByRole("row")).toHaveLength(3);
    expect(planned).toHaveTextContent("A tidier interface");
    expect(planned).toHaveTextContent("Done, waiting for release");
    expect(within(waiting).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Waiting on something else" })).toBeInTheDocument();
    // A link in the plan is a link.
    expect(screen.getByRole("link", { name: "#1119" })).toHaveAttribute("href", "https://github.com/xiufengsun/TokenTracker/issues/1119");
  });

  it("lists the ideas after the next version when the file has them", () => {
    plan.value = { version: "2.1.1", body: NEXT, later: LATER };
    render(<RoadmapPage />);

    expect(screen.getByText("settings.roadmap.later")).toBeInTheDocument();
    expect(screen.getAllByRole("list")).toHaveLength(1);
    expect(screen.getByText("A community instance registry.")).toBeInTheDocument();
  });

  it("has no section for later ideas when the file has none", () => {
    plan.value = { version: "2.1.1", body: NEXT, later: null };
    render(<RoadmapPage />);

    expect(screen.queryByText("settings.roadmap.later")).toBeNull();
  });

  it("leads to the file on GitHub, at the address the build's repository gives", () => {
    plan.value = { version: "2.1.1", body: NEXT, later: LATER };
    render(<RoadmapPage />);

    const link = screen.getByRole("link", { name: "settings.roadmap.link" });
    expect(link).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/blob/main/ROADMAP.md");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("says so when the build carries no readable plan", () => {
    plan.value = null;
    render(<RoadmapPage />);

    expect(screen.getByText("settings.roadmap.unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
