import { useEffect, useState } from "react";

// Which arrangement of the sidebar this machine shows. The community edition
// lays it out its own way and starts on that; the arrangement it had before
// (2.2.2 to 2.2.4, the other way up) and the layout the original project
// draws stay a choice away, for readers who prefer either. One is chosen
// under Settings, Appearance, Sidebar. Like the sidebar's other choices it is
// per machine, lives in storage, and reaches every open window: the `storage`
// event never fires in the window that made a change, so a window event tells
// this window and the storage event the others.
//
// The two community layouts are arranged as mirror images of each other. V2
// has the brand, the star and, while there is an update, a round green button
// at the top, with the account, the collapse control and the theme switch at
// the bottom. V1 has the account and the collapse control at the top, and the
// brand, the star, an update naming its version and the theme switch at the
// bottom. Both keep the account's own pages in the account's menu.
export const COMMUNITY_LAYOUT = "community";
export const COMMUNITY_V1_LAYOUT = "community-v1";
export const OFFICIAL_LAYOUT = "official";
export const SIDEBAR_LAYOUTS = [COMMUNITY_LAYOUT, COMMUNITY_V1_LAYOUT, OFFICIAL_LAYOUT];
const DEFAULT_LAYOUT = COMMUNITY_LAYOUT;
const STORAGE_KEY = "tt.sidebarLayout.v1";
const EVENT = "tt:sidebar-layout-changed";

// Whether a layout is one of the community edition's two, as against the
// original project's: the brand, the account's menu and the bottom row are
// theirs in common.
export function isCommunityLayout(layout) {
  return layout === COMMUNITY_LAYOUT || layout === COMMUNITY_V1_LAYOUT;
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
