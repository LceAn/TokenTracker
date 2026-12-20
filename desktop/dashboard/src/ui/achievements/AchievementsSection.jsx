import { Award, HardDrive, MonitorSmartphone, Star, Users } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import React from "react";
import { copy } from "../../lib/copy";
import { readWithheld } from "../../lib/badge-withheld.js";
import { AchievementBadge } from "./AchievementBadge";
import { badgeProgress } from "./achievement-format";
import { BADGE_CATALOG, badgeCopyKey, sortBadges } from "./badge-catalog";
import { isHeld, leadWithShowcase } from "./BadgeTitleChip.jsx";
import { tierName, TIER_PALETTE } from "./tier-palette";

/**
 * Achievements badge wall (page-scale surfaces: /achievements, /u/:userId).
 * - isOwn: full catalog — earned first (tier desc), locked tail after.
 * - !isOwn: earned badges only; renders null when there is nothing to show.
 *
 * Layout: content-width columns + justify-between so the outer columns sit on
 * the container edges; the negative horizontal margin cancels the cells' own
 * inner padding so the COIN GRAPHICS (not the invisible boxes) optically
 * align with the page header. `columns="wide"` adds a 6-across tier for the
 * standalone page; the /u/ profile column keeps 3/4.
 *
 * animateIn: staggered rise-and-settle entrance for the standalone page (the
 * profile modal opens with its own transition — a second entrance there would
 * double-animate). Disabled under prefers-reduced-motion.
 *
 * deviceBadgeScope: how the badges a device computes for itself (scope
 * "local") are marked. "local", the default: this device's alone. "account":
 * signed in, with the account's answer in use — the best any of its devices
 * did, the same on all of them.
 *
 * This fork — what the user wears, on an instance that keeps it (self-host
 * step 21), each marked on its coin: `titleId`, the badge worn as a title;
 * `showcase`, the ids shown first on a profile — which lead the wall when
 * `leadWithShowcase` is set, in the order chosen, and are marked wherever
 * they stand. A name that is no badge on the wall marks nothing.
 *
 * `withheld`, what the instance withholds while its board is too small for it
 * to mean anything (step 21): such a badge, locked on the owner's wall, has a
 * mark beside its name — there is no way to it but the board growing — and its
 * detail says so.
 */
export function AchievementsSection({
  achievements,
  isOwn = false,
  scope,
  deviceBadgeScope = "local",
  onSelect,
  size = "xl",
  columns = "default",
  animateIn = false,
  titleId = null,
  showcase = null,
  leadWithShowcase: lead = false,
  withheld = null,
  className = "",
}) {
  const reducedMotion = useReducedMotion();
  const animated = animateIn && !reducedMotion;
  // The badges a device computes are marked as this device's own, or as the
  // account's once its answer is in use.
  const shared = deviceBadgeScope === "account";
  const byId = new Map();
  for (const a of Array.isArray(achievements) ? achievements : []) {
    if (a && a.id) byId.set(a.id, a);
  }

  const catalog = scope ? BADGE_CATALOG.filter((b) => b.scope === scope) : BADGE_CATALOG;

  let cells;
  if (isOwn) {
    // Earned first (tier desc, catalog order), locked tail after — the
    // colorful cluster leads, the grey "still to collect" set follows.
    const all = catalog.map((entry) => ({
      entry,
      record: byId.get(entry.id) || { id: entry.id, tier: 0 },
    }));
    const earnedCells = sortBadges(
      all.filter((c) => (c.record.tier || 0) >= 1).map((c) => ({ ...c, id: c.entry.id, tier: c.record.tier })),
    );
    const lockedCells = all.filter((c) => (c.record.tier || 0) < 1);
    cells = [...earnedCells, ...lockedCells];
  } else {
    cells = sortBadges(
      catalog
        .map((entry) => ({ entry, record: byId.get(entry.id) }))
        .filter((c) => c.record && (c.record.tier || 0) >= 1)
        .map((c) => ({ ...c, id: c.entry.id, tier: c.record.tier })),
    ).map(({ entry, record }) => ({ entry, record, id: entry.id, tier: record.tier }));
  }
  // The ones chosen to be shown first lead a profile's wall, in the order chosen.
  const shownFirst = new Set((Array.isArray(showcase) ? showcase : []).map(String));
  if (lead && shownFirst.size) cells = leadWithShowcase(cells, [...shownFirst]);

  if (cells.length === 0) return null;

  const gridCols =
    columns === "wide"
      ? "grid-cols-[repeat(3,max-content)] sm:grid-cols-[repeat(4,max-content)] lg:grid-cols-[repeat(5,max-content)]"
      : "grid-cols-[repeat(3,max-content)] sm:grid-cols-[repeat(4,max-content)]";
  // Optical alignment: cancel exactly the gap between the cell edge and the
  // coin graphic so the coins (not the boxes) sit on the container edges.
  const optical = size === "lg" ? "mx-0 sm:-mx-2" : "-mx-2 sm:-mx-4";
  const cellPadding = size === "lg" ? "px-0" : "px-1";
  // The badges the instance withholds, by id, with what the board has to hold.
  const needsOf = new Map();
  for (const entry of readWithheld(withheld)) needsOf.set(entry.id, entry.minimum_users);

  return (
    <div className={`${optical} grid justify-between gap-y-7 ${gridCols} ${className}`}>
      {cells.map(({ entry, record }, index) => {
        // What the user wears, on its coin: a mark for the title, one for the showcase.
        const isFirst = isHeld(record) && shownFirst.has(entry.id);
        const isTitle = isHeld(record) && entry.id === titleId;
        // Withheld by the instance while the board is too small for it (step
        // 21), and so locked for a reason of the board's: marked beside its name.
        const withheldHere = isOwn ? needsOf.get(entry.id) ?? null : null;
        const withheldMark = withheldHere ? copy("achievements.withheld.mark", { count: withheldHere }) : null;
        const earned = (record.tier || 0) >= 1;
        const name = copy(badgeCopyKey(entry.id, "name"));
        const tName = earned ? tierName(record.tier) : null;
        const progress = badgeProgress(record);
        return (
          <motion.button
            key={entry.id}
            type="button"
            // Entrance leaves an inline transform behind, which beats the CSS
            // active:scale class — whileTap keeps the press feedback alive.
            initial={animated ? { opacity: 0, y: 16, scale: 0.9 } : false}
            animate={animated ? { opacity: 1, y: 0, scale: 1 } : undefined}
            whileTap={animated ? { scale: 0.97 } : undefined}
            transition={{ delay: 0.05 + index * 0.035, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            onClick={onSelect ? () => onSelect({ ...record, id: entry.id }) : undefined}
            className={`group flex w-[6.75rem] flex-col items-center rounded-xl ${cellPadding} pb-3 pt-4 text-center transition-[background-color,transform] duration-200 ease-out hover:bg-oai-gray-50 active:scale-[0.97] dark:hover:bg-oai-gray-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand/60 sm:w-[7.75rem]`}
            aria-label={copy("achievements.badge.aria", {
              name,
              tier: tName ? copy(`achievements.tier.${tName}`) : copy("achievements.modal.locked"),
            })}
          >
            <span className="relative">
              <AchievementBadge
                badgeId={entry.id}
                tier={record.tier}
                locked={!earned}
                size={size}
                className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-105"
              />
              {isFirst && (
                <span
                  title={copy("achievements.showcase.name")}
                  aria-label={copy("achievements.showcase.name")}
                  className="absolute -right-1 -top-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-oai-brand-600 text-white ring-2 ring-white dark:bg-oai-brand-500 dark:ring-oai-gray-950"
                >
                  <Star size={9} strokeWidth={3} fill="currentColor" aria-hidden />
                </span>
              )}
            </span>
            <span className="mt-2.5 flex w-full items-center justify-center gap-1">
              <span
                title={name}
                className="min-w-0 truncate text-xs font-medium leading-tight text-oai-gray-800 dark:text-oai-gray-200"
              >
                {name}
              </span>
              {isTitle && (
                <span
                  title={copy("achievements.title.name")}
                  aria-label={copy("achievements.title.name")}
                  className="inline-flex shrink-0 text-oai-brand-600 dark:text-oai-brand-400"
                >
                  <Award size={11} strokeWidth={2.4} aria-hidden />
                </span>
              )}
              {!earned && withheldMark && (
                <span data-badge-withheld={entry.id} title={withheldMark} aria-label={withheldMark} className="inline-flex shrink-0 text-oai-gray-400 dark:text-oai-gray-500">
                  <Users size={11} strokeWidth={2} aria-hidden />
                </span>
              )}
              {entry.scope === "local" && (
                <span
                  title={shared ? copy("achievements.scope.account") : copy("achievements.page.local_note")}
                  aria-label={shared ? copy("achievements.scope.account") : copy("achievements.scope.local")}
                  className="inline-flex shrink-0 text-oai-gray-400 dark:text-oai-gray-500"
                >
                  {shared ? (
                    <MonitorSmartphone size={11} strokeWidth={2} aria-hidden />
                  ) : (
                    <HardDrive size={11} strokeWidth={2} aria-hidden />
                  )}
                </span>
              )}
            </span>
            {/* Meta row has a fixed height so every cell aligns whether it
                shows a tier label, a progress bar, or nothing. */}
            <span className="mt-1 flex h-4 w-full items-center justify-center">
              {earned ? (
                <span
                  className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: TIER_PALETTE[tName]?.label }}
                >
                  {copy(`achievements.tier.${tName}`)}
                </span>
              ) : isOwn ? (
                <span className="h-[3px] w-14 overflow-hidden rounded-full bg-oai-gray-200 dark:bg-oai-gray-800">
                  <span
                    className="block h-full rounded-full bg-oai-brand/70"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </span>
              ) : null}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

export default AchievementsSection;
