import { useCallback, useEffect, useState } from "react";
import { isLocalDashboardHost } from "../lib/host-mode";
import { postWithAuthRefresh } from "../lib/local-api-post";

const PRICING_CONFIG_PATH = "/functions/tokentracker-pricing-config";
const RATE_FIELDS = ["input", "output", "cache_read", "cache_write"];

// One rule as the page reads it: a tool and a model, and one of an alias, four
// rates, or a multiplier. `note` is the id the server found no price for, when
// the rule cannot change anything.
function normalizeRule(rule) {
  if (!rule || typeof rule !== "object") return null;
  const source = rule.source === "*" ? "*" : typeof rule.source === "string" && rule.source ? rule.source : null;
  if (!source || typeof rule.model !== "string" || !rule.model) return null;
  const base = {
    source,
    model: rule.model,
    note: typeof rule.note === "string" && rule.note ? rule.note : null,
  };
  if (typeof rule.alias === "string" && rule.alias) return { ...base, alias: rule.alias };
  if (typeof rule.multiplier === "number" && Number.isFinite(rule.multiplier)) {
    return { ...base, multiplier: rule.multiplier };
  }
  const rates = Object.fromEntries(RATE_FIELDS.map((field) => [field, Number(rule[field])]));
  return RATE_FIELDS.every((field) => Number.isFinite(rates[field]) && rates[field] >= 0)
    ? { ...base, ...rates }
    : null;
}

// What the server answers: the rules, the tools this device has usage for, and
// why the file was ignored if it was. Null for anything else: a public deploy
// has no local server, and an older one does not know the route.
function normalizeLoaded(data) {
  if (!data || typeof data !== "object" || data.ok !== true || !Array.isArray(data.rules)) return null;
  return {
    rules: data.rules.map(normalizeRule).filter(Boolean),
    sources: Array.isArray(data.sources)
      ? data.sources.filter((source) => typeof source === "string" && source)
      : [],
    fileError: typeof data.error === "string" && data.error ? data.error : null,
    fileErrorIndex: Number.isInteger(data.errorIndex) ? data.errorIndex : null,
  };
}

// What goes back to the server: the rule itself, without what the server
// only said about it.
function storable(rule) {
  return Object.fromEntries(Object.entries(rule).filter(([key]) => key !== "note"));
}

/**
 * The prices the user sets on the Model prices page, kept by the local server
 * in a file beside config.json.
 *
 * Only runs on a local dashboard host — a public deploy has no local server to
 * talk to, so nothing is asked for and `loaded` stays null. `add` and `remove`
 * send the whole list, which replaces the saved one; a save that is refused
 * comes back as `error`, holding the server's reason.
 */
export function usePricingRules({ active = true } = {}) {
  const [loaded, setLoaded] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  // What went wrong with the last save: the server's code and, when it names
  // one, the tool. An empty code is a save that did not reach the server.
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    if (!isLocalDashboardHost()) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    fetch(PRICING_CONFIG_PATH, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (res) => (res.ok ? normalizeLoaded(await res.json().catch(() => null)) : null))
      .then((next) => {
        if (cancelled) return;
        setLoaded(next);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const replace = useCallback(async (rules) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await postWithAuthRefresh(PRICING_CONFIG_PATH, { rules: rules.map(storable) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.ok !== true) {
        setError({
          code: data && typeof data.error === "string" ? data.error : "",
          source: data && typeof data.source === "string" ? data.source : null,
        });
        return false;
      }
      const next = normalizeLoaded(data);
      if (next) setLoaded(next);
      setSaved(true);
      return true;
    } catch {
      setError({ code: "", source: null });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback(async (rule) => replace([...(loaded?.rules || []), rule]), [replace, loaded]);
  // A rule is told apart by its tool and model: the server keeps one per pair.
  const remove = useCallback(
    async (rule) => replace((loaded?.rules || []).filter(
      (savedRule) => savedRule.source !== rule.source || savedRule.model !== rule.model,
    )),
    [replace, loaded],
  );

  return { loading, loaded, busy, error, saved, add, remove };
}
