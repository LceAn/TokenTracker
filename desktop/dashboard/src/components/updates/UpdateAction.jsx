import React from "react";
import { Download } from "lucide-react";
import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { Button } from "../../ui/components/Button.jsx";
import { MUTED_CLASS } from "./ReleaseHistory.jsx";

// The state of the Windows app's own download, as its tray reports it.
function DownloadProgress({ percent }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={copy("updates.downloadingPercent", { percent })} className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-oai-gray-200 dark:bg-oai-gray-800">
      <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * What there is to do about a newer release on this platform: the app's own
 * updater where there is one, otherwise the download. `close` is called when
 * the updater takes over and the dialog showing this can go; a page has
 * nothing to close and leaves it out.
 *
 * @param {object} props
 * @param {object} props.update - the newer release, with its page on GitHub.
 * @param {object} props.native - the value of useNativeSettings.
 * @param {() => void} [props.close]
 */
export function UpdateAction({ update, native, close }) {
  if (native.available && typeof native.runAction === "function") {
    const settings = native.settings || {};
    const stage = typeof settings.updateStage === "string" ? settings.updateStage : "";
    // A dashboard-only package keeps both the tray and the server running.
    if (isNativeWindowsApp() && stage) {
      const bytes = Number(settings.updateBytes);
      const full = Number(settings.updateFullBytes);
      const size = 0 < bytes && bytes < full ? (
        <p className={`text-xs ${MUTED_CLASS}`}>
          {copy("updates.smallerPackage", { size: (bytes / 1e6).toFixed(1), full: (full / 1e6).toFixed(1) })}
        </p>
      ) : null;
      if (stage === "downloading") {
        return (
          <div className="mt-1">
            <p role="status" className={`text-sm ${MUTED_CLASS}`}>
              {copy("updates.downloadingPercent", { percent: Number(settings.updateProgress) || 0 })}
            </p>
            <DownloadProgress percent={Number(settings.updateProgress) || 0} />
            {size}
          </div>
        );
      }
      if (stage === "ready") {
        return (
          <div className="flex flex-col items-start gap-1">
            <Button size="sm" onClick={() => native.runAction("installUpdate")}>
              {settings.updateHot ? copy("updates.refreshToUpdate") : copy("updates.restartToUpdate")}
            </Button>
            {size}
          </div>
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
      <Button size="sm" onClick={() => { native.runAction("checkForUpdates"); close?.(); }}>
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
