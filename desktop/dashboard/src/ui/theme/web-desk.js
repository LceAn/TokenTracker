import { parsePet, parseWidget } from "../../lib/theme/pack";

const key = "tt.web.desk.v1";
export const DESK_CHANGE = "tt-web-desk";
function allowed(value) {
  const pet = parsePet(value?.pet);
  const widget = parseWidget(value?.widget);
  if (!widget && !pet) return null;
  return { widget, pet };
}
export function readDesk() {
  try { return allowed(JSON.parse(window.localStorage.getItem(key))); } catch { return null; }
}
export function pinDesk(pack) {
  const next = allowed(pack);
  try {
    if (next) window.localStorage.setItem(key, JSON.stringify(next));
    else window.localStorage.removeItem(key);
  } catch { /* Available for this page even if local storage is disabled. */ }
  window.dispatchEvent(new CustomEvent(DESK_CHANGE, { detail: next }));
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
