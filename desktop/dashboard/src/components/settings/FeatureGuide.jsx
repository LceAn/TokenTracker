import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleDashed,
  CloudDownload,
  Copy,
  ExternalLink,
  Globe,
  LayoutGrid,
  Merge,
  Minus,
  MousePointerClick,
  Server,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import { Link } from "react-router-dom";
import { copy } from "../../lib/copy";
import { siteUrl } from "../../lib/config";
import { FEATURES_URL, FORK_SITE_URL, LATEST_RELEASE_URL } from "../../lib/release-repo";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { CHOICES, HIGHLIGHTS, PLAN_COLUMNS, PLAN_GROUPS, PLAN_VALUES } from "../../lib/plan-comparison";
import { Button } from "../../ui/components/Button.jsx";
import { SectionCard } from "./Controls.jsx";

// The feature guide: what this fork adds, and the three ways to run Token
// Tracker side by side, one row per capability. It is a page of About in the
// app and, as /features, a public page of the fork's instance — the page to
// send people to instead of saying it all again.
//
// It reads top to bottom as one argument: the highlights worth naming first,
// then the table that answers "does this one have it" (a check, a half mark or
// a dash answers faster than a paragraph), then which way is for whom. Each
// row of the table says in one line what the capability is, and a cell that
// would mislead by its mark alone says why.
//
// Data lives in lib/plan-comparison.js; the words come from the copy registry
// in the reader's language.

const CELL = "px-3 py-2.5 text-center align-middle";
const ROW_LABEL = "px-3 py-2.5 text-left align-middle text-xs text-oai-gray-700 dark:text-oai-gray-300";
const HEAD = "px-3 pb-2 pt-3 text-center align-bottom";
const NOTE = "text-[11px] leading-4 text-oai-gray-500 dark:text-oai-gray-400";
const CARD = "rounded-lg border border-oai-gray-200 p-4 dark:border-oai-gray-800";
const TITLE = "text-sm font-semibold text-oai-gray-800 dark:text-oai-gray-200";

const MARK = {
  yes: { Icon: Check, label: "settings.plans.value.yes", className: "text-emerald-600 dark:text-emerald-400" },
  partial: { Icon: CircleDashed, label: "settings.plans.value.partial", className: "text-sky-600 dark:text-sky-400" },
  no: { Icon: Minus, label: "settings.plans.value.no", className: "text-oai-gray-300 dark:text-oai-gray-600" },
};

const HIGHLIGHT_ICONS = {
  pick: MousePointerClick,
  hosted: Globe,
  own: Server,
  badges: BadgeCheck,
  history: CloudDownload,
  merge: Merge,
  updates: SlidersHorizontal,
  prices: Tag,
  layout: LayoutGrid,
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
        <div className={`mt-0.5 ${NOTE}`}>{copy(column.hint)}</div>
      </div>
    </th>
  );
}

function Highlights() {
  return (
    <section aria-labelledby="tt-feature-highlights">
      <h2 id="tt-feature-highlights" className={TITLE}>{copy("features.highlights")}</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {HIGHLIGHTS.map((item) => {
          const Icon = HIGHLIGHT_ICONS[item.icon];
          return (
            <li key={item.id} className={CARD}>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oai-gray-100 text-oai-gray-600 dark:bg-oai-gray-900 dark:text-oai-gray-300">
                  <Icon size={16} aria-hidden />
                </span>
                <h3 className={TITLE}>{copy(`features.highlight.${item.id}.title`)}</h3>
              </div>
              <p className="mt-2.5 text-xs leading-5 text-oai-gray-600 dark:text-oai-gray-300">
                {copy(`features.highlight.${item.id}.body`)}
              </p>
              <p className={`mt-2 ${NOTE}`}>{copy("features.since", { version: item.since })}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ComparisonTable() {
  return (
    <SectionCard title={copy("settings.plans.title")} subtitle={copy("settings.plans.subtitle")}>
      <div className="overflow-x-auto px-1 py-3">
        <table className="w-full min-w-[42rem] border-collapse">
          <thead>
            <tr>
              <th scope="col" className="w-[42%] px-3 pb-2 pt-3 text-left align-bottom">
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
                  <span className={TITLE}>{copy(group.title)}</span>
                  <p className={`mt-0.5 ${NOTE}`}>{copy(group.description)}</p>
                </th>
              </tr>
              {group.items.map((item) => (
                <tr key={item.id} className="border-t border-oai-gray-100 dark:border-oai-gray-800/60">
                  <th scope="row" className={`${ROW_LABEL} font-normal`}>
                    <div>{copy(item.title)}</div>
                    <p className={`mt-0.5 ${NOTE}`}>{copy(item.note)}</p>
                  </th>
                  {PLAN_COLUMNS.map((column) => (
                    <td key={column.id} className={`${CELL} min-w-[7rem]`}>
                      <div className="flex flex-col items-center gap-1">
                        <Mark value={item.values[column.id]} />
                        {item.cells[column.id] ? <span className={NOTE}>{copy(item.cells[column.id])}</span> : null}
                      </div>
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
  );
}

// In the app the reader already has it, so the first way has no step to take.
function ChoiceAction({ action, publicPage }) {
  const label = copy(action.label);
  if (action.to) {
    return (
      <Button as={Link} to={action.to} variant="secondary" size="sm" className="no-underline">
        {label}
        <ArrowRight size={14} className="ml-2" aria-hidden />
      </Button>
    );
  }
  if (action.href === "release" && !publicPage) return null;
  const href = action.href === "release" ? LATEST_RELEASE_URL : FORK_SITE_URL;
  return (
    <Button as="a" href={href} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" className="no-underline">
      {label}
      <ExternalLink size={14} className="ml-2" aria-hidden />
    </Button>
  );
}

function Choices({ publicPage }) {
  return (
    <section aria-labelledby="tt-feature-choices">
      <h2 id="tt-feature-choices" className={TITLE}>{copy("features.choose.title")}</h2>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {CHOICES.map((choice) => (
          <li key={choice.id} className={`${CARD} flex flex-col`}>
            <h3 className={TITLE}>{copy(`features.choose.${choice.id}.title`)}</h3>
            <p className="mt-2 flex-1 text-xs leading-5 text-oai-gray-600 dark:text-oai-gray-300">
              {copy(`features.choose.${choice.id}.body`)}
            </p>
            <div className="mt-4">
              <ChoiceAction action={choice.action} publicPage={publicPage} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Copies the address of the public page. Where the clipboard is refused the
// address is laid out to be copied by hand, rather than nothing happening.
function SharePage({ url }) {
  const [state, setState] = useState("idle");
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const share = async () => {
    clearTimeout(timer.current);
    if (!(await safeWriteClipboard(url))) {
      setState("shown");
      return;
    }
    setState("copied");
    timer.current = setTimeout(() => setState("idle"), 2000);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" onClick={share}>
        <Copy size={14} aria-hidden />
        <span className="ml-2" aria-live="polite">
          {state === "copied" ? copy("features.shareCopied") : copy("features.share")}
        </span>
      </Button>
      {state === "shown" ? <code className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{url}</code> : null}
    </div>
  );
}

export function FeatureGuide({ publicPage = false }) {
  return (
    <div className="space-y-6">
      <p className={`text-oai-gray-700 dark:text-oai-gray-300 ${publicPage ? "max-w-3xl text-base leading-7" : "text-sm leading-6"}`}>
        {copy("settings.plans.intro")}
      </p>

      <Highlights />
      <ComparisonTable />
      <Choices publicPage={publicPage} />

      <div className="flex flex-wrap items-start justify-between gap-3 border-t border-oai-gray-200 pt-4 dark:border-oai-gray-800">
        <p className="min-w-[16rem] flex-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.plans.footnote")}
        </p>
        {/* The page of the site in hand; from the app, the fork's own. */}
        <SharePage url={publicPage ? siteUrl("/features") : FEATURES_URL} />
      </div>
    </div>
  );
}
