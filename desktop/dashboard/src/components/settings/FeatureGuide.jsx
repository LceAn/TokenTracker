import React from "react";
import { Check, CircleDashed, Minus } from "lucide-react";
import { copy } from "../../lib/copy";
import { PLAN_COLUMNS, PLAN_GROUPS, PLAN_VALUES } from "../../lib/plan-comparison";
import { SectionCard } from "./Controls.jsx";

// The feature guide, the second page of About: the three ways to run Token
// Tracker side by side, one row per capability. It reads like a plan
// comparison on purpose — the question it answers is "does this one have it",
// and a check, a half mark or a dash answers that faster than a paragraph.
//
// Data lives in lib/plan-comparison.js; the words come from the copy registry
// in the reader's language. Pull requests moved to their own page.

const CELL = "px-3 py-2 text-center align-middle";
const ROW_LABEL = "px-3 py-2 text-left align-middle text-xs text-oai-gray-700 dark:text-oai-gray-300";
const HEAD = "px-3 pb-2 pt-3 text-center align-bottom";

const MARK = {
  yes: { Icon: Check, label: "settings.plans.value.yes", className: "text-emerald-600 dark:text-emerald-400" },
  partial: { Icon: CircleDashed, label: "settings.plans.value.partial", className: "text-sky-600 dark:text-sky-400" },
  no: { Icon: Minus, label: "settings.plans.value.no", className: "text-oai-gray-300 dark:text-oai-gray-600" },
};

function Mark({ value }) {
  const mark = MARK[value] || MARK.no;
  return (
    <span className="inline-flex items-center justify-center" title={copy(mark.label)}>
      <mark.Icon className={`h-4 w-4 ${mark.className}`} aria-hidden />
      <span className="sr-only">{copy(mark.label)}</span>
    </span>
  );
}

function PlanHeader({ column, first }) {
  return (
    <th scope="col" className={HEAD}>
      <div className={`mx-auto max-w-[11rem] rounded-lg px-2 py-2 ${first ? "bg-oai-gray-50 dark:bg-oai-gray-900/60" : ""}`}>
        <div className="text-xs font-semibold text-oai-gray-800 dark:text-oai-gray-200">
          {copy(column.label)}
        </div>
        <div className="mt-0.5 text-[11px] leading-4 text-oai-gray-500 dark:text-oai-gray-400">
          {copy(column.hint)}
        </div>
      </div>
    </th>
  );
}

export function FeatureGuide() {
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">
        {copy("settings.plans.intro")}
      </p>

      <SectionCard title={copy("settings.plans.title")} subtitle={copy("settings.plans.subtitle")}>
        <div className="overflow-x-auto px-1 py-3">
          <table className="w-full min-w-[34rem] border-collapse">
            <thead>
              <tr>
                <th scope="col" className="w-[38%] px-3 pb-2 pt-3 text-left align-bottom">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400">
                    {copy("settings.plans.capability")}
                  </span>
                </th>
                {PLAN_COLUMNS.map((column, index) => (
                  <PlanHeader key={column.id} column={column} first={index === 0} />
                ))}
              </tr>
            </thead>
            {PLAN_GROUPS.map((group) => (
              <tbody key={group.id}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={PLAN_COLUMNS.length + 1}
                    className="border-t border-oai-gray-200 px-3 pb-1 pt-4 text-left dark:border-oai-gray-800"
                  >
                    <span className="text-xs font-semibold text-oai-gray-800 dark:text-oai-gray-200">
                      {copy(group.title)}
                    </span>
                    <p className="mt-0.5 text-[11px] leading-4 text-oai-gray-500 dark:text-oai-gray-400">
                      {copy(group.description)}
                    </p>
                  </th>
                </tr>
                {group.items.map((item) => (
                  <tr key={item.id} className="border-t border-oai-gray-100 dark:border-oai-gray-800/60">
                    <th scope="row" className={`${ROW_LABEL} font-normal`}>
                      {copy(item.title)}
                    </th>
                    {PLAN_COLUMNS.map((column) => (
                      <td key={column.id} className={CELL}>
                        <Mark value={item.values[column.id]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-oai-gray-200 px-3 py-2 text-[11px] text-oai-gray-500 dark:border-oai-gray-800 dark:text-oai-gray-400">
          {PLAN_VALUES.map((value) => {
            const mark = MARK[value];
            return (
              <span key={value} className="inline-flex items-center gap-1">
                <mark.Icon className={`h-3.5 w-3.5 ${mark.className}`} aria-hidden />
                {copy(mark.label)}
              </span>
            );
          })}
        </div>
      </SectionCard>

      <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {copy("settings.plans.footnote")}
      </p>
    </div>
  );
}
