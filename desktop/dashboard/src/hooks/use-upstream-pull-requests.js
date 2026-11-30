import { useCallback, useEffect, useRef, useState } from "react";

// The state of this fork's pull requests on the original project's
// repository. GitHub lets an anonymous client sixty requests an hour, so the
// answer is kept for six hours in storage. When GitHub cannot be reached the
// feature list carries the state each request had when it was written, and
// that is what the guide shows.
const CACHE_KEY = "tokentracker_upstream_pulls_v1";
export const PULLS_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10000;

// What the guide needs from a pull request, and nothing else. Reads one as
// GitHub sends it and also one already in this shape, so a stored answer can
// be read back through it.
export function normalizePullRequest(pull) {
  const number = Number(pull?.number);
  if (!Number.isInteger(number) || number <= 0) return null;
  const page = pull?.html_url ?? pull?.url ?? "";
  return {
    number,
    state: pull.merged_at ? "merged" : pull.state === "closed" ? "closed" : "open",
    url: typeof page === "string" && /^https:\/\//.test(page) ? page : "",
    title: typeof pull?.title === "string" ? pull.title : "",
  };
}

export function readPullsCache(storage, now = Date.now()) {
  try {
    const cached = JSON.parse(storage.getItem(CACHE_KEY));
    if (!cached || !Number.isFinite(cached.fetchedAt) || !Array.isArray(cached.pulls)) return null;
    if (now - cached.fetchedAt > PULLS_MAX_AGE_MS) return null;
    return { fetchedAt: cached.fetchedAt, pulls: cached.pulls.map(normalizePullRequest).filter(Boolean) };
  } catch {
    return null;
  }
}

export function writePullsCache(cache, storage) {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage may be full or unavailable; the next visit simply asks again.
  }
}

async function requestJson(url, fetchImpl, signal) {
  const response = await fetchImpl(url, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

// The newest hundred pull requests of any state, ours or anyone's. The fork's
// are few and recent, so this usually holds all of them in one request.
async function fetchRecentPulls({ repo, fetchImpl, signal }) {
  const data = await requestJson(
    `https://api.github.com/repos/${repo}/pulls?state=all&per_page=100&sort=created&direction=desc`,
    fetchImpl,
    signal,
  );
  if (!Array.isArray(data)) throw new Error("GitHub answered with something other than a list of pull requests");
  return data;
}

/**
 * The pull requests with the given numbers, as far as GitHub answers. One
 * request lists the newest; whatever that leaves out is asked for one by one,
 * and a request that fails leaves its number out rather than failing the rest.
 */
export async function fetchPullRequests({ repo, numbers, fetchImpl = fetch, signal }) {
  const wanted = new Set((numbers || []).map(Number).filter((number) => Number.isInteger(number) && number > 0));
  if (wanted.size === 0) return [];
  const found = new Map();
  const take = (pull) => {
    const one = normalizePullRequest(pull);
    if (one && wanted.has(one.number) && !found.has(one.number)) found.set(one.number, one);
  };
  (await fetchRecentPulls({ repo, fetchImpl, signal })).forEach(take);
  for (const number of wanted) {
    if (found.has(number)) continue;
    try {
      take(await requestJson(`https://api.github.com/repos/${repo}/pulls/${number}`, fetchImpl, signal));
    } catch {
      // Left out: the guide falls back to the recorded state for this one.
    }
  }
  return [...found.values()].sort((a, b) => a.number - b.number);
}

const IDLE = { status: "idle", source: "none", checkedAt: null, pulls: [], byNumber: new Map() };

const answer = (status, source, checkedAt, pulls) => ({
  status,
  source,
  checkedAt,
  pulls,
  byNumber: new Map(pulls.map((pull) => [pull.number, pull])),
});

/**
 * `byNumber` maps a pull request number to its state; a number it lacks is one
 * GitHub did not answer for. `status` is "idle", "loading", "ready" or
 * "error"; `source` says whether a ready answer came from GitHub now ("live")
 * or from storage ("cache"). A stored answer less than six hours old is used
 * without asking; `enabled` false keeps the hook quiet.
 */
export function useUpstreamPullRequests({ repo, numbers, enabled = true } = {}) {
  const [state, setState] = useState(IDLE);
  const alive = useRef(true);
  const key = (numbers || []).join(",");

  const load = useCallback(async () => {
    const storage = typeof window !== "undefined" ? window.localStorage : null;
    const cached = storage ? readPullsCache(storage) : null;
    if (cached) {
      setState(answer("ready", "cache", cached.fetchedAt, cached.pulls));
      return;
    }
    if (!enabled || !repo || !key) return;
    setState((previous) => ({ ...previous, status: "loading" }));
    try {
      const pulls = await fetchPullRequests({ repo, numbers: key.split(",").map(Number) });
      const checkedAt = Date.now();
      if (storage) writePullsCache({ fetchedAt: checkedAt, pulls }, storage);
      if (alive.current) setState(answer("ready", "live", checkedAt, pulls));
    } catch {
      // Quietly: the guide shows the recorded states.
      if (alive.current) setState((previous) => ({ ...previous, status: "error", source: "none" }));
    }
  }, [repo, key, enabled]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  return state;
}
