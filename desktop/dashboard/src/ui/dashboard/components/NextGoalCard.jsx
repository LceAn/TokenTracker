// This fork: the Dashboard's small card for the badge nearest its next tier —
// which badge, which tier, and how much is left — as a way in to the
// achievements page. It asks for the badges itself, as the cards beside it do
// for what they show; while they are being brought it is not there at all,
// and it stays away where there is nothing yet to aim at.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the card comes from the copy registry.
import React from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components";
import { copy } from "../../../lib/copy";
import { useBadgeGoal } from "../../../hooks/use-badge-goal.js";
import { GoalReached, GoalRow } from "../../achievements/BadgeGoal.jsx";

const ACHIEVEMENTS_PATH = "/achievements";

function Heading({ earned, total }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-medium text-oai-black dark:text-white">{copy("achievements.goal.title")}</h3>
      <span className="text-xs tabular-nums text-oai-gray-500 dark:text-oai-gray-400">
        {copy("achievements.goal.count", { earned, total })}
      </span>
    </div>
  );
}

function WayIn({ goal }) {
  return (
    <Link
      to={ACHIEVEMENTS_PATH}
      className="mt-3 flex items-center gap-3 rounded-lg border border-transparent p-1 no-underline transition-colors hover:border-oai-gray-200 hover:bg-oai-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:hover:border-oai-gray-800 dark:hover:bg-oai-gray-900"
    >
      <GoalRow goal={goal} />
    </Link>
  );
}

export function NextGoalCard() {
  const { goal, atTop, earned, total, settled } = useBadgeGoal();
  // Nothing brought yet, or nothing to aim at that can be measured.
  if (!settled || (!goal && !atTop)) return null;
  return (
    <Card data-next-goal>
      <Heading earned={earned} total={total} />
      {goal ? <WayIn goal={goal} /> : <div className="mt-3"><GoalReached /></div>}
    </Card>
  );
}
