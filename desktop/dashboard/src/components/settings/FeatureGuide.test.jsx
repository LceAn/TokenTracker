import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureGuide } from "./FeatureGuide.jsx";
import { FORK_FEATURES, UPSTREAM_PULL_NUMBERS, UPSTREAM_PULLS_REPO } from "../../lib/fork-features";
import { UPSTREAM_FEATURES } from "../../lib/upstream-features";

// The guide is given GitHub's answer; getting it is the hook's story.
const hook = vi.hoisted(() => ({
  calls: [],
  result: { status: "idle", source: "none", checkedAt: null, pulls: [], byNumber: new Map() },
}));

vi.mock("../../hooks/use-upstream-pull-requests.js", () => ({
  useUpstreamPullRequests: (options) => {
    hook.calls.push(options);
    return hook.result;
  },
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));

const pull = (number, state) => ({
  number,
  state,
  url: `https://github.com/xiufengsun/TokenTracker/pull/${number}`,
  title: `Pull request ${number}`,
});

// A ready answer, the way the hook shapes it.
function answer(pulls, source = "live") {
  return {
    status: "ready",
    source,
    checkedAt: new Date(2026, 10, 30, 9, 5).getTime(),
    pulls,
    byNumber: new Map(pulls.map((entry) => [entry.number, entry])),
  };
}

function renderGuide(active = true) {
  return render(
    <FeatureGuide active={active} />,
  );
}

// The table row of one addition, found by its title.
function rowOf(titleKey) {
  const cell = screen.getByRole("cell", { name: titleKey });
  return cell.closest("tr");
}

beforeEach(() => {
  hook.calls.length = 0;
  hook.result = { status: "idle", source: "none", checkedAt: null, pulls: [], byNumber: new Map() };
});

afterEach(cleanup);

describe("FeatureGuide", () => {
  it("asks about exactly the fork's pull requests, and only while it is showing", () => {
    const { unmount } = renderGuide();
    expect(hook.calls).toEqual([{ repo: UPSTREAM_PULLS_REPO, numbers: UPSTREAM_PULL_NUMBERS, enabled: true }]);
    unmount();

    renderGuide(false);
    expect(hook.calls.at(-1)).toEqual({ repo: UPSTREAM_PULLS_REPO, numbers: UPSTREAM_PULL_NUMBERS, enabled: false });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the original project's features in twelve groups, with their numbers", () => {
    const { container } = renderGuide();

    const groups = [...container.querySelectorAll("ul > li")];
    expect(groups).toHaveLength(UPSTREAM_FEATURES.length);
    expect(UPSTREAM_FEATURES.length).toBe(12);
    expect(groups.map((group) => group.querySelector("h3").textContent)).toEqual(
      UPSTREAM_FEATURES.map((group) => `settings.features.upstream.${group.id}.title`),
    );
    expect(screen.getByText('settings.features.upstream.dashboard.description:{"tools":48}')).toBeInTheDocument();
    expect(screen.getByText('settings.features.upstream.cost.description:{"models":"2,200+"}')).toBeInTheDocument();
    expect(screen.getByText('settings.features.upstream.limits.description:{"providers":20}')).toBeInTheDocument();
    expect(screen.getByText('settings.features.upstream.widgets.description:{"widgets":4}')).toBeInTheDocument();
  });

  it("numbers the fork's additions in order, tags the fixes, and names their platforms", () => {
    const { container } = renderGuide();

    const items = [...container.querySelectorAll("ol > li")];
    expect(items).toHaveLength(FORK_FEATURES.length);
    const first = items[0];
    expect(first.querySelector("span[aria-hidden]").textContent).toBe("1");
    expect(within(first).getByRole("heading", { level: 3 }).textContent).toBe("settings.features.fork.selfHost.title");
    expect(within(first).getByText('settings.features.fork.selfHost.description:{"tools":48,"models":"2,200+","quotaProviders":20,"widgets":4,"functions":15}')).toBeInTheDocument();
    expect(within(first).getByText("settings.features.platform.web")).toBeInTheDocument();
    expect(within(first).queryByText("settings.features.kind.fix")).toBeNull();

    const windowsOnly = items.find((item) => item.textContent.includes("settings.features.fork.updateChannel.title"));
    expect(within(windowsOnly).getByText("settings.features.platform.windows")).toBeInTheDocument();
    expect(within(windowsOnly).queryByText("settings.features.platform.macos")).toBeNull();

    const fix = items.find((item) => item.textContent.includes("settings.features.fork.fixPi.title"));
    expect(within(fix).getByText("settings.features.kind.fix")).toBeInTheDocument();
  });

  it("lists every addition with the state recorded in the list while GitHub has not answered", () => {
    renderGuide();

    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(FORK_FEATURES.length + 1);
    expect(within(rows[0]).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "settings.features.pulls.feature",
      "settings.features.pulls.request",
      "settings.features.pulls.state",
    ]);

    const proposed = rowOf("settings.features.fork.selfHost.title");
    expect(within(proposed).getByText("#1082")).toBeInTheDocument();
    expect(within(proposed).queryByRole("link")).toBeNull();
    expect(within(proposed).getByText("settings.features.prState.open")).toBeInTheDocument();

    expect(within(rowOf("settings.features.fork.cloudTitle.title")).getByText("settings.features.prState.closed")).toBeInTheDocument();
    const own = rowOf("settings.features.fork.hosted.title");
    expect(within(own).getByText("settings.features.pulls.none")).toBeInTheDocument();
    expect(within(own).getByText("settings.features.prState.fork")).toBeInTheDocument();

    // Merged upstream on 2026-11-30: the list says so when GitHub cannot be asked.
    expect(within(rowOf("settings.features.fork.fixT3.title")).getByText("settings.features.prState.merged")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("settings.features.pulls.loading");
  });

  it("goes by GitHub where it answered, links those requests, and keeps the recorded state elsewhere", () => {
    hook.result = answer([pull(1082, "merged"), pull(1081, "closed")]);
    renderGuide();

    const merged = rowOf("settings.features.fork.selfHost.title");
    const link = within(merged).getByRole("link", { name: "#1082" });
    expect(link).toHaveAttribute("href", "https://github.com/xiufengsun/TokenTracker/pull/1082");
    expect(link).toHaveAttribute("target", "_blank");
    expect(within(merged).getByText("settings.features.prState.merged")).toBeInTheDocument();

    // Recorded as open; GitHub says it was closed without a merge.
    expect(within(rowOf("settings.features.fork.about.title")).getByText("settings.features.prState.closed")).toBeInTheDocument();

    // Not among the answers: the recorded state, and no link.
    const unanswered = rowOf("settings.features.fork.fixCursor.title");
    expect(within(unanswered).getByText("#1196")).toBeInTheDocument();
    expect(within(unanswered).queryByRole("link")).toBeNull();
    expect(within(unanswered).getByText("settings.features.prState.open")).toBeInTheDocument();

    expect(screen.getByRole("status")).toHaveTextContent("settings.features.pulls.live");
  });

  it("says when the answer is an earlier one, and when GitHub could not be reached", () => {
    hook.result = answer([], "cache");
    const cached = renderGuide();
    expect(screen.getByRole("status")).toHaveTextContent('settings.features.pulls.cached:{"time":"9:05 AM"}');
    cached.unmount();

    hook.result = { status: "error", source: "none", checkedAt: null, pulls: [], byNumber: new Map() };
    renderGuide();
    expect(screen.getByRole("status")).toHaveTextContent("settings.features.pulls.offline");
    expect(within(rowOf("settings.features.fork.connectTest.title")).getByText("settings.features.prState.open")).toBeInTheDocument();
  });
});
