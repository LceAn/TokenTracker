import { useCallback, useEffect, useState } from "react";
import { isLocalDashboardHost } from "../lib/host-mode";

const WSL_PROBE_PATH = "/functions/tokentracker-wsl-probe";
// Hours between two confirmations of the WSL distro list; -1 is only on request.
export const WSL_PROBE_INTERVALS = [-1, 0, 6, 24, 168];
// The copy key that names each interval.
export const WSL_INTERVAL_LABELS = { "-1": "manual", 0: "every_start", 6: "hours6", 24: "day", 168: "week" };

// How often to look again while a check that started elsewhere is still running.
const REFRESH_POLL_MS = 2000;

function normalizeLoaded(data) {
  if (!data || typeof data !== "object" || data.supported !== true) return null;
  const distros = Array.isArray(data.distros) ? data.distros : [];
  return {
    enabled: data.enabled === true,
    mode: typeof data.mode === "string" ? data.mode : null,
    intervalHours: WSL_PROBE_INTERVALS.includes(data.intervalHours) ? data.intervalHours : 24,
    probedAt: typeof data.probedAt === "string" ? data.probedAt : null,
    refreshing: data.refreshing === true,
    error: typeof data.error === "string" && data.error ? data.error : null,
    distros: distros
      .filter((distro) => distro && typeof distro.name === "string")
      .map((distro) => ({
        name: distro.name,
        isDefault: distro.isDefault === true,
        state: distro.state === "running" || distro.state === "stopped" ? distro.state : null,
        user: typeof distro.user === "string" ? distro.user : "",
        skipped: distro.skipped === true,
      })),
  };
}

async function readProbe() {
  const res = await fetch(WSL_PROBE_PATH, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return normalizeLoaded(await res.json().catch(() => null));
}

async function authHeaders() {
  const { getLocalApiAuthHeaders } = await import("../lib/local-api-auth");
  return getLocalApiAuthHeaders();
}

async function sendProbe(body) {
  const headers = await authHeaders();
  const res = await fetch(WSL_PROBE_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok !== true) {
    throw new Error(data && typeof data.error === "string" ? data.error : `HTTP ${res.status}`);
  }
  return normalizeLoaded(data);
}

/**
 * The WSL side of the data sources (settings → 数据): whether WSL is looked in
 * at all, when the distro list was last confirmed, and each distro with its
 * state and user.
 *
 * Only runs on a local dashboard host — on a public deploy there is no local
 * server to talk to, so no request is made at all. `state` stays null until a
 * GET succeeds and says the machine has WSL to look in (Windows); a failure to
 * read is silent. `refresh` is the button: it asks every distro for its user,
 * which wakes the stopped ones, so it can take a while. `configure` saves the
 * switch and the interval.
 */
export function useWslProbe() {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLocalDashboardHost()) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    readProbe()
      .then((loaded) => {
        if (cancelled) return;
        setState(loaded);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A check that started elsewhere (an earlier click, the server start) is
  // followed until it is done, so the list on screen ends up the new one.
  const refreshing = Boolean(state?.refreshing);
  useEffect(() => {
    if (!refreshing || busy || !isLocalDashboardHost()) return undefined;
    let cancelled = false;
    const timer = setInterval(() => {
      readProbe()
        .then((loaded) => {
          if (!cancelled && loaded) setState(loaded);
        })
        .catch(() => {});
    }, REFRESH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [refreshing, busy]);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setState(await sendProbe({ action: "refresh" }));
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const configure = useCallback(async (policy) => {
    setBusy(true);
    setError("");
    try {
      setState(await sendProbe({ action: "configure", ...policy }));
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  return { loading, state, busy, error, refresh, configure };
}
