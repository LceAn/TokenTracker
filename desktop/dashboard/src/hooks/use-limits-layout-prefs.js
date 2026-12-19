// This fork: how the Limits page's board is laid out — grid or one column,
// standard or compact, in what order, and whether providers that are not
// connected are left out. Kept apart from upstream's display preferences
// (use-limits-display-prefs), whose saved snapshot the macOS menu bar app
// reads: a key of this fork's own changes nothing there.
import { useCallback, useEffect, useState } from "react";

export const LIMITS_LAYOUT_STORAGE_KEY = "tt.limits.layout.v1";

export const LIMITS_LAYOUTS = Object.freeze({ GRID: "grid", LIST: "list" });
export const LIMITS_DENSITIES = Object.freeze({ STANDARD: "standard", COMPACT: "compact" });

export const DEFAULT_LIMITS_LAYOUT = Object.freeze({
  layout: LIMITS_LAYOUTS.GRID,
  density: LIMITS_DENSITIES.STANDARD,
  sort: "order",
  hideUnconnected: true,
});

const LAYOUTS = new Set(Object.values(LIMITS_LAYOUTS));
const DENSITIES = new Set(Object.values(LIMITS_DENSITIES));
const SORTS = new Set(["order", "urgent", "name"]);

/** The preference with anything unknown put back to its default. */
export function normalizeLimitsLayout(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    layout: LAYOUTS.has(source.layout) ? source.layout : DEFAULT_LIMITS_LAYOUT.layout,
    density: DENSITIES.has(source.density) ? source.density : DEFAULT_LIMITS_LAYOUT.density,
    sort: SORTS.has(source.sort) ? source.sort : DEFAULT_LIMITS_LAYOUT.sort,
    hideUnconnected: typeof source.hideUnconnected === "boolean"
      ? source.hideUnconnected
      : DEFAULT_LIMITS_LAYOUT.hideUnconnected,
  };
}

export function readLimitsLayout() {
  if (typeof window === "undefined") return { ...DEFAULT_LIMITS_LAYOUT };
  try {
    return normalizeLimitsLayout(JSON.parse(window.localStorage?.getItem(LIMITS_LAYOUT_STORAGE_KEY) || "null"));
  } catch (_error) {
    // localStorage can be unavailable in private or locked-down browser contexts.
    return { ...DEFAULT_LIMITS_LAYOUT };
  }
}

function writeLimitsLayout(prefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(LIMITS_LAYOUT_STORAGE_KEY, JSON.stringify(prefs));
  } catch (_error) {
    // The choice still holds for this page when it cannot be saved.
  }
}

export function useLimitsLayoutPrefs() {
  const [prefs, setPrefs] = useState(readLimitsLayout);

  // Another window of the same dashboard changes the layout here too.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onStorage = (event) => {
      if (event.key !== null && event.key !== LIMITS_LAYOUT_STORAGE_KEY) return;
      setPrefs(readLimitsLayout());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((patch) => {
    setPrefs((prev) => {
      const next = normalizeLimitsLayout({ ...prev, ...patch });
      writeLimitsLayout(next);
      return next;
    });
  }, []);

  return {
    ...prefs,
    setLayout: useCallback((layout) => update({ layout }), [update]),
    setDensity: useCallback((density) => update({ density }), [update]),
    setSort: useCallback((sort) => update({ sort }), [update]),
    setHideUnconnected: useCallback((hideUnconnected) => update({ hideUnconnected }), [update]),
  };
}
