// This fork: the badge nearest its next tier, as one row — its coin, its name
// and the tier aimed at, how much is left, and how much of the way is behind
// it — for the Dashboard's card and the achievements page.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the row comes from the copy registry.
import React from "react";
import { copy } from "../../lib/copy";
import { sayDistance } from "./badge-goal.js";
import { TIER_NAMES } from "./tier-palette.js";
import { AchievementBadge } from "./AchievementBadge.jsx";

export function GoalRow({ goal }) {
  return (
    <>
      <AchievementBadge badgeId={goal.badge.id} tier={goal.tier} size="md" locked />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-oai-black dark:text-white">
          {copy(`achievements.badge.${goal.badge.id}.name`)}
          <span aria-hidden="true" className="mx-1.5 text-oai-gray-400 dark:text-oai-gray-600">·</span>
          <span className="text-oai-gray-600 dark:text-oai-gray-300">{copy(`achievements.tier.${TIER_NAMES[goal.tier] || "diamond"}`)}</span>
        </span>
        <span className="mt-0.5 block text-xs text-oai-gray-500 dark:text-oai-gray-400">
          {copy("achievements.goal.remaining", { amount: sayDistance(goal) })}
        </span>
        <span className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-oai-gray-200 dark:bg-oai-gray-800">
          <span className="block h-full rounded-full bg-oai-brand-600" style={{ width: `${Math.round(goal.progress * 100)}%` }} />
        </span>
      </span>
    </>
  );
}

/** What is said where every badge is at its top tier. */
export function GoalReached() {
  return <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("achievements.goal.done")}</p>;
}
