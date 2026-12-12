import React from "react";
import { copy } from "../lib/copy";
import { toolLabel } from "../lib/leaderboard-board";
import { ProviderIcon } from "../ui/dashboard/components/ProviderIcon.jsx";
import { LeaderboardProviderColumnHeader } from "./LeaderboardProviderColumnHeader.jsx";

/**
 * A tool column's heading. A column of a board that names its tools carries
 * the tool, and takes the dashboard's own icon and name for it; the ten fixed
 * columns keep the heading they had.
 */
export function LeaderboardBoardColumnHeader({ column }) {
  if (!column?.tool) {
    return <LeaderboardProviderColumnHeader iconSrc={column?.icon} label={copy(column?.copyKey)} />;
  }
  return (
    <span className="inline-flex items-center gap-3">
      {/* A mark that is drawn rather than a picture takes the colour of the
          column's own glyphs: dark on light, light on dark. */}
      <ProviderIcon provider={column.provider} size={16} className="shrink-0 opacity-90 text-oai-gray-800 dark:text-oai-gray-200" />
      <span className="whitespace-nowrap">{toolLabel(column.tool)}</span>
    </span>
  );
}
