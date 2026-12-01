import { useEffect, useState } from "react";

// Whether the desktop sidebar is on screen. It is on by default; turning it
// off gives the page the full width, and the small button at the bottom left
// brings it back. The choice is per machine and lives in storage, so it
// survives a reload and reaches every open window.
const STORAGE_KEY = "tt.sidebarVisible";
const EVENT = "tt:sidebar-visible";

export function readSidebarVisible() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setSidebarVisible(visible) {
  if (typeof window === "undefined") return;
  const next = Boolean(visible);
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Storage may be unavailable; the event below still updates this window.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
}

export function useSidebarVisible() {
  const [visible, setVisible] = useState(readSidebarVisible);

  useEffect(() => {
    const onLocal = (event) => setVisible(Boolean(event.detail));
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY) setVisible(event.newValue !== "0");
    };
    window.addEventListener(EVENT, onLocal);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, onLocal);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { visible, setVisible: setSidebarVisible };
}
