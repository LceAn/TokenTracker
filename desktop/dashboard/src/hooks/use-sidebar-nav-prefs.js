import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  dropSidebarNavItem,
  mergeSidebarNavPrefs,
  sameSidebarNavPrefs,
  setSidebarNavItemHidden,
  shiftSidebarNavItem,
} from "../lib/sidebar-nav.js";

// Which pages the sidebar lists and in what order, as chosen under Settings →
// Appearance → Sidebar. The choice is per machine and lives in storage, like
// the order of the limit providers, so it survives a reload. The sidebar is
// on screen beside the page that edits it, and the `storage` event never
// fires in the window that made a change, so a window event tells every list
// in this window, and the storage event the other windows.
const STORAGE_KEY = "tt.sidebarNav.v1";
const EVENT = "tt:sidebar-nav-changed";

function readStored() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStored(prefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable; the sidebar follows this window's event all the same.
  }
}

/** The stored choice laid over the pages a build has: the default arrangement when nothing is stored or what is cannot be read. */
export function readSidebarNavPrefs(defaultGroups) {
  return mergeSidebarNavPrefs(readStored(), defaultGroups);
}

/**
 * The sidebar's choice of pages, with the ways to change it.
 *
 * @param {Array<{id, label, items: Array<{id}>}>} defaultGroups - the pages a
 *   build has, from `getNavGroups()`; a fresh array each render is fine.
 * @param {{omit?: Set<string>}} [options] - `omit` names pages that stand
 *   elsewhere than in the list (see lib/sidebar-account-menu.js): the arrows
 *   step over them. A constant, so the callbacks keep their identity.
 * @returns {{prefs: object, modified: boolean, dropItem: Function, shiftItem: Function,
 *   setHidden: Function, reset: Function}}
 *   `modified` says whether the choice differs from the default arrangement.
 */
export function useSidebarNavPrefs(defaultGroups, { omit } = {}) {
  // The pages of this build, for callbacks that outlive a render.
  const defaultsRef = useRef(defaultGroups);
  defaultsRef.current = defaultGroups;
  const prefsRef = useRef(null);

  const [prefs, setPrefs] = useState(() => mergeSidebarNavPrefs(readStored(), defaultGroups));
  prefsRef.current = prefs;

  // Pages come and go between versions. What is stored was laid over the pages
  // this build has above; keep that, so nothing stale is carried along.
  const shape = JSON.stringify(defaultGroups.map((group) => [group.id, group.items.map((item) => item.id)]));
  useEffect(() => {
    const stored = readStored();
    if (stored && JSON.stringify(stored) !== JSON.stringify(prefsRef.current)) {
      writeStored(prefsRef.current);
    }
  }, [shape]);

  useEffect(() => {
    const reread = () => setPrefs(readSidebarNavPrefs(defaultsRef.current));
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) reread();
    };
    window.addEventListener(EVENT, reread);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, reread);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const edit = useCallback((change) => {
    const current = prefsRef.current;
    const next = mergeSidebarNavPrefs(change(current), defaultsRef.current);
    if (sameSidebarNavPrefs(next, current)) return;
    prefsRef.current = next;
    setPrefs(next);
    writeStored(next);
    window.dispatchEvent(new CustomEvent(EVENT));
  }, []);

  // `overId` is the page the dragged one was dropped on, or a group target (see lib/sidebar-nav.js).
  const dropItem = useCallback((activeId, overId) => edit((current) => dropSidebarNavItem(current, activeId, overId)), [edit]);
  const shiftItem = useCallback((itemId, step) => edit((current) => shiftSidebarNavItem(current, itemId, step, omit)), [edit, omit]);
  const setHidden = useCallback((itemId, hidden) => edit((current) => setSidebarNavItemHidden(current, itemId, hidden)), [edit]);
  const reset = useCallback(() => edit(() => null), [edit]);

  // Compared by what it says, not by the array it came in: the pages are a
  // fresh array whenever they are asked for.
  const defaults = useMemo(() => mergeSidebarNavPrefs(null, defaultGroups), [shape]);
  return { prefs, modified: !sameSidebarNavPrefs(prefs, defaults), dropItem, shiftItem, setHidden, reset };
}
