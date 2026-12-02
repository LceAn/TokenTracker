import { useCallback, useEffect, useRef, useState } from "react";
import { changelogReleases, mergeReleases, releasesSince } from "../lib/changelog";
import { hasUpdate } from "../lib/release-version";

// The releases of the repository this build comes from, and whether one of
// them is newer than the version running. Two sources, read as one list: the
// changelog that came with the build (every release, offline) and GitHub's
// live list (what is new since the build). GitHub lets an anonymous client
// sixty requests an hour, so its answer is kept for six hours in storage and
// a failed check falls back to it without a word.
const CACHE_KEY = "tokentracker_app_updates_v1";
export const UPDATES_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const PAGE_SIZE = 10;
const REQUEST_TIMEOUT_MS = 10000;

// What the dialog needs from a release, and nothing else. Reads a release as
// GitHub sends it and also one already in this shape, so a stored answer can
// be read back through it.
export function normalizeRelease(release) {
  const tag = String(release?.tag_name ?? release?.tag ?? "").trim();
  if (!tag) return null;
  const name = release?.name ?? "";
  const publishedAt = release?.published_at ?? release?.publishedAt ?? "";
  const htmlUrl = release?.html_url ?? release?.htmlUrl ?? "";
  return {
    tag,
    name: typeof name === "string" ? name.trim() : "",
    publishedAt: typeof publishedAt === "string" ? publishedAt : "",
    htmlUrl: typeof htmlUrl === "string" && /^https:\/\//.test(htmlUrl) ? htmlUrl : "",
    body: typeof release?.body === "string" ? release.body : "",
    prerelease: release?.prerelease === true,
    draft: release?.draft === true,
  };
}

// The first published release newer than the running version. Drafts and
// pre-releases are passed over: an update prompt is for a release proper.
export function findUpdate(releases, currentVersion) {
  if (!currentVersion) return null;
  return (releases || []).find((release) => !release.draft && !release.prerelease && hasUpdate(currentVersion, release.tag)) || null;
}

// One list out of what GitHub said and what the build carries.
export function combineReleases(liveReleases) {
  return mergeReleases(changelogReleases(), liveReleases || []);
}

export function readUpdatesCache(storage, now = Date.now()) {
  try {
    const cached = JSON.parse(storage.getItem(CACHE_KEY));
    if (!cached || !Number.isFinite(cached.fetchedAt) || !Array.isArray(cached.releases)) return null;
    if (now - cached.fetchedAt > UPDATES_MAX_AGE_MS) return null;
    return { fetchedAt: cached.fetchedAt, releases: cached.releases.map(normalizeRelease).filter(Boolean) };
  } catch {
    return null;
  }
}

export function writeUpdatesCache(cache, storage) {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage may be full or unavailable; the next check simply asks again.
  }
}

export async function fetchReleases({ repo, fetchImpl = fetch, signal }) {
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=${PAGE_SIZE}`, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("GitHub answered with something other than a list of releases");
  return data.map(normalizeRelease).filter(Boolean);
}

// With nothing from GitHub yet, the changelog is the list.
const IDLE = { loading: false, failed: false, checkedAt: null, releases: combineReleases([]), update: null, since: [] };

/**
 * The releases of `repo` and the first one newer than `currentVersion`.
 *
 * Reads the stored answer at once when it is less than six hours old, and
 * otherwise asks GitHub once per mount. `refresh()` asks again whatever is
 * stored; while it runs `loading` is true, and if it fails `failed` is true
 * and the previous answer stays. `enabled` false keeps the hook quiet, for a
 * build that has no repository to ask.
 *
 * `releases` merges GitHub's answer with the changelog the build carries,
 * so it holds every release even offline; `since` is the part of it newer
 * than the version running, newest first.
 */
export function useAppUpdates({ repo, currentVersion, enabled = true } = {}) {
  const [state, setState] = useState(IDLE);
  const inflight = useRef(null);
  const alive = useRef(true);
  // Read at answer time: the native app's version can arrive while the
  // first request is still out, and the answer must be judged by it.
  const version = useRef(currentVersion);
  version.current = currentVersion;
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async (force) => {
    const storage = typeof window !== "undefined" ? window.localStorage : null;
    const cached = storage ? readUpdatesCache(storage) : null;
    const fromLive = (fetchedAt, liveReleases) => {
      const releases = combineReleases(liveReleases);
      return { loading: false, failed: false, checkedAt: fetchedAt, releases, update: findUpdate(releases, version.current), since: releasesSince(releases, version.current) };
    };
    if (cached && !force) {
      setState(fromLive(cached.fetchedAt, cached.releases));
      return;
    }
    if (!enabled || !repo) {
      if (cached) setState(fromLive(cached.fetchedAt, cached.releases));
      return;
    }
    if (inflight.current) return inflight.current;
    setState((previous) => ({ ...previous, loading: true }));
    const request = (async () => {
      try {
        const releases = await fetchReleases({ repo });
        if (storage) writeUpdatesCache({ fetchedAt: Date.now(), releases }, storage);
        if (alive.current) setState(fromLive(Date.now(), releases));
      } catch {
        // Quietly: a dashboard that could not check for updates is not news.
        if (alive.current) setState((previous) => ({ ...previous, loading: false, failed: true }));
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = request;
    return request;
  }, [repo, enabled]);

  useEffect(() => {
    alive.current = true;
    load(false);
    // Also when the version changes: the stored answer is judged by it.
  }, [load, currentVersion]);

  const refresh = useCallback(() => load(true), [load]);
  return { ...state, refresh, currentVersion: currentVersion || "" };
}
