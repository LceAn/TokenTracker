import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PULLS_MAX_AGE_MS,
  fetchPullRequests,
  normalizePullRequest,
  readPullsCache,
  useUpstreamPullRequests,
  writePullsCache,
} from "./use-upstream-pull-requests.js";

const REPO = "xiufengsun/TokenTracker";
const LIST_URL = `https://api.github.com/repos/${REPO}/pulls?state=all&per_page=100&sort=created&direction=desc`;
const oneUrl = (number) => `https://api.github.com/repos/${REPO}/pulls/${number}`;

// A pull request as GitHub sends it.
const githubPull = (number, { state = "open", merged_at = null } = {}) => ({
  number,
  state,
  merged_at,
  title: `Pull request ${number}`,
  html_url: `https://github.com/${REPO}/pull/${number}`,
  user: { login: "LceAn" },
});
const ok = (data) => ({ ok: true, json: async () => data });
const answered = (...responses) => {
  const mock = vi.fn();
  for (const response of responses) mock.mockResolvedValueOnce(response);
  // fetchPullRequests asks the global fetch; point it at this one.
  vi.stubGlobal("fetch", mock);
  return mock;
};

let fetchMock;

// A stored answer `age` milliseconds old.
function store(pulls, age = 60 * 1000) {
  writePullsCache({ fetchedAt: Date.now() - age, pulls: pulls.map(normalizePullRequest) }, window.localStorage);
}

async function settled(result) {
  await waitFor(() => expect(result.current.status).not.toBe("loading"));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizePullRequest", () => {
  it("keeps the number, the state and the page, and tells merged from merely closed", () => {
    expect(normalizePullRequest(githubPull(1082))).toEqual({
      number: 1082,
      state: "open",
      url: "https://github.com/xiufengsun/TokenTracker/pull/1082",
      title: "Pull request 1082",
    });
    expect(normalizePullRequest(githubPull(1081, { merged_at: "2026-11-20T00:00:00Z" }))).toMatchObject({ state: "merged" });
    expect(normalizePullRequest(githubPull(1079, { state: "closed" }))).toMatchObject({ state: "closed" });
  });

  it("keeps its page address when it is read back from storage", () => {
    const once = normalizePullRequest(githubPull(1082));
    expect(normalizePullRequest(once)).toEqual(once);
    store([githubPull(1082)]);
    expect(readPullsCache(window.localStorage).pulls).toEqual([once]);
  });

  it("drops a page address that is not https and an entry without a number", () => {
    expect(normalizePullRequest({ ...githubPull(1), html_url: "http://example.com/x" }).url).toBe("");
    expect(normalizePullRequest(githubPull(0))).toBeNull();
    expect(normalizePullRequest({ number: "1082" }).number).toBe(1082);
    expect(normalizePullRequest(null)).toBeNull();
    expect(normalizePullRequest({ title: "issue" })).toBeNull();
  });
});

describe("the stored answer", () => {
  it("is read back while it is less than six hours old, and let go of after that", () => {
    store([githubPull(1082)]);
    expect(readPullsCache(window.localStorage).pulls).toEqual([normalizePullRequest(githubPull(1082))]);

    store([githubPull(1082)], PULLS_MAX_AGE_MS - 1000);
    expect(readPullsCache(window.localStorage)).not.toBeNull();
    store([githubPull(1082)], PULLS_MAX_AGE_MS + 1000);
    expect(readPullsCache(window.localStorage)).toBeNull();
  });

  it("counts as absent when it cannot be understood or storage cannot be used", () => {
    window.localStorage.setItem("tokentracker_upstream_pulls_v1", "not json");
    expect(readPullsCache(window.localStorage)).toBeNull();
    window.localStorage.setItem("tokentracker_upstream_pulls_v1", JSON.stringify({ fetchedAt: 1, pulls: "x" }));
    expect(readPullsCache(window.localStorage)).toBeNull();
    const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("full"); } };
    expect(readPullsCache(broken)).toBeNull();
    expect(() => writePullsCache({ fetchedAt: 1, pulls: [] }, broken)).not.toThrow();
  });
});

describe("fetchPullRequests", () => {
  it("takes the wanted requests out of one list of the newest, newest first", async () => {
    fetchMock = answered(ok([githubPull(1197), { number: 12 }, githubPull(1082), githubPull(1079, { state: "closed" })]));
    const pulls = await fetchPullRequests({ repo: REPO, numbers: [1082, 1079, 1197] });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(LIST_URL);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
    expect(pulls.map((pull) => [pull.number, pull.state])).toEqual([[1079, "closed"], [1082, "open"], [1197, "open"]]);
  });

  it("asks one by one for whatever the list left out, and leaves out one that is not answered", async () => {
    fetchMock = answered(ok([githubPull(1082)]), ok(githubPull(1081, { merged_at: "2026-11-20T00:00:00Z" })), { ok: false, status: 404 });
    const pulls = await fetchPullRequests({ repo: REPO, numbers: [1081, 1082, 1079] });

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([LIST_URL, oneUrl(1081), oneUrl(1079)]);
    expect(pulls.map((pull) => [pull.number, pull.state])).toEqual([[1081, "merged"], [1082, "open"]]);
  });

  it("fails when the list itself cannot be had", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403 });
    await expect(fetchPullRequests({ repo: REPO, numbers: [1082] })).rejects.toThrow("GitHub answered 403");

    fetchMock.mockResolvedValue(ok({ message: "Not Found" }));
    await expect(fetchPullRequests({ repo: REPO, numbers: [1082] })).rejects.toThrow("something other than a list");
  });

  it("asks for nothing when there is nothing to know", async () => {
    expect(await fetchPullRequests({ repo: REPO, numbers: [] })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("useUpstreamPullRequests", () => {
  it("reads a stored answer less than six hours old without asking GitHub", async () => {
    store([githubPull(1082)]);
    const { result } = renderHook(() => useUpstreamPullRequests({ repo: REPO, numbers: [1082] }));
    await settled(result);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ status: "ready", source: "cache" });
    expect(result.current.byNumber.get(1082)).toMatchObject({ state: "open" });
    expect(result.current.byNumber.get(1081)).toBeUndefined();
  });

  it("asks GitHub when nothing is stored, and keeps the answer for next time", async () => {
    fetchMock.mockResolvedValue(ok([githubPull(1082), githubPull(1081)]));
    const { result } = renderHook(() => useUpstreamPullRequests({ repo: REPO, numbers: [1081, 1082] }));

    expect(result.current.status).toBe("loading");
    await settled(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "ready", source: "live" });
    expect(result.current.pulls.map((pull) => pull.number)).toEqual([1081, 1082]);
    expect(readPullsCache(window.localStorage).pulls.map((pull) => pull.number)).toEqual([1081, 1082]);
  });

  it("shows the recorded states when GitHub cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useUpstreamPullRequests({ repo: REPO, numbers: [1082] }));
    await settled(result);

    expect(result.current).toMatchObject({ status: "error", source: "none", pulls: [], byNumber: new Map() });
    expect(readPullsCache(window.localStorage)).toBeNull();
  });

  it("stays quiet when told to, and when there is nothing to ask", async () => {
    const quiet = renderHook(() => useUpstreamPullRequests({ repo: REPO, numbers: [1082], enabled: false }));
    const empty = renderHook(() => useUpstreamPullRequests({ repo: REPO, numbers: [] }));
    await settled(quiet.result);
    await settled(empty.result);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(quiet.result.current.status).toBe("idle");
    expect(empty.result.current.status).toBe("idle");
  });

  it("keeps going by a stored answer when the numbers change", async () => {
    // The list of requests is fixed by the build; a fresh answer already holds.
    fetchMock.mockResolvedValue(ok([githubPull(1082), githubPull(1197)]));
    const { result, rerender } = renderHook(({ numbers }) => useUpstreamPullRequests({ repo: REPO, numbers }), {
      initialProps: { numbers: [1082] },
    });
    await settled(result);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ numbers: [1082, 1197] });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.pulls.map((pull) => pull.number)).toEqual([1082]);
  });
});
