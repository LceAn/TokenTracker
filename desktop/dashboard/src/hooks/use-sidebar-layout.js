import { useEffect, useState } from "react";

// Which arrangement of the sidebar this machine shows. The community edition
// lays it out its own way and starts on that; the layout the original project
// draws stays a choice away, for readers who prefer it. Either is chosen under
// Settings, Appearance, Sidebar. Like the sidebar's other choices it is per
// machine, lives in storage, and reaches every open window: the `storage`
// event never fires in the window that made a change, so a window event tells
// this window and the storage event the others.
export const COMMUNITY_LAYOUT = "community";
export const OFFICIAL_LAYOUT = "official";
export const SIDEBAR_LAYOUTS = [COMMUNITY_LAYOUT, OFFICIAL_LAYOUT];
const DEFAULT_LAYOUT = COMMUNITY_LAYOUT;
const STORAGE_KEY = "tt.sidebarLayout.v1";
const EVENT = "tt:sidebar-layout-changed";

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
