import React, { useMemo } from "react";
import { Bug, Plus, Wrench } from "lucide-react";
import { copy } from "../../lib/copy";
import { summaryCount, summarySections, summarizeRelease } from "../../lib/release-summary";

// The three groups, in the order a release reads: what is new, what got
// better, what got fixed. A release with no itemized note shows nothing here
// and the dialog falls back to the note itself.
const GROUP_STYLE = {
  added: {
    Icon: Plus,
    className: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  improved: {
    Icon: Wrench,
    className: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  fixed: {
    Icon: Bug,
    className: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
  },
};

const TEXT_CLASS = "text-oai-gray-800 dark:text-oai-gray-200";
const MUTED_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";

/** The counts as one line, for the release list. */
export function ReleaseSummaryChips({ summary }) {
  const counts = ["added", "improved", "fixed"]
    .map((id) => ({ id, count: summaryCount(summary, id) }))
    .filter((entry) => {
      return entry.count !== 0;
    });
  if (!counts.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {counts.map(({ id, count }) => {
        const style = GROUP_STYLE[id];
        return (
          <span
            key={id}
            className={`inline-flex items-center gap-1 rounded-full bg-oai-gray-100 px-2 py-0.5 text-[11px] font-medium dark:bg-oai-gray-800 ${MUTED_CLASS}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden />
            {copy(`updates.summary.${id}`)}
            <span className="tabular-nums">{count}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * The changes in one release, grouped. `summary` may be passed in when the
 * caller already parsed the note (the release list does, for its chips).
 */
export function ReleaseSummary({ markdown, summary: provided = null }) {
  const parsed = useMemo(
    () => {
      return provided || summarizeRelease(markdown);
    },
    [provided, markdown],
  );
  const sections = summarySections(parsed);
  if (!sections.length) return null;

  return (
    <div className="space-y-3">
      {sections.map((section) => {
        const style = GROUP_STYLE[section.id];
        return (
          <section key={section.id}>
            <h4 className={`flex items-center gap-1.5 text-xs font-semibold ${TEXT_CLASS}`}>
              <style.Icon className={`h-3.5 w-3.5 shrink-0 ${style.className}`} aria-hidden />
              {copy(`updates.summary.${section.id}`)}
              <span className={`text-[11px] font-normal tabular-nums ${MUTED_CLASS}`}>{section.items.length}</span>
            </h4>
            <ul className="mt-1 space-y-1 pl-5">
              {section.items.map((item, index) => (
                <li
                  key={`${section.id}-${index}`}
                  className="relative text-xs leading-5 text-oai-gray-700 before:absolute before:-left-3 before:top-2 before:h-1 before:w-1 before:rounded-full before:bg-oai-gray-300 dark:text-oai-gray-300 dark:before:bg-oai-gray-600"
                >
                  {item}
                </li>
              ))}
              {section.truncated ? (
                <li className={`text-xs ${MUTED_CLASS}`}>
                  {copy("updates.summary.more", { count: section.truncated })}
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
