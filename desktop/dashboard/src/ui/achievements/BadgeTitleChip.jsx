// This fork: the badge a user wears as a title — its coin and its name, the
// coin in the metal of its tier — beside a name on the board, on a profile
// page and in a profile modal; and the order a profile shows badges in, with
// the ones chosen to show first leading.
//
// What may be worn is decided on the instance (self-host step 21): a title is
// a badge the user holds, and so is each one of the showcase. What arrives is
// read as what it is — an id this dashboard knows and a tier reached — and
// anything else is shown as nothing.
import React from "react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { AchievementBadge } from "./AchievementBadge.jsx";
import { BADGE_BY_ID, badgeCopyKey } from "./badge-catalog.js";
import { TIER_PALETTE, tierName } from "./tier-palette.js";

/** A title as an entry or a profile names it — `{ id, tier }` — if it is one this dashboard can show; else null. */
export function wornTitle(title) {
  const id = typeof title?.id === "string" ? title.id : "";
  const tier = Number(title?.tier) || 0;
  return id && isHeld({ tier }) && BADGE_BY_ID.has(id) ? { id, tier } : null;
}

/** Whether a badge is held — its tier reached — as everything that may be worn has to be. */
export function isHeld(badge) {
  return Boolean(badge) && (badge.tier || 0) >= 1;
}

/**
 * The badges a profile shows, the ones in the showcase first and in the order
 * chosen, the rest after them as they were. A showcase that names no badge
 * the list holds changes nothing.
 */
export function leadWithShowcase(badges, showcase) {
  const list = Array.isArray(badges) ? badges : [];
  const ids = (Array.isArray(showcase) ? showcase : []).map((id) => String(id));
  if (!ids.length) return list;
  const held = new Map(list.filter((badge) => isHeld(badge)).map((badge) => [badge.id, badge]));
  const chosen = [];
  for (const id of ids) {
    const badge = held.get(id);
    if (badge && !chosen.includes(badge)) chosen.push(badge);
  }
  if (!chosen.length) return list;
  // Only what leads leaves the rest: a name that is no badge held stays where it was.
  const first = new Set(chosen.map((badge) => badge.id));
  return [...chosen, ...list.filter((badge) => !first.has(badge?.id))];
}

// The coin and the name on a row or in a modal's header; a size up beside a page's own heading.
const SIZES = {
  sm: { coin: "xs", text: "text-[11px]", leading: "leading-[18px]", pad: "py-px pl-0.5 pr-1.5" },
  md: { coin: "sm", text: "text-xs", leading: "leading-5", pad: "py-0.5 pl-1 pr-2" },
};

/**
 * The title beside a name. Renders nothing for a user who wears none, for one
 * worn at no tier, and for an id this dashboard has no badge for.
 *
 * @param {object} props
 * @param {{ id?: string, tier?: number } | null} [props.title] as the board's list or a profile names it
 * @param {"sm" | "md"} [props.size] beside a name in a row, or beside a page's heading
 */
export function BadgeTitleChip({ title, size = "sm", className = "" }) {
  const worn = wornTitle(title);
  if (!worn) return null;
  const shape = SIZES[size] || SIZES.sm;
  const name = copy(badgeCopyKey(worn.id, "name"));
  const metal = tierName(worn.tier);
  // The edge is in the metal, from the palette every coin is drawn with.
  return (
    <span
      data-badge-title={worn.id}
      title={copy("achievements.title.tooltip", { name, tier: copy(`achievements.tier.${metal}`) })}
      className={cn(
        "inline-flex max-w-[9.5rem] shrink-0 items-center gap-1 rounded-full border bg-oai-gray-50 dark:bg-oai-gray-900",
        shape.pad, shape.text, shape.leading, "font-medium text-oai-gray-700 dark:text-oai-gray-200",
        className,
      )}
      style={{ borderColor: TIER_PALETTE[metal]?.rim[0] }}
    >
      <AchievementBadge badgeId={worn.id} tier={worn.tier} size={shape.coin} />
      <span className="truncate">{name}</span>
    </span>
  );
}

export default BadgeTitleChip;
