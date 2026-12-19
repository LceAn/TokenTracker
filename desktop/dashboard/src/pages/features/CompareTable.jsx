// This fork: the comparison of the three ways of running Token Tracker, as the
// web page shows it — one row per capability, the column of the community
// edition a shade of the accent, and what a visitor can do with it: show only
// the rows where the three differ or only what the community edition has, and
// search the rows. The data is the table under About in the app
// (lib/plan-comparison.js); this is the same table, with more room.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React, { useState } from "react";
import { Search } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { PLAN_COLUMNS, PLAN_GROUPS, PLAN_VALUES } from "../../lib/plan-comparison";
import { Card } from "../../ui/components";
import { MARK, PlanMark } from "../../components/settings/FeatureGuide.jsx";
import { SegmentedControl, SETTINGS_INPUT_CLASS } from "../../components/settings/Controls.jsx";

const FILTERS = [
  { value: "all", label: "features.web.filter.all" },
  { value: "differ", label: "features.web.filter.differ" },
  { value: "fork", label: "features.web.filter.fork" },
];
const NOTE = "text-[11px] leading-4 text-oai-gray-500 dark:text-oai-gray-400";
const CELL = "px-3 py-2.5 text-center align-middle min-w-[7rem]";
const ROW_LABEL = "px-3 py-2.5 text-left align-middle text-xs font-normal text-oai-gray-700 dark:text-oai-gray-300";

// The three ways do not answer alike.
const valuesDiffer = (item) => new Set(PLAN_COLUMNS.map((column) => item.values[column.id])).size > 1;
// The community edition has it and the original project's cloud does not.
const forkAlone = (item) => item.values.community === "yes" && item.values.official !== "yes";
// How many rows are left to be shown.
const rowsShown = (groups) => groups.reduce((count, group) => count + group.items.length, 0);

/** The columns of the table: all of them, or the one a phone looks at. */
function columnsShown(lookedAt) {
  if (!lookedAt) return PLAN_COLUMNS;
  return PLAN_COLUMNS.filter((column) => column.id === lookedAt);
}

function rowsUnder(filter, needle) {
  return PLAN_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (filter === "differ" && !valuesDiffer(item)) return false;
        if (filter === "fork" && !forkAlone(item)) return false;
        if (!needle) return true;
        return [item.title, item.note, ...Object.values(item.cells)].some((key) => copy(key).toLowerCase().includes(needle));
      }),
    }))
    .filter((group) => group.items.length > 0);
}

function Toolbar({ filter, onFilter, query, onQuery }) {
  const options = FILTERS.map((entry) => ({ value: entry.value, label: copy(entry.label) }));
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Where the three are too wide for a phone, they scroll inside this box rather than off the card. */}
      <div className="max-w-full overflow-x-auto">
        <SegmentedControl ariaLabel={copy("features.web.filter.label")} options={options} value={filter} onChange={onFilter} />
      </div>
      <label className="relative block w-full sm:w-64">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-oai-gray-400" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={copy("features.web.search")}
          aria-label={copy("features.web.search")}
          className={cn(SETTINGS_INPUT_CLASS, "h-9 pl-8 text-xs")}
        />
      </label>
    </div>
  );
}

function Head({ columns }) {
  return (
    <thead>
      <tr>
        <th scope="col" className="w-[42%] px-3 pb-2 pt-3 text-left align-bottom">
          <span className="text-[11px] font-medium uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.plans.capability")}
          </span>
        </th>
        {columns.map((column) => (
          <th key={column.id} scope="col" data-column={column.id} className="px-3 pb-2 pt-3 text-center align-bottom">
            <div className="text-xs font-semibold text-oai-gray-800 dark:text-oai-gray-200">{copy(column.label)}</div>
            <div className={cn("mx-auto mt-0.5 hidden max-w-[11rem] sm:block", NOTE)}>{copy(column.hint)}</div>
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Group({ group, columns }) {
  return (
    <tbody>
      <tr>
        <th
          scope="colgroup"
          colSpan={columns.length + 1}
          className="border-t border-oai-gray-200 px-3 pb-1 pt-4 text-left dark:border-oai-gray-800"
        >
          <span className="text-sm font-semibold text-oai-gray-800 dark:text-oai-gray-200">{copy(group.title)}</span>
          <p className={cn("mt-0.5", NOTE)}>{copy(group.description)}</p>
        </th>
      </tr>
      {group.items.map((item) => (
        <tr key={item.id} className="border-t border-oai-gray-100 dark:border-oai-gray-800/60">
          <th scope="row" className={ROW_LABEL}>
            <div>{copy(item.title)}</div>
            <p className={cn("mt-0.5", NOTE)}>{copy(item.note)}</p>
          </th>
          {columns.map((column) => (
            <td key={column.id} data-column={column.id} className={CELL}>
              <div className="flex flex-col items-center gap-1">
                <PlanMark value={item.values[column.id]} />
                {item.cells[column.id] ? <span className={NOTE}>{copy(item.cells[column.id])}</span> : null}
              </div>
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-oai-gray-200 px-3 py-2 text-[11px] text-oai-gray-500 dark:border-oai-gray-800 dark:text-oai-gray-400">
      {PLAN_VALUES.map((value) => {
        const mark = MARK[value];
        return (
          <span key={value} className="inline-flex items-center gap-1">
            <mark.Icon className={cn("h-3.5 w-3.5", mark.className)} aria-hidden />
            {copy(mark.label)}
          </span>
        );
      })}
    </div>
  );
}

/** `lookedAt` is the one column a phone shows; nothing on a wider screen, where they all are. */
export function CompareTable({ lookedAt }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const columns = columnsShown(lookedAt);
  const groups = rowsUnder(filter, needle);
  const shown = rowsShown(groups);
  return (
    <section aria-labelledby="tt-features-table" className="scroll-mt-24">
      <h2 id="tt-features-table" className="text-lg font-semibold tracking-tight">
        {copy("settings.plans.title")}
      </h2>
      <p className={cn("mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400")}>{copy("settings.plans.footnote")}</p>
      {lookedAt ? <p className={cn("mt-1", NOTE)}>{copy("features.web.oneColumn")}</p> : null}
      <Card className="mt-4 rounded-xl">
        <Toolbar filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
        <div className="mt-3 overflow-x-auto lg:overflow-visible">
          <table className={cn("tt-compare w-full border-collapse", lookedAt ? "min-w-[20rem]" : "min-w-[42rem]")}>
            <Head columns={columns} />
            {groups.map((group) => (
              <Group key={group.id} group={group} columns={columns} />
            ))}
            {shown === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={columns.length + 1} className="px-3 py-8 text-center text-sm text-oai-gray-500 dark:text-oai-gray-400">
                    {copy("features.web.searchNone")}
                  </td>
                </tr>
              </tbody>
            ) : null}
          </table>
        </div>
        <Legend />
      </Card>
    </section>
  );
}
