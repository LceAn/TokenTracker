import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PullRequestsPage } from "./PullRequestsPage.jsx";
import { FORK_PULLS_HISTORY } from "../../lib/fork-pulls";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));

const hook = vi.hoisted(() => ({ args: [], result: null }));
vi.mock("../../hooks/use-fork-pulls.js", () => ({
  useForkPulls: (options) => {
    hook.args.push(options);
    return hook.result;
  },
}));

function state(pulls, overrides = {}) {
  return { status: "ready", source: "live", checkedAt: Date.now(), pulls, ...overrides };
}

function renderPage(active = true) {
  return render(<PullRequestsPage active={active} />);
}

describe("PullRequestsPage", () => {
  it("lists every pull request with its number, change, kind, state and date", () => {
    hook.result = state(FORK_PULLS_HISTORY);
    renderPage();

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    // One header row plus one row per pull request.
    expect(rows).toHaveLength(FORK_PULLS_HISTORY.length + 1);

    const merged = within(table).getByText("#1195").closest("tr");
    expect(within(merged).getByText("read T3 Code's own T3CODE_HOME when finding Antigravity profiles")).toBeInTheDocument();
    expect(within(merged).getByText("settings.pulls.kind.fix")).toBeInTheDocument();
    expect(within(merged).getByText("settings.pulls.state.merged")).toBeInTheDocument();
    expect(within(merged).getByText("Nov 29, 2026")).toBeInTheDocument();
  });

  it("counts what is merged, open and closed", () => {
    hook.result = state(FORK_PULLS_HISTORY);
    renderPage();
    // 35 requests so far: 27 merged, none open, 8 closed without merging.
    expect(screen.getByText('settings.pulls.count.total:{"count":35}')).toBeInTheDocument();
    expect(screen.getByText('settings.pulls.count.merged:{"count":27}')).toBeInTheDocument();
    expect(screen.getByText('settings.pulls.count.open:{"count":0}')).toBeInTheDocument();
    expect(screen.getByText('settings.pulls.count.closed:{"count":8}')).toBeInTheDocument();
  });

  it("links every row and the header to the pull request on GitHub", () => {
    hook.result = state(FORK_PULLS_HISTORY);
    renderPage();
    const row = screen.getByText("#1087").closest("tr");
    for (const link of within(row).getAllByRole("link")) {
      expect(link).toHaveAttribute("href", "https://github.com/xiufengsun/TokenTracker/pull/1087");
    }
    expect(screen.getByRole("link", { name: /settings.pulls.openOnGithub/ })).toHaveAttribute(
      "href",
      expect.stringContaining("/pulls?q="),
    );
  });

  it("falls back to the built-in list when GitHub is unreachable, and says so", () => {
    hook.result = state(FORK_PULLS_HISTORY, { status: "offline", source: "builtin", checkedAt: 0 });
    renderPage();
    expect(screen.getByText(/^settings\.pulls\.note\.offline/)).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(FORK_PULLS_HISTORY.length + 1);
  });

  it("asks GitHub again only while the page is the one showing", () => {
    hook.result = state(FORK_PULLS_HISTORY);
    const { rerender } = renderPage(false);
    expect(hook.args.at(-1)).toEqual({ enabled: false });
    rerender(<PullRequestsPage active />);
    expect(hook.args.at(-1)).toEqual({ enabled: true });
  });
});
