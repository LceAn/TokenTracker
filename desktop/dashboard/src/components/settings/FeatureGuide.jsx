import React from "react";
import {
  AppWindow,
  Cat,
  Cloud,
  Coins,
  ExternalLink,
  Gauge,
  LayoutDashboard,
  MessagesSquare,
  Monitor,
  Puzzle,
  ShieldCheck,
  Terminal,
  Trophy,
} from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { FEATURE_FACTS } from "../../lib/feature-facts";
import { FORK_FEATURES, UPSTREAM_PULL_NUMBERS, UPSTREAM_PULLS_REPO } from "../../lib/fork-features";
import { UPSTREAM_FEATURES, UPSTREAM_FEATURE_FACTS } from "../../lib/upstream-features";
import { useUpstreamPullRequests } from "../../hooks/use-upstream-pull-requests.js";
import { Badge } from "../../ui/components/Badge.jsx";
import { SectionCard } from "./Controls.jsx";

// The feature guide, the second page of About: what the original project does,
// what this fork adds, and where each addition stands with the original
// project. Everything it shows comes from three lists — upstream-features.js,
// fork-features.js and feature-facts.js — and the pull requests' state from
// GitHub when it can be reached.
const GROUP_ICONS = {
  LayoutDashboard,
  Coins,
  Gauge,
  MessagesSquare,
  Puzzle,
  Cloud,
  Trophy,
  Monitor,
  AppWindow,
  Cat,
  Terminal,
  ShieldCheck,
};

const TITLE_CLASS = "text-sm font-semibold text-oai-gray-800 dark:text-oai-gray-200";
const TEXT_CLASS = "mt-0.5 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400";
const MUTED_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";
const LINK_CLASS =
  "inline-flex items-center gap-1 font-medium text-oai-gray-700 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:text-oai-gray-300 dark:hover:text-white";
const CELL_CLASS = "px-3 py-2 align-middle text-xs text-oai-gray-700 dark:text-oai-gray-300";
const HEAD_CELL_CLASS = "px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400";

// The badge colour of each state; the words come from the copy registry.
const STATE_VARIANT = {
  merged: "success",
  open: "warning",
  closed: "secondary",
  planned: "info",
  fork: "info",
};

function formatTime(ms, locale) {
  return ms ? new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "";
}

// What the state column shows: GitHub's answer, else the state recorded with
// the addition; "fork" for one that was never proposed.
function stateOf(item, pull) {
  if (typeof item.upstream !== "number") return item.upstream === "planned" ? "planned" : "fork";
  return pull?.state || item.upstreamState || "open";
}

function UpstreamGroup({ group }) {
  const Icon = GROUP_ICONS[group.icon];
  const facts = (UPSTREAM_FEATURE_FACTS[group.id] || (() => ({})))(FEATURE_FACTS);
  return (
    <li className="flex gap-3 rounded-lg border border-oai-gray-200 p-3 dark:border-oai-gray-800">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-oai-gray-400" aria-hidden />
      <div className="min-w-0">
        <h3 className={TITLE_CLASS}>{copy(`settings.features.upstream.${group.id}.title`)}</h3>
        <p className={TEXT_CLASS}>{copy(`settings.features.upstream.${group.id}.description`, facts)}</p>
      </div>
    </li>
  );
}

function ForkItem({ item, number }) {
  return (
    <li className="flex gap-3 py-3">
      <span
        aria-hidden
        className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-oai-gray-100 text-xs font-semibold tabular-nums text-oai-gray-600 dark:bg-oai-gray-800 dark:text-oai-gray-300"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className={TITLE_CLASS}>{copy(item.title)}</h3>
          {item.kind === "fix" && (
            <Badge variant="secondary" size="sm">{copy("settings.features.kind.fix")}</Badge>
          )}
          <span className="flex flex-wrap gap-1">
            {item.platforms.map((platform) => (
              <Badge key={platform} variant="info" size="sm">{copy(`settings.features.platform.${platform}`)}</Badge>
            ))}
          </span>
        </div>
        <p className={TEXT_CLASS}>{copy(item.description, FEATURE_FACTS)}</p>
      </div>
    </li>
  );
}

function PullRequestCell({ item, pull }) {
  const number = typeof item.upstream === "number" ? item.upstream : null;
  const hasPage = Boolean(pull && pull.url);
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {hasPage && (
        <a href={pull.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS} title={pull.title || undefined}>
          #{number}
          <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      )}
      {!hasPage && number !== null && <span>#{number}</span>}
      {number === null && <span className={MUTED_CLASS}>{copy("settings.features.pulls.none")}</span>}
    </span>
  );
}

function StateCell({ state }) {
  return (
    <Badge variant={STATE_VARIANT[state] || "info"} size="sm">
      {copy(`settings.features.prState.${state}`)}
    </Badge>
  );
}

function PullRow({ item, pull }) {
  return (
    <tr className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/70">
      <td className={CELL_CLASS}>{copy(item.title)}</td>
      <td className={CELL_CLASS}>
        <PullRequestCell item={item} pull={pull} />
      </td>
      <td className={CELL_CLASS}>
        <StateCell state={stateOf(item, pull)} />
      </td>
    </tr>
  );
}

function PullStateNote({ active, status, source, checkedAt, locale }) {
  if (!active) return null;
  let key = "settings.features.pulls.live";
  if (status === "idle" || status === "loading") key = "settings.features.pulls.loading";
  if (status === "error") key = "settings.features.pulls.offline";
  if (status === "ready" && source === "cache") key = "settings.features.pulls.cached";
  return (
    <p role="status" className={`px-3 pb-3 text-xs ${MUTED_CLASS}`}>
      {copy(key, { time: formatTime(checkedAt, locale) })}
    </p>
  );
}

/**
 * The feature guide. `active` false — another Settings page is showing — keeps
 * it from asking GitHub; the answer already in storage still shows.
 */
export function FeatureGuide({ active = true } = {}) {
  const pulls = useUpstreamPullRequests({ repo: UPSTREAM_PULLS_REPO, numbers: UPSTREAM_PULL_NUMBERS, enabled: active });
  const locale = getCopyLocale();
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">{copy("settings.features.intro")}</p>

      <SectionCard title={copy("settings.features.upstream.title")} subtitle={copy("settings.features.upstream.subtitle")}>
        <ul className="grid gap-3 py-3 sm:grid-cols-2">
          {UPSTREAM_FEATURES.map((group) => (
            <UpstreamGroup key={group.id} group={group} />
          ))}
        </ul>
      </SectionCard>

      <SectionCard title={copy("settings.features.fork.title")} subtitle={copy("settings.features.fork.subtitle")}>
        <ol className="divide-y divide-oai-gray-200/70 px-3 dark:divide-oai-gray-800/70">
          {FORK_FEATURES.map((item, index) => (
            <ForkItem key={item.id} item={item} number={index + 1} />
          ))}
        </ol>
      </SectionCard>

      <SectionCard title={copy("settings.features.pulls.title")} subtitle={copy("settings.features.pulls.subtitle")}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL_CLASS}>{copy("settings.features.pulls.feature")}</th>
                <th scope="col" className={HEAD_CELL_CLASS}>{copy("settings.features.pulls.request")}</th>
                <th scope="col" className={HEAD_CELL_CLASS}>{copy("settings.features.pulls.state")}</th>
              </tr>
            </thead>
            <tbody>
              {FORK_FEATURES.map((item) => (
                <PullRow key={item.id} item={item} pull={pulls.byNumber.get(item.upstream)} />
              ))}
            </tbody>
          </table>
        </div>
        <PullStateNote
          active={active}
          status={pulls.status}
          source={pulls.source}
          checkedAt={pulls.checkedAt}
          locale={locale}
        />
      </SectionCard>
    </div>
  );
}
