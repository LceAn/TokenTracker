// This fork: the Custom popover — the quick picks beside upstream's calendar.
// The calendar itself is not changed; it is only placed next to the list.
import React from "react";
import { DateRangePopover } from "./DateRangePopover.jsx";
import { RangePresets } from "./RangePresets.jsx";

export function RangePickerPopover({
  from,
  to,
  onApply,
  onCancel,
  numberOfMonths = 2,
  allowTimes = false,
  times,
  todayKey,
  activePreset = null,
  onPresetPick,
}) {
  const stacked = numberOfMonths < 2;
  return (
    <div className={stacked ? "flex flex-col" : "flex flex-col sm:flex-row"}>
      <div className={stacked ? "p-3 border-b border-oai-gray-200 dark:border-oai-gray-700" : "p-3 sm:border-r border-oai-gray-200 dark:border-oai-gray-700"}>
        <RangePresets todayKey={todayKey} activeId={activePreset} onPick={onPresetPick} />
      </div>
      <DateRangePopover
        from={from}
        to={to}
        onApply={onApply}
        onCancel={onCancel}
        numberOfMonths={numberOfMonths}
        allowTimes={allowTimes}
        times={times}
      />
    </div>
  );
}
