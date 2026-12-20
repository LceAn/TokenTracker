// This fork: the achievements wall as a picture, shown before it leaves — the
// name and the site it carries are on it — to be saved as a file or put on the
// clipboard. It is made on this machine; no server sees it. Saved and copied
// the way the Dashboard's share card is: by the app on macOS, by the browser
// elsewhere.
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../../../lib/copy";
import { cn } from "../../../lib/cn";
import { isNativeEmbed, isNativeWindowsApp } from "../../../lib/native-bridge.js";
import { safeWriteClipboardImage } from "../../../lib/safe-browser";
import { blobToPngDataUrl, downloadBlobAsFile } from "../../share/capture-share-card";
import { copyShareImageToClipboard, saveShareImageToDownloads } from "../../share/native-save";
import { renderAchievementsPoster } from "./achievements-poster";

const POPUP_CLASS = cn(
  "relative w-full max-w-[680px] flex flex-col",
  "rounded-2xl bg-white dark:bg-oai-gray-950",
  "shadow-2xl",
  "ring-1 ring-oai-gray-200 dark:ring-oai-gray-800 overflow-hidden",
  "dark:border-t dark:border-white/[0.08]",
);

const ACTION = "rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-200 active:scale-[0.98] disabled:cursor-default disabled:opacity-60";
const PRIMARY = cn(ACTION, "bg-oai-brand-600 text-white hover:bg-oai-brand-700 disabled:hover:bg-oai-brand-600");
const SECONDARY = cn(
  ACTION,
  "border border-oai-gray-200 text-oai-gray-700 hover:bg-oai-gray-100 disabled:hover:bg-transparent",
  "dark:border-oai-gray-800 dark:text-oai-gray-200 dark:hover:bg-oai-gray-900 dark:disabled:hover:bg-transparent",
);

const WORKING = { status: "working", blob: null };

function ShareBody({ data, onClose }) {
  const canvas = useRef(null);
  const timer = useRef(null);
  const [picture, setPicture] = useState(WORKING);
  const [busy, setBusy] = useState(null);
  const [said, setSaid] = useState(null);
  const [attempt, setAttempt] = useState(0);

  // Made once for each opening, and once more for each try, on the canvas the
  // page shows, which is read back as the file: what is seen is what is saved.
  useEffect(() => {
    let active = true;
    setPicture(WORKING);
    setBusy(null);
    renderAchievementsPoster(canvas.current, data)
      .then((blob) => {
        if (active) setPicture({ status: "ready", blob });
      })
      .catch(() => {
        if (active) setPicture({ status: "failed", blob: null });
      });
    return () => {
      active = false;
    };
  }, [data, attempt]);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  // What came of saving or copying, said under the buttons for a moment.
  const say = useCallback((text, kind) => {
    if (timer.current) window.clearTimeout(timer.current);
    setSaid({ text, kind });
    timer.current = window.setTimeout(() => setSaid(null), 2800);
  }, []);

  const handleDownload = useCallback(async () => {
    if (busy || !picture.blob) return;
    setBusy("download");
    let ok = false;
    try {
      const filename = `tokentracker-achievements-${Date.now()}.png`;
      // Opening a blob address in the macOS app would leave the dashboard: the file is handed to the app instead.
      if (isNativeEmbed()) {
        const dataUrl = await blobToPngDataUrl(picture.blob);
        ok = dataUrl ? (await saveShareImageToDownloads(dataUrl, filename)).ok : false;
      } else {
        ok = downloadBlobAsFile(picture.blob, filename);
      }
    } catch {
      ok = false;
    }
    say(copy(ok ? "share.toast.downloaded" : "share.toast.failed"), ok ? "success" : "error");
    setBusy(null);
  }, [busy, picture.blob, say]);

  const handleCopy = useCallback(async () => {
    if (busy || !picture.blob) return;
    setBusy("copy");
    let ok = false;
    if (isNativeEmbed()) {
      const dataUrl = await blobToPngDataUrl(picture.blob);
      ok = dataUrl ? (await copyShareImageToClipboard(dataUrl)).ok : false;
    } else {
      ok = await safeWriteClipboardImage(picture.blob);
    }
    say(copy(ok ? "share.toast.copied" : "share.toast.failed"), ok ? "success" : "error");
    setBusy(null);
  }, [busy, picture.blob, say]);

  const ready = picture.status === "ready";
  const locked = busy !== null || !ready;
  // What the picture carries, said under the title: a name and a site, a site alone, or neither.
  const note = copy(data.site ? (data.name ? "achievements.share.note" : "achievements.share.note_anon") : "achievements.share.note_plain");
  return (
    <div className="flex flex-col px-5 pb-5 pt-4 sm:px-6">
      <div className="flex w-full items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold tracking-tight text-oai-black dark:text-white">
            {copy("achievements.share.title")}
          </h2>
          <p className="mt-0.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">{note}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={copy("achievements.modal.close")}
          className="shrink-0 rounded-md p-1.5 text-oai-gray-400 transition-colors hover:bg-oai-gray-100 hover:text-oai-gray-700 dark:hover:bg-oai-gray-900 dark:hover:text-oai-gray-200"
        >
          <X size={16} />
        </button>
      </div>

      <div
        data-achievements-share-view
        data-picture={picture.status}
        className={cn(
          "mt-4 overflow-hidden rounded-xl bg-oai-gray-50 ring-1 ring-oai-gray-200 dark:bg-oai-gray-900 dark:ring-oai-gray-800",
          ready ? null : "flex h-48 items-center justify-center sm:h-64",
        )}
      >
        <canvas
          ref={canvas}
          role="img"
          aria-label={copy("achievements.share.title")}
          className={ready ? "block h-auto w-full" : "hidden"}
        />
        {picture.status === "working" ? (
          <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy("achievements.share.working")}</p>
        ) : null}
        {picture.status === "failed" ? (
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <p className="text-sm text-oai-gray-600 dark:text-oai-gray-300">{copy("achievements.share.failed")}</p>
            <button type="button" onClick={() => setAttempt(attempt + 1)} className={SECONDARY}>
              {copy("achievements.share.retry")}
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" data-achievements-share-copy onClick={handleCopy} disabled={locked} className={SECONDARY}>
          {copy("achievements.share.copy")}
        </button>
        <button type="button" data-achievements-share-download onClick={handleDownload} disabled={locked} className={PRIMARY}>
          {copy("achievements.share.download")}
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        data-achievements-share-said={said ? said.kind : undefined}
        className={cn(
          "mt-3 min-h-5 text-right text-xs",
          said?.kind === "error" ? "text-red-600 dark:text-red-400" : "text-oai-gray-500 dark:text-oai-gray-400",
        )}
      >
        {said ? said.text : null}
      </p>
    </div>
  );
}

/**
 * The achievements share image, over the achievements page.
 *
 * Web/macOS: base-ui Dialog portaled to body, as the badge detail is, above it
 * too should one still be open. Windows WebView2: inline, where a body portal
 * with position:fixed breaks the transparent composition.
 *
 * `data` is what `buildAchievementsPoster` made: whose badges, on which site,
 * in the colours of the theme the page wears.
 */
export function AchievementsShareDialog({ open, data, onClose }) {
  const inline = isNativeWindowsApp();

  useEffect(() => {
    if (!inline || !open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inline, open, onClose]);

  if (!open || !data) return null;

  if (inline) {
    return (
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
        <div className={POPUP_CLASS}>
          <ShareBody data={data} onClose={onClose} />
        </div>
      </div>
    );
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(show) => {
        if (!show) onClose?.();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="cost-modal-backdrop z-[110]" />
        <Dialog.Viewport className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <Dialog.Popup className={cn("cost-modal-popup", POPUP_CLASS)}>
            <Dialog.Title render={<h2 className="sr-only" />}>{copy("achievements.share.title")}</Dialog.Title>
            <ShareBody data={data} onClose={onClose} />
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default AchievementsShareDialog;
