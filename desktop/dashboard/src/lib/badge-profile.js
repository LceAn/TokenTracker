// This fork: what an account wears of the badges an instance works out for it
// — one as a title, and a few shown first on its profile — as the switch
// sends it and answers it (self-host step 21). No React in this file: the
// instance's one rule about it, how many a showcase holds, is written here
// once more for the page to go by, and a test reads this against the
// instance's own file.

// How many badges a profile shows first. The instance refuses more, in
// server/self-host/badge-profile.sql; the page stops offering before that.
export const SHOWCASE_MAX = 6;

/** One badge as the switch names it — which, and at what tier — or null for what is not one. */
export function badgeRef(value) {
  if (!value || typeof value !== "object") return null;
  const { id, tier } = value;
  return typeof id === "string" && id && Number(tier) >= 1 ? { id, tier: Number(tier) } : null;
}

/**
 * What the switch's answer says is worn: the title's id, or null, and the
 * showcase as ids in the order chosen, each once. Null for an answer that
 * does not say: the two keys are what tell an instance that keeps them from
 * one that does not — the official cloud among them.
 */
export function readBadgeProfile(data) {
  if (!data || typeof data !== "object" || !("badge_title" in data) || !("showcase" in data)) return null;
  const title = badgeRef(data.badge_title);
  const showcase = (Array.isArray(data.showcase) ? data.showcase : [])
    .map(badgeRef)
    .filter(Boolean)
    .map((badge) => badge.id);
  return { titleId: title ? title.id : null, showcase: [...new Set(showcase)] };
}

/**
 * What a save sends for a change, with the other worn field as it is: the
 * switch keeps both at once, so each is sent whole.
 */
export function wornPatch({ titleId, showcase }) {
  return { badge_title: titleId ?? null, showcase: [...(showcase || [])] };
}
