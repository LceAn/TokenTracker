import { useCallback, useEffect, useState } from "react";
import { isLocalDashboardHost } from "../lib/host-mode";

const INSTANCE_CONFIG_PATH = "/functions/tokentracker-instance-config";
const INSTANCE_TEST_PATH = "/functions/tokentracker-instance-test";
const INSTANCE_SIGNUP_PATH = "/functions/tokentracker-instance-signup";

const DEFAULT_CONFIG = {
  baseUrl: "",
  officialUrl: "",
  custom: false,
  preset: null,
  presets: [],
  dashboardUrl: "",
  anonKeySet: false,
  configurationError: null,
};

function normalizePreset(entry) {
  if (!entry || typeof entry.id !== "string" || !entry.id) return null;
  if (typeof entry.baseUrl !== "string" || !entry.baseUrl) return null;
  return {
    id: entry.id,
    baseUrl: entry.baseUrl,
    dashboardUrl: typeof entry.dashboardUrl === "string" ? entry.dashboardUrl : entry.baseUrl,
  };
}

function normalizeLoaded(data) {
  // An invalid persisted URL yields an empty baseUrl plus a configurationError
  // descriptor; that state must still surface so the card can offer repair
  // controls instead of hiding itself.
  if (!data || typeof data.baseUrl !== "string") return null;
  if (!data.baseUrl && !data.officialUrl && !data.configurationError) return null;
  return {
    baseUrl: data.baseUrl,
    officialUrl: typeof data.officialUrl === "string" ? data.officialUrl : "",
    custom: data.custom === true,
    preset: typeof data.preset === "string" && data.preset ? data.preset : null,
    presets: Array.isArray(data.presets) ? data.presets.map(normalizePreset).filter(Boolean) : [],
    dashboardUrl: typeof data.dashboardUrl === "string" ? data.dashboardUrl : "",
    anonKeySet: data.anonKeySet === true,
    configurationError:
      typeof data.configurationError === "string" && data.configurationError
        ? data.configurationError
        : null,
  };
}

async function authHeaders() {
  const { getLocalApiAuthHeaders } = await import("../lib/local-api-auth");
  return getLocalApiAuthHeaders();
}

async function postWithAuthRefresh(path, payload) {
  const { getLocalApiAuthHeaders, clearLocalApiAuthToken } = await import("../lib/local-api-auth");
  let headers = await getLocalApiAuthHeaders();
  let res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  if (res.status === 401) {
    // A restarted CLI (or an instance switch on older builds) invalidates the
    // cached local-auth token. Re-fetch it once instead of failing the call.
    clearLocalApiAuthToken();
    headers = await getLocalApiAuthHeaders();
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      cache: "no-store",
      body: JSON.stringify(payload),
    });
  }
  return res;
}

/**
 * Read and save the cloud instance target (official cloud vs self-hosted
 * InsForge deployment) on the local dashboard server.
 *
 * Only runs on a local dashboard host — a public deploy has no local server to
 * talk to, so `available` stays false and no request is made. Saving rewrites
 * config.json server-side; the caller is responsible for reloading the page so
 * the freshly injected runtime config takes over the SDK client.
 */
export function useInstanceSettings() {
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  useEffect(() => {
    if (!isLocalDashboardHost()) {
      setAvailable(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(INSTANCE_CONFIG_PATH, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) {
            setAvailable(false);
            setLoading(false);
          }
          return;
        }
        const loaded = normalizeLoaded(await res.json().catch(() => null));
        if (cancelled) return;
        if (!loaded) {
          setAvailable(false);
          setLoading(false);
          return;
        }
        setConfig(loaded);
        setAvailable(true);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setAvailable(false);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(async (next) => {
    // A preset goes by name only: the local server holds its address, its key
    // and the address of its web dashboard, and ignores anything else sent.
    const payload = next.preset
      ? { preset: next.preset }
      : { baseUrl: next.baseUrl, anonKey: next.anonKey || "", ...(next.dashboardUrl ? { dashboardUrl: next.dashboardUrl } : {}) };
    const res = await postWithAuthRefresh(INSTANCE_CONFIG_PATH, payload);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) {
      throw new Error(
        (data && typeof data.error === "string" && data.error) || `HTTP ${res.status}`,
      );
    }
    const loaded = normalizeLoaded(data);
    if (loaded) setConfig(loaded);
    return loaded || data;
  }, []);

  /**
   * Probe a candidate server address server-side (avoids CORS: self-hosted
   * instances rarely allow the dashboard origin). Any HTTP response counts as
   * reachable; only network-level failures do not.
   */
  const test = useCallback(async (baseUrl) => {
    const res = await postWithAuthRefresh(INSTANCE_TEST_PATH, { baseUrl });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) {
      throw new Error(
        (data && typeof data.error === "string" && data.error) || `HTTP ${res.status}`,
      );
    }
    return { reachable: data.reachable === true, status: data.status ?? null, error: data.error || null };
  }, []);

  /**
   * Open an email/password account on an instance, ahead of switching to it.
   * The local server makes the request — this page's client belongs to the
   * instance it is on — and answers with whether the account waits for an
   * email verification, nothing else. The password is sent once and not kept.
   * `target` is either `{ preset }` or `{ baseUrl, anonKey }`.
   */
  const createAccount = useCallback(async (target, { email, password, name }) => {
    const payload = target.preset
      ? { preset: target.preset }
      : { baseUrl: target.baseUrl, anonKey: target.anonKey };
    const res = await postWithAuthRefresh(INSTANCE_SIGNUP_PATH, {
      ...payload,
      email,
      password,
      ...(name ? { name } : {}),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) {
      const error = new Error(
        (data && typeof data.error === "string" && data.error) || `HTTP ${res.status}`,
      );
      // The instance's own explanation, when it gave one.
      error.detail = data && typeof data.message === "string" ? data.message : null;
      throw error;
    }
    return { verification: data.verification === true };
  }, []);

  return { available, loading, config, save, test, createAccount };
}
