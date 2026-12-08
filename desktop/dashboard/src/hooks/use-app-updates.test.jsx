import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  UPDATES_MAX_AGE_MS,
  fetchReleases,
  findUpdate,
  normalizeRelease,
  readUpdatesCache,
  useAppUpdates,
  writeUpdatesCache,
} from "./use-app-updates.js";

// The changelog the build carries is merged into the list; with an empty
// one the hook's own behaviour is what is left to see. lib/changelog.test.js
// covers the merging.
vi.mock("../lib/changelog", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, changelogReleases: () => [], mergeReleases: (changelog, live) => [...(live || [])] };
});

const REPO = "LceAn/TokenTracker";
const RELEASES_URL = `https://api.github.com/repos/${REPO}/releases?per_page=10`;

const release = (tag, extra = {}) => ({
  tag_name: tag,
  name: `TokenTracker ${tag}`,
  body: `Notes of ${tag}`,
  published_at: "2026-11-01T00:00:00Z",
  html_url: `https://github.com/${REPO}/releases/tag/${tag}`,
  prerelease: false,
  draft: false,
  ...extra,
});
const ok = (releases) => ({ ok: true, json: async () => releases });
const tags = (releases) => releases.map((entry) => entry.tag);

let fetchMock;

// A stored answer `age` milliseconds old.
function store(releases, age = 60 * 1000) {
  writeUpdatesCache({ fetchedAt: Date.now() - age, releases: releases.map(normalizeRelease) }, window.localStorage);
}

// Waits for the request in flight to be answered.
async function settled(result) {
  await waitFor(() => expect(result.current.loading).toBe(false));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizeRelease", () => {
  it("keeps what the dialog needs and nothing more", () => {
    const page = `https://github.com/${REPO}/releases/tag/v2.1.0`;
    expect(normalizeRelease(release(" v2.1.0 ", { html_url: page, assets: [{ name: "setup.exe" }], uploader: { login: "LceAn" } }))).toEqual({
      tag: "v2.1.0",
      name: "TokenTracker  v2.1.0",
      publishedAt: "2026-11-01T00:00:00Z",
      htmlUrl: page,
      body: "Notes of  v2.1.0 ",
      prerelease: false,
      draft: false,
    });
  });

  it("changes nothing when it reads a release it already shaped", () => {
    const once = normalizeRelease(release("v2.1.0"));
    expect(normalizeRelease(once)).toEqual(once);
  });

  it("marks a pre-release or a draft, and drops a page address that is not https", () => {
    expect(normalizeRelease(release("v3.0.0-beta", { prerelease: true }))).toMatchObject({ prerelease: true, draft: false });
    expect(normalizeRelease(release("v9.0.0", { draft: true, html_url: "http://example.com/x" })).htmlUrl).toBe("");
  });

  it.each([null, undefined, {}, { tag_name: "   " }, { tag: " " }, "v2.0.0"])("drops an entry without a tag (%j)", (entry) => {
    expect(normalizeRelease(entry)).toBeNull();
  });
});

describe("findUpdate", () => {
  const releases = [
    { tag: "v9.0.0", draft: true },
    { tag: "v2.2.0", prerelease: true },
    { tag: "v2.1.0" },
    { tag: "v2.0.0" },
    { tag: "v1.9.0" },
  ];

  it("takes a pre-release only on the beta channel", () => {
    // v2.2.0 is published as a pre-release; stable passes it by, beta takes it.
    expect(findUpdate(releases, "2.1.0", "stable")).toBeNull();
    expect(findUpdate(releases, "2.1.0", "beta")?.tag).toBe("v2.2.0");
    expect(findUpdate(releases, "2.1.0", "beta")?.prerelease).toBe(true);
  });

  it("is the first published release newer than the version running", () => {
    expect(findUpdate(releases, "2.0.0")?.tag).toBe("v2.1.0");
    expect(findUpdate(releases, "v1.9.0")?.tag).toBe("v2.1.0");
    expect(findUpdate(releases, "2.1.0")).toBeNull();
    expect(findUpdate(releases, "v3.0.0")).toBeNull();
  });

  it("passes over drafts and pre-releases, even when a check was not given a version", () => {
    expect(findUpdate(releases.slice(0, 2), "1.0.0")).toBeNull();
    expect(findUpdate(releases, "")).toBeNull();
    expect(findUpdate(null, "1.0.0")).toBeNull();
    expect(findUpdate(undefined, undefined)).toBeNull();
  });
});

describe("the stored answer", () => {
  it("is read back while it is less than six hours old", () => {
    store([release("v2.1.0"), release("v2.0.0")]);
    const cached = readUpdatesCache(window.localStorage);
    expect(tags(cached.releases)).toEqual(["v2.1.0", "v2.0.0"]);
    expect(cached.releases[0]).toMatchObject({ body: "Notes of v2.1.0", htmlUrl: `https://github.com/${REPO}/releases/tag/v2.1.0` });
    expect(Math.abs(Date.now() - cached.fetchedAt - 60 * 1000)).toBeLessThan(5000);
  });

  it("is let go of once it is six hours old", () => {
    store([release("v2.1.0")], UPDATES_MAX_AGE_MS - 1000);
    expect(readUpdatesCache(window.localStorage)).not.toBeNull();
    store([release("v2.1.0")], UPDATES_MAX_AGE_MS + 1000);
    expect(readUpdatesCache(window.localStorage)).toBeNull();
  });

  it.each(["not json", JSON.stringify({ releases: [] }), JSON.stringify({ fetchedAt: "yesterday", releases: [] }), JSON.stringify({ fetchedAt: 1, releases: "x" })])(
    "counts as absent when stored as %j",
    (raw) => {
      window.localStorage.setItem("tokentracker_app_updates_v1", raw);
      expect(readUpdatesCache(window.localStorage)).toBeNull();
    },
  );

  it("is not an error when storage cannot be used", () => {
    const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("full"); } };
    expect(readUpdatesCache(broken)).toBeNull();
    expect(() => writeUpdatesCache({ fetchedAt: 1, releases: [] }, broken)).not.toThrow();
    expect(readUpdatesCache(null)).toBeNull();
  });
});

describe("fetchReleases", () => {
  it("asks GitHub for the latest ten releases of the repository", async () => {
    fetchMock.mockResolvedValue(ok([release("v2.1.0"), { name: "no tag" }, release("v2.0.0")]));
    const releases = await fetchReleases({ repo: REPO });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(RELEASES_URL);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
    expect(fetchMock.mock.calls[0][1].headers.Accept).toBe("application/vnd.github+json");
    expect(tags(releases)).toEqual(["v2.1.0", "v2.0.0"]);
  });

  it("asks the Gitee mirror when that is the chosen source", async () => {
    fetchMock.mockResolvedValue(ok([release("v2.1.0")]));
    await fetchReleases({ repo: REPO, source: "gitee" });
    expect(fetchMock.mock.calls[0][0]).toContain("gitee.com/api/v5/repos/");
    expect(fetchMock.mock.calls[0][0]).toContain("/releases");
  });

  it("falls back to the mirror when GitHub cannot answer", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 502 })
      .mockResolvedValueOnce(ok([release("v2.1.0")]));
    const releases = await fetchReleases({ repo: REPO, source: "auto" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("gitee.com");
    expect(tags(releases)).toEqual(["v2.1.0"]);
  });

  it("uses the request's abort signal", async () => {
    const controller = new AbortController();
    fetchMock.mockResolvedValue(ok([]));
    await fetchReleases({ repo: REPO, signal: controller.signal });
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it.each([
    [{ ok: false, status: 403 }, "GitHub answered 403"],
    [{ ok: true, json: async () => ({ message: "Not Found" }) }, "something other than a list"],
  ])("fails on an answer that is not a list of releases (%j)", async (response, message) => {
    fetchMock.mockResolvedValue(response);
    await expect(fetchReleases({ repo: REPO })).rejects.toThrow(message);
  });
});

describe("useAppUpdates", () => {
  it("reads a stored answer less than six hours old without asking GitHub", async () => {
    store([release("v2.1.0"), release("v2.0.0")]);
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ loading: false, failed: false, update: { tag: "v2.1.0" }, currentVersion: "2.0.0" });
    expect(tags(result.current.releases)).toEqual(["v2.1.0", "v2.0.0"]);
    expect(result.current.checkedAt).toBeLessThan(Date.now());
  });

  it("asks GitHub when nothing is stored, and keeps the answer for next time", async () => {
    fetchMock.mockResolvedValue(ok([release("v2.1.0"), release("v2.0.0")]));
    const before = Date.now();
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "v2.0.0" }));

    expect(result.current.loading).toBe(true);
    await settled(result);

    expect(fetchMock).toHaveBeenCalledWith(RELEASES_URL, expect.anything());
    expect(result.current).toMatchObject({ loading: false, failed: false, update: { tag: "v2.1.0" } });
    expect(tags(result.current.releases)).toEqual(["v2.1.0", "v2.0.0"]);
    expect(result.current.checkedAt).toBeGreaterThanOrEqual(before);
    expect(tags(readUpdatesCache(window.localStorage).releases)).toEqual(["v2.1.0", "v2.0.0"]);
  });

  it("asks again once the stored answer is six hours old", async () => {
    store([release("v2.0.1")], UPDATES_MAX_AGE_MS + 1000);
    fetchMock.mockResolvedValue(ok([release("v2.1.0")]));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.update?.tag).toBe("v2.1.0");
  });

  it("asks GitHub again on refresh, although the stored answer is fresh", async () => {
    store([release("v2.0.0")]);
    let answer;
    fetchMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);
    expect(result.current.update).toBeNull();

    await act(async () => { result.current.refresh(); });
    expect(result.current.loading).toBe(true);
    await act(async () => { answer(ok([release("v2.1.0"), release("v2.0.0")])); });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.update?.tag).toBe("v2.1.0");
    expect(tags(readUpdatesCache(window.localStorage).releases)).toEqual(["v2.1.0", "v2.0.0"]);
  });

  it("keeps the stored answer and says so when a refresh fails", async () => {
    store([release("v2.0.1")]);
    let fail;
    fetchMock.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);
    const checkedAt = result.current.checkedAt;

    await act(async () => { result.current.refresh(); });
    expect(result.current.loading).toBe(true);
    await act(async () => { fail(new TypeError("Failed to fetch")); });
    await settled(result);

    expect(result.current).toMatchObject({ loading: false, failed: true, update: { tag: "v2.0.1" }, checkedAt });
    expect(tags(result.current.releases)).toEqual(["v2.0.1"]);
  });

  it("stays quiet when a first check fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);

    expect(result.current).toMatchObject({ loading: false, failed: true, releases: [], update: null, checkedAt: null });
    expect(readUpdatesCache(window.localStorage)).toBeNull();
  });

  it("does not ask for a build that has no repository to ask, or when it is told to keep quiet", async () => {
    const noRepo = renderHook(() => useAppUpdates({ repo: "", currentVersion: "2.0.0" }));
    const disabled = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0", enabled: false }));
    await settled(noRepo.result);
    await settled(disabled.result);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(noRepo.result.current).toMatchObject({ loading: false, failed: false, releases: [] });
    expect(disabled.result.current).toMatchObject({ loading: false, failed: false, releases: [] });
  });

  it("judges the stored answer by a version that arrives later", async () => {
    store([release("v2.1.0"), release("v2.0.0")]);
    const { result, rerender } = renderHook(({ version }) => useAppUpdates({ repo: REPO, currentVersion: version }), {
      initialProps: { version: "" },
    });
    await settled(result);
    expect(result.current.update).toBeNull();

    rerender({ version: "2.0.0" });
    await settled(result);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.update?.tag).toBe("v2.1.0");
  });

  it("judges the answer by the version of the moment it lands", async () => {
    let answer;
    fetchMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { result, rerender } = renderHook(({ version }) => useAppUpdates({ repo: REPO, currentVersion: version }), {
      initialProps: { version: "" },
    });

    rerender({ version: "2.0.0" });
    await act(async () => { answer(ok([release("v2.1.0")])); });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.update?.tag).toBe("v2.1.0");
  });

  it("never offers a pre-release or a tag it cannot read", async () => {
    fetchMock.mockResolvedValue(ok([release("v3.0.0-beta", { prerelease: true }), release("nightly"), release("v2.0.0")]));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);

    expect(result.current.update).toBeNull();
    expect(tags(result.current.releases)).toEqual(["v3.0.0-beta", "nightly", "v2.0.0"]);
  });

  it("lists every version between the one running and the newest, newest first", async () => {
    fetchMock.mockResolvedValue(ok([release("v2.1.0"), release("v2.0.2"), release("v2.0.1"), release("v2.0.0"), release("v1.5.29-fork.1")]));
    const { result } = renderHook(() => useAppUpdates({ repo: REPO, currentVersion: "2.0.0" }));
    await settled(result);

    expect(tags(result.current.since)).toEqual(["v2.1.0", "v2.0.2", "v2.0.1"]);
    expect(result.current.update?.tag).toBe("v2.1.0");
  });
});
