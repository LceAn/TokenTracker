import { parsePet, parseWidget } from "../../lib/theme/pack";
import { isAccent, parseMenuBar } from "../../lib/theme/chrome";

const key = "tt.web.desk.v1";
export const DESK_CHANGE = "tt-web-desk";
function allowed(value) {
  const pet = parsePet(value?.pet);
  const widget = parseWidget(value?.widget);
  const menubar = parseMenuBar(value?.menubar);
  if (!widget && !pet && !menubar) return null;
  return { widget, pet, ...(menubar ? { menubar } : {}) };
}
export function readDesk() {
  try { return allowed(JSON.parse(window.localStorage.getItem(key))); } catch { return null; }
}
function saveDesk(next) {
  try {
    if (next) window.localStorage.setItem(key, JSON.stringify(next));
    else window.localStorage.removeItem(key);
  } catch { /* Available for this page even if local storage is disabled. */ }
  window.dispatchEvent(new CustomEvent(DESK_CHANGE, { detail: next }));
}

// A single-module install shouldn't replace an unrelated design or interrupt a timer.
// Only copy parsed components. The dashboard and author details stay in the editor.
export function pinDesk(pack, mode = "light") {
  if (pack === null) return saveDesk(null);
  const parts = allowed(pack);
  if (!parts) return;
  const next = { ...readDesk() };
  const accent = pack.dashboard?.theme?.colors?.[mode]?.accent;
  for (const [name,part] of Object.entries(parts)) {
    if (!part) continue;
    next[name] = part.accent === "auto" && isAccent(accent) ? { ...part, accent } : part;
  }
  saveDesk(allowed(next));
}
export function unpinPart(desk, name) {
  saveDesk(allowed({ ...desk, [name]: null }));
}
export function watchDesk(update) {
  function change(event) { update(allowed(event.detail)); }
  function sync(event) { if (event.key === null || event.key === key) update(readDesk()); }
  window.addEventListener(DESK_CHANGE, change);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(DESK_CHANGE, change);
    window.removeEventListener("storage", sync);
  };
}
