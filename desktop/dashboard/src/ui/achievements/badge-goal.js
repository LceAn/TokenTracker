// This fork: the badge nearest its next tier — "how far to the next one" —
// for the achievements page and a small card on the Dashboard. The ladder of
// thresholds is the badge record's own (the instance's or the device's);
// nothing is kept here but how to read it and how to say what is left.
import { BADGE_BY_ID, BADGE_CATALOG } from "./badge-catalog.js";
import { badgeProgress } from "./achievement-format.js";
import { copy } from "../../lib/copy";
import { formatTokensCompact } from "../../lib/format-tokens";

// What a badge counts, as a copy key — "2 days", "12M tokens", "7 places" — or
// nothing where the figure says it itself, as a multiplier does ("2.8×").
const UNITS = Object.freeze({
  token_titan: "achievements.unit.tokens",
  big_day: "achievements.unit.tokens",
  wordsmith: "achievements.unit.tokens",
  marathoner: "achievements.unit.days",
  streak: "achievements.unit.days",
  weekend_warrior: "achievements.unit.days",
  veteran: "achievements.unit.days",
  momentum: null,
  polyglot: "achievements.unit.models",
  trendsetter: "achievements.unit.newModels",
  multitool: "achievements.unit.tools",
  podium: "achievements.unit.places",
  project_hopper: "achievements.unit.projects",
  project_devotion: "achievements.unit.tokens",
  model_devotion: "achievements.unit.tokens",
  night_owl: "achievements.unit.hours",
});

const TOP_TIER = 4;

/** The tier a badge is working towards, or null at the top. */
export function nextTierOf(badge) {
  const tier = Number(badge?.tier) || 0;
  return tier >= TOP_TIER ? null : tier + 1;
}

/**
 * How much is left to a badge's next tier. Null at the top tier; where there
 * is nothing to measure from (no figure yet, or a rank on a board too small to
 * place anyone); and for a badge already past its threshold whose tier has not
 * caught up — that one is waiting for its tier, not a goal.
 */
export function distanceToNext(badge) {
  const tier = nextTierOf(badge);
  const entry = badge ? BADGE_BY_ID.get(badge.id) : null;
  if (!tier || !entry) return null;
  const next = Number(badge.next_threshold);
  const value = Number(badge.metric_value ?? badge.value);
  if (!Number.isFinite(next) || next <= 0 || !Number.isFinite(value) || value <= 0) return null;
  // A rank comes down to its threshold; everything else goes up to it.
  const left = badge.lower_is_better ? value - next : next - value;
  if (left <= 0) return null;
  return { badge, entry, tier, progress: badgeProgress(badge), left };
}

/** The badge nearest its next tier: the one with the most of the way behind it. */
export function nextGoal(badges) {
  let best = null;
  for (const badge of badges || []) {
    const step = distanceToNext(badge);
    if (step && step.progress > 0 && (!best || step.progress > best.progress)) best = step;
  }
  return best;
}

// The figure on its own: compact tokens, a multiplier to one decimal, a whole number.
function figure(format, value) {
  const n = Number(value) || 0;
  if (format === "tokens") return formatTokensCompact(n);
  if (format === "multiplier") return `${(Math.round(n * 10) / 10).toLocaleString()}×`;
  return Math.round(n).toLocaleString();
}

/** What is left to the next tier, with what it is counted in: "2 days", "12M tokens", "2.8×". */
export function sayDistance(step) {
  const amount = figure(step.entry.format, step.left);
  const unit = UNITS[step.entry.id] ? copy(UNITS[step.entry.id]) : "";
  return unit ? `${amount} ${unit}` : amount;
}

/** How many of the badges are earned — at any tier. */
export function earnedCount(badges) {
  return (badges || []).filter((badge) => badge && (Number(badge.tier) || 0) >= 1).length;
}

/** Whether every badge the catalog names is held at its top tier. */
export function everyBadgeAtTop(badges) {
  const list = badges || [];
  return list.length > 0 && BADGE_CATALOG.every((entry) => {
    const held = list.find((badge) => badge && badge.id === entry.id);
    return Boolean(held) && (Number(held.tier) || 0) >= TOP_TIER;
  });
}
