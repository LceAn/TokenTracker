import { useSyncExternalStore } from "react";

// Device preferences stay independent of portable theme files.
const KEY = "tt.interfaceStyle.v1";
const CHANGED = "tt:interface-style";
let transient;

function read() {
  if (transient != null) return transient;
  try {
    return window.localStorage.getItem(KEY) === "material";
  } catch {
    return false;
  }
}

function subscribe(notify) {
  const onStorage = (event) => {
    if (event.key !== KEY && event.key !== null) return;
    transient = undefined;
    notify();
  };
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useMaterialDesktop() {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function setMaterialDesktop(enabled) {
  try {
    if (enabled) window.localStorage.setItem(KEY, "material");
    else window.localStorage.removeItem(KEY);
    transient = undefined;
  } catch {
    // Keep newly opened pages in this window consistent in private mode.
    transient = enabled;
  }
  window.dispatchEvent(new Event(CHANGED));
}

// When selecting built-in colors, optionally retain the current surface recipe.
const RETAIN_KEY = "tt.keepSurface.v1";
function readRetain() {
  try {
    return localStorage.getItem(RETAIN_KEY) === "1";
  } catch {
    return false;
  }
}
function subscribeRetain(notify) {
  window.addEventListener(RETAIN_KEY, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(RETAIN_KEY, notify);
    window.removeEventListener("storage", notify);
  };
}
export function useKeepSurface() {
  const retain = useSyncExternalStore(subscribeRetain, readRetain, () => false);
  return [retain, (value) => {
    try {
      localStorage.setItem(RETAIN_KEY, value ? "1" : "0");
      window.dispatchEvent(new Event(RETAIN_KEY));
    } catch { /* no local storage */ }
  }];
}
