import { useEffect, useRef, useState } from "react";
import { FORK_OWNER, FORK_PULLS_HISTORY, UPSTREAM_PULLS_REPO } from "../lib/fork-pulls";

// Every pull request this fork opened on the original project. The list comes
// from GitHub's search endpoint, which lets an anonymous caller ask only ten
// times a minute, so an answer is kept for six hours and asked for again only
// once it is older than that; when GitHub cannot be reached the list written
// down in lib/fork-pulls.js is what the page shows, and the page says so.

const CACHE_KEY = "tokentracker_fork_pulls_v1";
export const FORK_PULLS_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10000;

function storageOrNull(storage) {
  if (storage) return storage;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeForkPull(pull) {
  const number = Number(pull?.number);
  if (!Number.isInteger(number) || number <= 0) return null;
  const title = typeof pull?.title === "string" ? pull.title : "";
  if (!title) return null;
  const page = pull?.html_url ?? pull?.url ?? "";
  const merged = pull?.merged_at || pull?.pull_request?.merged_at || pull?.state === "merged";
  const state = merged ? "merged" : pull?.state === "closed" ? "closed" : "open";
  const createdAt = typeof pull?.created_at === "string" ? pull.created_at : pull?.createdAt || "";
  return {
    number,
    title,
    state,
    createdAt,
    url: typeof page === "string" && /^https:\/\//.test(page)
      ? page
      : `https://github.com/${UPSTREAM_PULLS_REPO}/pull/${number}`,
  };
}

export function readForkPullsCache(storage, now = Date.now()) {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const cached = JSON.parse(store.getItem(CACHE_KEY));
    if (!cached || !Number.isFinite(cached.fetchedAt) || !Array.isArray(cached.pulls)) return null;
    if (now - cached.fetchedAt > FORK_PULLS_MAX_AGE_MS) return null;
    const pulls = cached.pulls.map(normalizeForkPull).filter(Boolean);
    return pulls.length ? { fetchedAt: cached.fetchedAt, pulls } : null;
  } catch {
    return null;
  }
}

function writeCache(storage, cache) {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    store.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Full or unavailable storage simply means asking again next time.
  }
}

// The repository's own pull list only reaches back a hundred entries, which
// hid most of this fork's older requests. Search is the endpoint that answers
// "everything by this author, anywhere in the history".
function searchUrl(page) {
  const query = `repo:${UPSTREAM_PULLS_REPO} is:pr author:${FORK_OWNER}`;
  return `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=100&sort=created&order=desc&page=${page}`;
}

async function fetchPulls(fetchImpl) {
  const pulls = [];
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetchImpl(searchUrl(page), {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const data = await response.json();
    const items = data?.items;
    if (!Array.isArray(items)) throw new Error("GitHub answered with something other than a list");
    pulls.push(...items.map(normalizeForkPull).filter(Boolean));
    if (items.length < 100) break;
  }
  return pulls.sort((a, b) => b.number - a.number);
}

/**
 * The fork's pull requests, newest first. `status` is idle, loading, ready or
 * offline; `source` says whether the list came from GitHub now, from storage,
 * or from the list written into the build.
 */
export function useForkPulls({ enabled = true, storage = null, fetchImpl = fetch } = {}) {
  // Read through a ref: the identity of the storage object must not decide
  // whether a request runs again.
  const store = useRef(storage);
  const [state, setState] = useState(() => {
    const cached = readForkPullsCache(store.current);
    return cached
      ? { status: "ready", source: "cache", pulls: cached.pulls, checkedAt: cached.fetchedAt }
      : { status: "idle", source: "none", pulls: FORK_PULLS_HISTORY, checkedAt: 0 };
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    // A stored answer less than six hours old stands: asking again would
    // spend one of the few anonymous calls on the same list.
    const cached = readForkPullsCache(store.current);
    if (cached) {
      setState({ status: "ready", source: "cache", pulls: cached.pulls, checkedAt: cached.fetchedAt });
      return undefined;
    }
    setState((current) => ({ ...current, status: "loading" }));
    fetchPulls(fetchImpl)
      .then((pulls) => {
        if (cancelled) return;
        const fetchedAt = Date.now();
        writeCache(store.current, { fetchedAt, pulls });
        setState({ status: "ready", source: "live", pulls, checkedAt: fetchedAt });
      })
      .catch(() => {
        if (cancelled) return;
        setState((current) => ({
          ...current,
          status: current.source === "cache" ? "ready" : "offline",
          source: current.source === "cache" ? "cache" : "builtin",
          pulls: current.pulls.length ? current.pulls : FORK_PULLS_HISTORY,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, fetchImpl]);

  return state;
}
