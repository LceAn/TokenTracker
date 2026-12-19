// This fork: how news of a badge is said — a toast naming it, with the way to
// the achievements page in it, and a burst of paper.
import { copy } from "../../lib/copy";
import { requestNavigation } from "../../lib/navigation-request.js";
import { showToast } from "../components/Toast.jsx";
import { TIER_NAMES } from "./tier-palette.js";
import { burstConfetti } from "./badge-confetti.js";

const ACHIEVEMENTS_PATH = "/achievements";

function said(item) {
  const badge = copy(`achievements.badge.${item.id}.name`);
  const tier = copy(`achievements.tier.${TIER_NAMES[item.tier] || "diamond"}`);
  // Earned anew, or a badge already held moved up a tier.
  return item.before >= 1
    ? copy("achievements.notice.up", { badge, tier })
    : copy("achievements.notice.earned", { badge, tier });
}

function toast(title) {
  try {
    showToast({
      title,
      timeout: 9000,
      data: { action: { label: copy("achievements.notice.view"), onClick: () => requestNavigation(ACHIEVEMENTS_PATH) } },
    });
  } catch {
    // Nowhere to say it: a page without the toasts. Nothing else is to be done.
  }
}

/**
 * Says what `noteBadges` found: a toast for one badge or for two, and for
 * more, one for the first of them with how many more there are. Returns
 * whether anything was said.
 */
export function announceBadges(news, { confetti = true } = {}) {
  // The greatest leap first, and of equal leaps the higher tier.
  const items = (Array.isArray(news) ? news : [])
    .filter((item) => item && item.id && item.tier >= 1)
    .sort((one, other) => (other.tier - other.before) - (one.tier - one.before) || other.tier - one.tier);
  if (items.length === 0) return false;
  if (items.length > 2) {
    toast(copy("achievements.notice.more", { first: said(items[0]), count: items.length - 1 }));
  } else {
    for (const item of items) toast(said(item));
  }
  if (confetti) burstConfetti();
  return true;
}
