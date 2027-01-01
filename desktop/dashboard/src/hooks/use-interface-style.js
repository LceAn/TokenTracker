import { preference } from "./device-preference.js";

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
const useRetained = preference("tt.keepSurface.v1", ["0", "1"]);
export function useKeepSurface() {
  const [retain, setRetain] = useRetained();
  return [retain === "1", (value) => setRetain(value ? "1" : "0")];
}
