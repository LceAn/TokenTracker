import React, { useEffect, useId, useMemo } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowUpCircle, Download, ExternalLink, Loader2, RefreshCw, X } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { RELEASES_URL } from "../../lib/release-repo";
import { splitReleaseNotes } from "../../lib/release-notes";
import { summarizeRelease } from "../../lib/release-summary";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { ReleaseNotes } from "./ReleaseNotes.jsx";
import { ReleaseSummary, ReleaseSummaryChips } from "./ReleaseSummary.jsx";

// How many releases the history lists when there is nothing to install. The
// rest are a click away on GitHub.
const SHOWN_RELEASES = 5;

const CLOSE_CLASS =
  "inline-flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oai-gray-500 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-oai-white";
const TEXT_CLASS = "text-oai-gray-800 dark:text-oai-gray-200";
const MUTED_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";
const CARD_CLASS =
  "mt-3 flex flex-col gap-3 rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/50";
const POPUP_CLASS =
  "relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-950 dark:ring-oai-gray-800";

function formatDate(iso, locale) {
  const time = Date.parse(iso || "");
  return Number.isFinite(time) ? new Date(time).toLocaleDateString(locale, { dateStyle: "medium" }) : "";
}

function formatTime(ms, locale) {
  return ms ? new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : "";
}

// The state of the Windows app's own download, as its tray reports it.
function DownloadProgress({ percent }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={copy("updates.downloadingPercent", { percent })} className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-oai-gray-200 dark:bg-oai-gray-800">
      <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${percent}%` }} />
    </div>
  );
}

// What there is to do about the update on this platform.
function UpdateAction({ update, native, close }) {
  if (native.available && typeof native.runAction === "function") {
    const settings = native.settings || {};
    const stage = typeof settings.updateStage === "string" ? settings.updateStage : "";
    // A Windows tray that reports its stages: download in the background,
    // then restart into the installer when the reader says so.
    if (isNativeWindowsApp() && stage) {
      if (stage === "downloading") {
        return (
          <div className="mt-1">
            <p role="status" className={`text-sm ${MUTED_CLASS}`}>
              {copy("updates.downloadingPercent", { percent: Number(settings.updateProgress) || 0 })}
            </p>
            <DownloadProgress percent={Number(settings.updateProgress) || 0} />
          </div>
        );
      }
      if (stage === "ready") {
        return (
          <Button size="sm" onClick={() => native.runAction("installUpdate")}>
            {copy("updates.restartToUpdate")}
          </Button>
        );
      }
      if (stage === "installing") {
        return (
          <p role="status" className={`text-sm ${MUTED_CLASS}`}>
            {copy("updates.installingNow")}
          </p>
        );
      }
      return (
        <Button size="sm" onClick={() => native.runAction("downloadUpdate")}>
          {copy("updates.downloadUpdate")}
        </Button>
      );
    }
    // Another native host, or a tray that does not report stages: the app's
    // own update flow takes over from here.
    return (
      <Button size="sm" onClick={() => { native.runAction("checkForUpdates"); close(); }}>
        {copy("updates.updateInApp")}
      </Button>
    );
  }
  if (update?.htmlUrl) {
    return (
      <Button as="a" href={update.htmlUrl} target="_blank" rel="noopener noreferrer" size="sm" className="gap-1.5 no-underline">
        <Download className="h-3.5 w-3.5" aria-hidden />
        {copy("updates.download")}
      </Button>
    );
  }
  return null;
}

// The current version, then the state of the check: in flight, failed, or
// answered with a newer release or with none.
function CheckStatus({ loading, failed, update, hasReleases, stale }) {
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
              {action && <div>{action}</div>}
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

function ReleaseEntry({ release, open, locale }) {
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

/**
 * What is new, in three shapes. With an update to install it is the sheet
 * that decides it: "Update to vX" over the changes of every version between
 * the one running and the newest, and the action for this platform. Right
 * after an update it shows the new version's changes once. Otherwise it is
 * the history: the latest releases in the reader's language.
 *
 * The data comes from `updates` (the value of useAppUpdates). In an app with
 * a native updater the action hands over to it. Windows renders the dialog
 * inline rather than portaled, since overlays on the page root do not present
 * there (see BadgeDetailModal).
 */
export function UpdatesDialog({ updates: provided = null }) {
  const context = useUpdates();
  const updates = provided || context;
  const native = useNativeSettings();
  const inline = isNativeWindowsApp();
  const titleId = useId();
  const open = provided ? provided.open : updates.open;
  const { loading, failed, checkedAt, releases, update, since, currentVersion, fresh } = updates;
  const locale = getCopyLocale();

  useEffect(() => {
    if (!inline || !open) {
      return undefined;
    }
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        updates.closeUpdates?.();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inline, open, updates]);

  if (!open) {
    return null;
  }

  const close = () => {
    updates.closeUpdates?.();
  };
  const mode = fresh ? "fresh" : update ? "update" : "history";
  // The update sheet lists each version the reader would cross; when the
  // list of them has not arrived, at least the newest.
  const shown = mode === "update"
    ? (since.length ? since : [update])
    : mode === "fresh"
      ? [fresh.release]
      : releases.slice(0, SHOWN_RELEASES);
  const hasReleases = releases.length !== 0;
  const Title = inline ? "h2" : Dialog.Title;

  const title = mode === "update"
    ? copy("updates.updateTo", { version: update.tag })
    : mode === "fresh"
      ? copy("updates.updatedTo", { version: currentVersion || copy("updates.unknownVersion") })
      : copy("updates.title");
  const subtitle = mode === "update"
    ? copy("updates.youAreOn", { version: currentVersion || copy("updates.unknownVersion") })
    : mode === "fresh"
      ? copy("updates.updatedFrom", { version: fresh.from })
      : copy("updates.current", { version: currentVersion || copy("updates.unknownVersion") });
  // Named only when more than one version is crossed: with one, the entry
  // below already says which.
  const listLabel = mode === "update"
    ? (shown.length > 1 ? copy("updates.changesSince", { from: currentVersion || copy("updates.unknownVersion"), to: update.tag }) : "")
    : mode === "fresh"
      ? ""
      : copy("updates.recent");

  const body = (
    <div data-settings-panel="cloud" className="min-w-0">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-4">
        <Title id={titleId} className="min-w-0 text-lg font-semibold text-oai-black dark:text-oai-white">
          {title}
        </Title>
        {inline && (
          <button type="button" onClick={close} aria-label={copy("shared.dialog.close")} className={CLOSE_CLASS}>
            <X size={18} aria-hidden />
          </button>
        )}
        {!inline && (
          <Dialog.Close aria-label={copy("shared.dialog.close")} className={CLOSE_CLASS}>
            <X size={18} aria-hidden />
          </Dialog.Close>
        )}
      </div>

      <p className={`text-xs ${MUTED_CLASS}`}>{subtitle}</p>

      {mode === "fresh" && (
        <Button size="sm" className="mt-3" onClick={close}>
          {copy("updates.gotIt")}
        </Button>
      )}
      {mode === "update" && (
        <div className={CARD_CLASS}>
          <UpdateAction update={update} native={native} close={close} />
        </div>
      )}
      {mode === "history" && (
        <CheckStatus
          loading={loading}
          failed={failed}
          update={update}
          hasReleases={hasReleases}
          stale={hasReleases}
        />
      )}

      {shown.length ? (
        <div className="mt-4">
          {listLabel && (
            <h3 className={`mb-2 text-xs font-medium uppercase tracking-wide ${MUTED_CLASS}`}>
              {listLabel}
            </h3>
          )}
          <div className="divide-y divide-oai-gray-200/70 dark:divide-oai-gray-800/70">
            {shown.map((release, index) => (
              <ReleaseEntry key={release.tag} release={release} open={index === 0 || undefined} locale={locale} />
            ))}
          </div>
        </div>
      ) : null}

      {mode !== "fresh" && (
        <div className={`mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-oai-gray-200 pt-3 text-xs dark:border-oai-gray-800 ${MUTED_CLASS}`}>
          <span>
            {checkedAt
              ? copy("updates.lastChecked", { time: formatTime(checkedAt, locale) })
              : copy("updates.neverChecked")}
          </span>
          <span className="flex items-center gap-1">
            <Button size="sm" variant="ghost" className="gap-1.5" disabled={loading} onClick={() => updates.refresh?.()}>
              <RefreshCw className={loading ? "h-3.5 w-3.5 motion-safe:animate-spin" : "h-3.5 w-3.5"} aria-hidden />
              {copy("updates.checkAgain")}
            </Button>
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:hover:text-white"
            >
              {copy("updates.allReleases")}
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </span>
        </div>
      )}
    </div>
  );

  if (inline) {
    return (
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={close} aria-hidden />
        <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={POPUP_CLASS}>
          {body}
        </div>
      </div>
    );
  }

  return (
    <Dialog.Root open onOpenChange={(next) => {
      if (!next) close();
    }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center p-4">
          <Dialog.Popup aria-modal="true" className={POPUP_CLASS}>
            {body}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
