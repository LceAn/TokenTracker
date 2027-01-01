import { parsePack } from "../../lib/theme/pack";

// An OAuth redirect can unload the page. Only keep the selected, shareable
// fields for this tab, and never persist a request to publish anything.
const storageKey = "tt.theme.loginDraft";
const lifetime = 15 * 60 * 1000;

export function keepLoginDraft(pack) {
  const allowed = parsePack(pack, true);
  if (!allowed) return;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ expires: Date.now() + lifetime, pack: allowed }));
  } catch { /* The inline sign-in dialog still keeps the React draft intact. */ }
}

export function readLoginDraft() {
  try {
    const entry = JSON.parse(sessionStorage.getItem(storageKey));
    const remaining = entry?.expires - Date.now();
    return remaining > 0 && remaining <= lifetime ? parsePack(entry.pack, true) : null;
  } catch { return null; }
}

export function clearLoginDraft() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
}
