import React from "react";
import { ExternalLink } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { UPSTREAM_PULLS_REPO, countPulls, pullKind, pullScope, pullSubject } from "../../lib/fork-pulls";
import { useForkPulls } from "../../hooks/use-fork-pulls.js";
import { Badge } from "../../ui/components/Badge.jsx";
import { SectionCard } from "./Controls.jsx";

// A page of About: everything this fork has proposed to the original
// project, in one table. It used to sit under the feature list; on its own it
// can show every pull request rather than only the ones a feature points at.

const STATE_VARIANT = { merged: "success", open: "warning", closed: "secondary" };
const KIND_VARIANT = { feature: "info", fix: "warning", docs: "secondary", chore: "secondary", other: "secondary" };

const CELL = "px-3 py-2 align-middle text-xs text-oai-gray-700 dark:text-oai-gray-300";
const HEAD = "px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400";
const MUTED = "text-oai-gray-500 dark:text-oai-gray-400";
const LINK = "inline-flex items-center gap-1 font-medium text-oai-gray-800 underline-offset-2 hover:underline dark:text-oai-gray-200";

function formatDate(iso, locale) {
  const time = Date.parse(iso || "");
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

function StateBadge({ state }) {
  return (
    <Badge variant={STATE_VARIANT[state] || "secondary"} size="sm">
      {copy(`settings.pulls.state.${state}`)}
    </Badge>
  );
}

function KindBadge({ kind }) {
  return (
    <Badge variant={KIND_VARIANT[kind] || "secondary"} size="sm">
      {copy(`settings.pulls.kind.${kind}`)}
    </Badge>
  );
}

function Note({ status, source, checkedAt, locale }) {
  let key = "settings.pulls.note.live";
  if (status === "loading") key = "settings.pulls.note.loading";
  if (status === "offline" || source === "builtin") key = "settings.pulls.note.offline";
  if (source === "cache") key = "settings.pulls.note.cached";
  const time = checkedAt
    ? new Date(checkedAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
    : "";
  return (
    <p role="status" className={`px-3 pb-3 text-[11px] leading-4 ${MUTED}`}>
      {copy(key, { time })}
    </p>
  );
}

export function PullRequestsPage({ active = true } = {}) {
  const { status, source, pulls, checkedAt } = useForkPulls({ enabled: active });
  const locale = getCopyLocale();
  const counts = countPulls(pulls);
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300">
        {copy("settings.pulls.intro", { repo: UPSTREAM_PULLS_REPO })}
      </p>

      <SectionCard
        title={copy("settings.pulls.title")}
        subtitle={copy("settings.pulls.subtitle")}
        action={
          <a
            href={`https://github.com/${UPSTREAM_PULLS_REPO}/pulls?q=is%3Apr+author%3ALceAn`}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium underline-offset-2 hover:underline ${MUTED}`}
          >
            {copy("settings.pulls.openOnGithub")}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5 px-3 pt-3">
          <Badge variant="secondary" size="sm">
            {copy("settings.pulls.count.total", { count: counts.total })}
          </Badge>
          <Badge variant="success" size="sm">
            {copy("settings.pulls.count.merged", { count: counts.merged })}
          </Badge>
          <Badge variant="warning" size="sm">
            {copy("settings.pulls.count.open", { count: counts.open })}
          </Badge>
          {counts.closed ? (
            <Badge variant="secondary" size="sm">
              {copy("settings.pulls.count.closed", { count: counts.closed })}
            </Badge>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="tt-pulls-table mt-2 w-full min-w-[36rem] border-collapse">
            <thead>
              <tr className="border-y border-oai-gray-200 dark:border-oai-gray-800">
                <th scope="col" className={`${HEAD} w-16`}>{copy("settings.pulls.column.number")}</th>
                <th scope="col" className={HEAD}>{copy("settings.pulls.column.title")}</th>
                <th scope="col" className={`${HEAD} w-20`}>{copy("settings.pulls.column.kind")}</th>
                <th scope="col" className={`${HEAD} w-28`}>{copy("settings.pulls.column.state")}</th>
                <th scope="col" className={`${HEAD} w-28`}>{copy("settings.pulls.column.date")}</th>
              </tr>
            </thead>
            <tbody>
              {pulls.map((pull) => (
                <tr key={pull.number} className="border-b border-oai-gray-100 last:border-0 dark:border-oai-gray-800/60">
                  <td className={`${CELL} tabular-nums`}>
                    <a href={pull.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                      #{pull.number}
                    </a>
                  </td>
                  <td className={CELL}>
                    <a href={pull.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {pullScope(pull.title) ? (
                        <span className={`mr-1.5 font-mono text-[11px] ${MUTED}`}>{pullScope(pull.title)}</span>
                      ) : null}
                      {pullSubject(pull.title)}
                    </a>
                  </td>
                  <td className={CELL}>
                    <KindBadge kind={pullKind(pull.title)} />
                  </td>
                  <td className={CELL}>
                    <StateBadge state={pull.state} />
                  </td>
                  <td className={`${CELL} whitespace-nowrap`}>{formatDate(pull.createdAt, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note status={status} source={source} checkedAt={checkedAt} locale={locale} />
      </SectionCard>
    </div>
  );
}
