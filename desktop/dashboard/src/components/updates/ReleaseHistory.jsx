import React, { useMemo } from "react";
import { ArrowUpCircle, Loader2, RefreshCw } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { splitReleaseNotes } from "../../lib/release-notes";
import { summarizeRelease } from "../../lib/release-summary";
import { Button } from "../../ui/components/Button.jsx";
import { ReleaseNotes } from "./ReleaseNotes.jsx";
import { ReleaseSummary, ReleaseSummaryChips } from "./ReleaseSummary.jsx";

// How many releases are listed when there is nothing to install. The rest are
// a click away on GitHub.
export const SHOWN_RELEASES = 5;

export const TEXT_CLASS = "text-oai-gray-800 dark:text-oai-gray-200";
export const MUTED_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";
const CARD_CLASS =
  "mt-3 flex flex-col gap-3 rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/50";

export function formatDate(iso, locale) {
  const time = Date.parse(iso || "");
  return Number.isFinite(time) ? new Date(time).toLocaleDateString(locale, { dateStyle: "medium" }) : "";
}

export function formatTime(ms, locale) {
  return ms ? new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "";
}

// Asks GitHub again; the answer replaces what is shown once it arrives.
export function CheckAgainButton({ loading, onCheck, variant = "secondary", disabled = false }) {
  return (
    <Button size="sm" variant={variant} className="gap-1.5" disabled={loading || disabled} onClick={onCheck}>
      <RefreshCw className={loading ? "h-3.5 w-3.5 motion-safe:animate-spin" : "h-3.5 w-3.5"} aria-hidden />
      <span>{copy("updates.checkAgain")}</span>
    </Button>
  );
}

// The current version, then the state of the check: in flight, failed, or
// answered with a newer release or with none. `action`, when given, is what
// there is to do about a newer release on this platform.
export function CheckStatus({ loading, failed, update, hasReleases, stale, action }) {
  return (
    <>
      {loading && (
        <p role="status" className={`mt-3 flex items-center gap-2 text-sm ${MUTED_CLASS}`}>
          <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden />
          {copy("updates.checking")}
        </p>
      )}
      {!loading && failed && (
        <p role="status" className={`mt-3 text-xs leading-5 ${MUTED_CLASS}`}>
          {stale ? copy("updates.failedCached") : copy("updates.failed")}
        </p>
      )}
      {!loading && !failed && update && (
        <div role="status" className={CARD_CLASS}>
          <div className="flex items-start gap-3">
            <ArrowUpCircle size={18} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${TEXT_CLASS}`}>
                {copy("updates.available", { version: update.tag })}
              </p>
              <p className={`mt-0.5 text-xs ${MUTED_CLASS}`}>{copy("updates.availableHint")}</p>
              {action ? <div>{action}</div> : null}
            </div>
          </div>
        </div>
      )}
      {!loading && !failed && !update && hasReleases && (
        <p role="status" className={`mt-3 text-sm ${MUTED_CLASS}`}>
          {copy("updates.upToDate")}
        </p>
      )}
      {!loading && !failed && !hasReleases && (
        <p role="status" className={`mt-3 text-sm ${MUTED_CLASS}`}>
          {copy("updates.noReleases")}
        </p>
      )}
    </>
  );
}

// One release: its tag, date and summary, with the full notes folded away.
export function ReleaseEntry({ release, open, locale }) {
  const published = formatDate(release.publishedAt, locale);
  // Bilingual notes carry one language per half; show the reader's.
  const notes = splitReleaseNotes(release.body, locale);
  const summary = useMemo(
    () => {
      return notes ? summarizeRelease(notes) : null;
    },
    [notes],
  );
  return (
    <details open={open} data-release={release.tag} className="py-2">
      <summary className={`flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium ${TEXT_CLASS} [&::-webkit-details-marker]:hidden`}>
        <ChevronMarker />
        <span className="tabular-nums">{release.tag}</span>
        {published && <span className={`text-xs font-normal ${MUTED_CLASS}`}>{published}</span>}
        <ReleaseSummaryChips summary={summary} />
      </summary>
      {summary?.hasSummary && (
        <div className="mt-2 rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/40">
          <ReleaseSummary summary={summary} />
        </div>
      )}
      {notes && (
        <details className="mt-2">
          <summary className={`cursor-pointer list-none text-xs font-medium ${MUTED_CLASS} [&::-webkit-details-marker]:hidden`}>
            {copy("updates.summary.full")}
          </summary>
          <div className="mt-2 border-l-2 border-oai-gray-200 pl-3 dark:border-oai-gray-800">
            <ReleaseNotes markdown={notes} />
          </div>
        </details>
      )}
      {!notes && <p className={`mt-2 text-sm ${MUTED_CLASS}`}>{copy("updates.noNotes")}</p>}
    </details>
  );
}

function ChevronMarker() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0 transition-transform [details[open]_&]:rotate-90"
      aria-hidden
    >
      <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A list of releases, newest first, under a heading when it has one. The first
// is open unless `openFirst` says otherwise.
export function ReleaseHistory({ releases, label, openFirst = true }) {
  const locale = getCopyLocale();
  if (!releases?.length) return null;
  return (
    <div className="mt-4">
      {label && (
        <h3 className={`mb-2 text-xs font-medium uppercase tracking-wide ${MUTED_CLASS}`}>
          {label}
        </h3>
      )}
      <div className="divide-y divide-oai-gray-200/70 dark:divide-oai-gray-800/70">
        {releases.map((release, index) => (
          <ReleaseEntry key={release.tag} release={release} open={(openFirst && index === 0) || undefined} locale={locale} />
        ))}
      </div>
    </div>
  );
}
