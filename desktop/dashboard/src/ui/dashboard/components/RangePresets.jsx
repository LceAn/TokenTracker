// This fork: the quick picks beside the calendar in the Custom popover. A
// pick applies at once; one that is what a tab shows (Today, This month, the
// last 12 months, All) goes to that tab.
import React from "react";
import { copy, getCopyLocale } from "../../../lib/copy";
import { getRangePresetRange, RANGE_PRESETS } from "../../../lib/overview-range";
import { getDateFnsLocale } from "./DateRangePopover.jsx";
import { formatRangeDates } from "./range-label";

export function RangePresets({ todayKey, activeId = null, onPick }) {
  const dateLocale = getDateFnsLocale(getCopyLocale());
  return (
    <div
      role="group"
      aria-label={copy("usage.range.presets")}
      data-testid="range-presets"
      className="grid grid-cols-3 sm:grid-cols-2 gap-1 content-start"
    >
      {RANGE_PRESETS.map((id) => {
        const range = getRangePresetRange(id, todayKey);
        const isActive = id === activeId;
        // "All" has no useful first day to show.
        const days = range && id !== "all" ? formatRangeDates(range.from, range.to, dateLocale) : "";
        return (
          <button
            key={id}
            type="button"
            data-preset={id}
            aria-pressed={isActive}
            title={days || undefined}
            onClick={() => onPick?.(id)}
            className={
              "h-8 rounded-lg px-2.5 text-left text-xs font-medium whitespace-nowrap transition-colors " +
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-oai-brand " +
              (isActive
                ? "bg-oai-gray-100 text-oai-black dark:bg-oai-gray-800 dark:text-oai-white"
                : "text-oai-gray-600 hover:bg-oai-gray-50 hover:text-oai-black dark:text-oai-gray-300 dark:hover:bg-oai-gray-800/60 dark:hover:text-oai-white")
            }
          >
            {copy(`usage.range.preset.${id}`)}
          </button>
        );
      })}
    </div>
  );
}
