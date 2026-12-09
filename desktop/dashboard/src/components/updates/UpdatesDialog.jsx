import React, { useEffect, useId } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, ExternalLink, X } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { RELEASES_URL } from "../../lib/release-repo";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { CheckAgainButton, CheckStatus, ReleaseHistory, SHOWN_RELEASES, formatTime, MUTED_CLASS } from "./ReleaseHistory.jsx";
import { UpdateAction } from "./UpdateAction.jsx";

const CLOSE_CLASS =
  "inline-flex size-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-oai-gray-500 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oai-gray-500 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-oai-white";
const CARD_CLASS =
  "mt-3 flex flex-col gap-3 rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-3 dark:border-oai-gray-800 dark:bg-oai-gray-900/50";
// The sheet is a column: the notes scroll inside it, and what stands under
// them stays in view.
const POPUP_CLASS =
  "relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-oai-gray-200 dark:bg-oai-gray-950 dark:ring-oai-gray-800";
const SCROLL_CLASS = "min-h-0 flex-1 overflow-y-auto overscroll-contain p-6";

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
 * there (see BadgeDetailModal). The releases themselves are drawn by the
 * same list the About section's Updates page shows.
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

  const close = () => updates.closeUpdates?.();
  // The same switch as in Settings, under About → Updates: from then on the
  // sheet stays closed after an update.
  const neverAgain = () => {
    updates.preferences?.set?.("whatsNew", false);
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
    <>
    <div data-settings-panel="cloud" className={`${SCROLL_CLASS} min-w-0`}>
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
        <p className="mt-3 flex items-center gap-2 text-sm tabular-nums text-oai-gray-800 dark:text-oai-gray-200">
          <span className={MUTED_CLASS}>{fresh.from}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-oai-gray-400" aria-hidden />
          <span className="font-semibold">{currentVersion || copy("updates.unknownVersion")}</span>
        </p>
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

      <ReleaseHistory releases={shown} label={listLabel} />

      {mode !== "fresh" && (
        <div className={`mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-oai-gray-200 pt-3 text-xs dark:border-oai-gray-800 ${MUTED_CLASS}`}>
          <span>
            {checkedAt
              ? copy("updates.lastChecked", { time: formatTime(checkedAt, locale) })
              : copy("updates.neverChecked")}
          </span>
          <span className="flex items-center gap-1">
            <CheckAgainButton variant="ghost" loading={loading} onCheck={() => updates.refresh?.()} />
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
    {/* The two ways out of "what is new", each in its own corner of the sheet:
        never again on the left, simply closed on the right. */}
    {mode === "fresh" && (
      <div className="flex items-center justify-between gap-3 border-t border-oai-gray-200 px-6 py-4 dark:border-oai-gray-800">
        <Button size="sm" variant="ghost" className="text-oai-gray-500 hover:text-oai-black dark:text-oai-gray-400 dark:hover:text-white" onClick={neverAgain}>
          {copy("updates.fresh.dontShow")}
        </Button>
        <Button size="sm" onClick={close}>
          {copy("updates.gotIt")}
        </Button>
      </div>
    )}
    </>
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
