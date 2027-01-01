import { useEffect, useState } from "react";

// Device-specific navigation stays independent of theme and desktop style.
// Retain all previous IDs for clients that switch between releases.
export const COMMUNITY_LAYOUT = "community";
export const COMMUNITY_V1_LAYOUT = "community-v1";
export const OFFICIAL_LAYOUT = "official";
export const RAIL_LAYOUT = "rail";
export const FOCUS_LAYOUT = "focus";
export const GRID_LAYOUT = "grid";
export const SIDEBAR_LAYOUTS = [
  COMMUNITY_LAYOUT, COMMUNITY_V1_LAYOUT, OFFICIAL_LAYOUT, RAIL_LAYOUT, FOCUS_LAYOUT, GRID_LAYOUT,
];
const DEFAULT_LAYOUT = COMMUNITY_LAYOUT;
const STORAGE_KEY = "tt.sidebarLayout.v1";
const EVENT = "tt:sidebar-layout-changed";

export function isCommunityLayout(layout) {
  return layout !== OFFICIAL_LAYOUT && SIDEBAR_LAYOUTS.includes(layout);
}

// The layout named, or the community edition's when the value is anything
// else: nothing stored, a value a later version stopped knowing, unreadable.
export function normalizeSidebarLayout(value) {
  return SIDEBAR_LAYOUTS.includes(value) ? value : DEFAULT_LAYOUT;
}

export function readSidebarLayout() {
  if (typeof window === "undefined") return DEFAULT_LAYOUT;
  try {
    return normalizeSidebarLayout(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function setSidebarLayout(layout) {
  if (typeof window === "undefined") return;
  const next = normalizeSidebarLayout(layout);
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage may be unavailable; the event below still updates this window.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
}

export function useSidebarLayout() {
  const [layout, setLayout] = useState(readSidebarLayout);

  useEffect(() => {
    const onLocal = (event) => setLayout(normalizeSidebarLayout(event.detail));
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) setLayout(readSidebarLayout());
    };
    window.addEventListener(EVENT, onLocal);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, onLocal);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return [layout, setSidebarLayout];
}
