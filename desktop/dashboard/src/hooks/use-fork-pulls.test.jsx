import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useForkPulls, FORK_PULLS_MAX_AGE_MS } from "./use-fork-pulls.js";

// The page reads GitHub's search endpoint, not the repository's pull list:
// that list only reaches back a hundred entries, which hid most of the fork's
// older requests (35 exist, the list showed 10).

const storage = () => {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

const issue = (number, { title, state = "open", created_at, merged_at = null }) => ({
  number,
  title,
  state,
  html_url: `https://github.com/xiufengsun/TokenTracker/pull/${number}`,
  created_at,
  pull_request: { merged_at },
});

function respond(items, total = items.length) {
  return Promise.resolve({
    ok: true,
    json: async () => ({ total_count: total, items }),
  });
}

describe("useForkPulls", () => {
  it("asks the search endpoint for every pull request by the fork's author", async () => {
    const fetchImpl = vi.fn(() =>
      respond([issue(7, { title: "fix: a thing", state: "closed", created_at: "2026-07-01T00:00:00Z", merged_at: "2026-07-02T00:00:00Z" })]),
    );
    const store = storage();
    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe("https://api.github.com/search/issues");
    expect(url.searchParams.get("q")).toBe("repo:xiufengsun/TokenTracker is:pr author:LceAn");
    expect(url.searchParams.get("per_page")).toBe("100");
  });

  it("reads a pull request's state from the merged timestamp the search sends", async () => {
    const fetchImpl = vi.fn(() =>
      respond([
        issue(9, { title: "feat: merged one", state: "closed", created_at: "2026-07-03T00:00:00Z", merged_at: "2026-07-04T00:00:00Z" }),
        issue(8, { title: "fix: closed one", state: "closed", created_at: "2026-07-02T00:00:00Z" }),
      ]),
    );
    const store = storage();
    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.pulls.map((pull) => pull.state)).toEqual(["merged", "closed"]);
    expect(result.current.pulls.map((pull) => pull.number)).toEqual([9, 8]);
  });

  it("keeps asking while a page comes back full", async () => {
    const first = Array.from({ length: 100 }, (_, index) =>
      issue(200 - index, { title: `feat: ${index}`, created_at: "2026-07-05T00:00:00Z" }),
    );
    const second = [issue(50, { title: "fix: the oldest", created_at: "2026-07-01T00:00:00Z" })];
    const fetchImpl = vi
      .fn()
      .mockImplementationOnce(() => respond(first, 101))
      .mockImplementationOnce(() => respond(second, 101));

    const store = storage();
    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(new URL(fetchImpl.mock.calls[1][0]).searchParams.get("page")).toBe("2");
    expect(result.current.pulls).toHaveLength(101);
    expect(result.current.pulls.at(-1).number).toBe(50);
  });

  it("falls back to the list built into the app when GitHub cannot be reached", async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const store = storage();
    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    await waitFor(() => expect(result.current.status).toBe("offline"));
    expect(result.current.pulls.length).toBeGreaterThan(1);
  });

  it("keeps a stored answer that is less than six hours old, without asking again", () => {
    const fetchImpl = vi.fn(() => respond([]));
    const store = storage();
    const savedAt = Date.now() - 60 * 60 * 1000;
    store.setItem(
      "tokentracker_fork_pulls_v1",
      JSON.stringify({ fetchedAt: savedAt, pulls: [issue(11, { title: "feat: stored one", created_at: "2026-07-01T00:00:00Z" })] }),
    );

    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    expect(result.current).toMatchObject({ status: "ready", source: "cache", checkedAt: savedAt });
    expect(result.current.pulls.map((pull) => pull.number)).toEqual([11]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("asks again once the stored answer is older than six hours", async () => {
    const fetchImpl = vi.fn(() =>
      respond([issue(12, { title: "feat: fresh one", created_at: "2026-07-01T00:00:00Z" })]),
    );
    const store = storage();
    store.setItem(
      "tokentracker_fork_pulls_v1",
      JSON.stringify({ fetchedAt: Date.now() - FORK_PULLS_MAX_AGE_MS - 1000, pulls: [issue(11, { title: "feat: stale one", created_at: "2026-07-01T00:00:00Z" })] }),
    );

    const { result } = renderHook(() => useForkPulls({ storage: store, fetchImpl }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.current.source).toBe("live");
    expect(result.current.pulls.map((pull) => pull.number)).toEqual([12]);
  });
});
