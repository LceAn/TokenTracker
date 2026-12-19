// This fork: a notice when a badge is earned or moves up a tier. What was
// seen last is kept for each place badges come from — this device, or an
// account on an instance — in this browser's storage, and a badge at a tier
// above the one seen is news. The first time a place is looked at nothing is
// news: what is there is taken as seen, so nobody is greeted by everything
// they already hold.
export const SEEN_KEY = "tokentracker.badges.seen.v1";

export function readSeen() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SEEN_KEY) || "null");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeSeen(all) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Nothing to keep it in: the next look takes what is there as seen.
  }
}

/** The badges at a tier above the one that was seen. */
export function newsIn(seen, badges) {
  const was = seen && typeof seen === "object" ? seen : {};
  const news = [];
  for (const badge of badges || []) {
    if (!badge || !badge.id) continue;
    const tier = Number(badge.tier) || 0;
    const before = Number(was[badge.id]) || 0;
    if (tier > before) news.push({ id: badge.id, badge, tier, before });
  }
  return news;
}

// Looked at for the first time in this run of the app. The first list to
// arrive for a place may be part of what it holds — a device's own badges are,
// before the account's are laid over them — so nothing that follows in the
// same run is news; the news starts with the next run.
const firstLookedThisRun = new Set();

/** Forgets what was first looked at in this run: what a new run of the app starts with. */
export function forgetFirstLooks() {
  firstLookedThisRun.clear();
}

/**
 * Looks at `badges` as what `key` holds now, remembers the tiers, and returns
 * what is new in them — earned, or moved up — highest tier first. Nothing the
 * first time the key is looked at, nor for the rest of the run in which it
 * was. What was seen is only ever raised: a tier that stands lower for a
 * moment, as one can while devices are merging, is no loss, and earning it
 * again is no news.
 */
export function noteBadges(key, badges) {
  if (!key || !Array.isArray(badges)) return [];
  const all = readSeen();
  const seen = all[key];
  const fresh = !seen || typeof seen !== "object";
  const kept = fresh ? {} : { ...seen };
  for (const badge of badges) {
    const tier = Number(badge?.tier) || 0;
    if (badge?.id && tier > (Number(kept[badge.id]) || 0)) kept[badge.id] = tier;
  }
  all[key] = kept;
  writeSeen(all);
  if (fresh) {
    firstLookedThisRun.add(key);
    return [];
  }
  if (firstLookedThisRun.has(key)) return [];
  const rank = (item) => item.tier - item.before;
  return newsIn(seen, badges).sort((one, other) => rank(other) - rank(one));
}
