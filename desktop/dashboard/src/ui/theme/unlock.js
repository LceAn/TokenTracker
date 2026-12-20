// This fork: what a theme asks before it may be worn. A theme that comes with
// the app may name a badge and the tier of it that opens it. Until the
// signed-in account holds that, the theme stays shut: its card is grey and
// says what opens it, and one kept from elsewhere — another device, or before
// the rule was here — is not worn. Only the app's own themes can ask.
//
// A theme brought in — pasted, a file, made on the Theme page — is worn as it
// is, whatever an `unlock` in it says: the field is a reward this fork gives
// with its themes, not a lock anybody can put on somebody's page.
import { BUILT_IN_THEME_IDS } from "../../content/themes/built-ins.js";
import { BADGE_BY_ID, badgeCopyKey } from "../achievements/badge-catalog.js";
import { TIER_NAMES } from "../achievements/tier-palette.js";
import { copy } from "../../lib/copy";

/** What the theme asks — a badge and the tier of it — or null for one that asks nothing. */
export function unlockOf(theme) {
  const ask = theme && theme.unlock;
  if (!ask || typeof ask !== "object" || !BUILT_IN_THEME_IDS.includes(theme.id)) return null;
  // Only a badge an instance works out can open a theme: those are the ones the page reads of an account.
  const entry = BADGE_BY_ID.get(ask.badge);
  if (!entry || entry.scope !== "cloud") return null;
  return { badge: ask.badge, tier: Math.min(Math.max(Math.trunc(Number(ask.tier) || 1), 1), 4) };
}

/** Whether the badges an account holds open the theme. One that asks nothing is open. */
export function themeUnlocked(theme, badges) {
  const ask = unlockOf(theme);
  if (!ask) return true;
  return (badges || []).some((badge) => badge && badge.id === ask.badge && Number(badge.tier || 0) >= ask.tier);
}

/** What is still wanted of the theme, the badge and the tier; null where nothing is. */
export function unlockMissing(theme, badges) {
  const ask = unlockOf(theme);
  return ask && !themeUnlocked(theme, badges) ? ask : null;
}

/** The badge and the tier an ask names, as the words for them. */
export function askedNames(ask) {
  const tier = TIER_NAMES[ask.tier];
  return { badge: copy(badgeCopyKey(ask.badge, "name")), tier: tier ? copy(`achievements.tier.${tier}`) : "" };
}

/** Just the badge and the tier, as a card too narrow for a sentence carries it. */
export function askedLabel(ask) {
  const names = askedNames(ask);
  return `${names.badge} · ${names.tier}`;
}

/** The line on a theme's card while it is shut: what opens it, and for whom nobody is signed in, that too first. */
export function unlockText(ask, { signedIn = true } = {}) {
  return copy(signedIn ? "settings.theme.unlock.with" : "settings.theme.unlock.sign_in", askedNames(ask));
}
