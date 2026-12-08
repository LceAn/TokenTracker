import React from "react";
import { Download, ExternalLink } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { RELEASES_URL } from "../../lib/release-repo";
import { Button } from "../../ui/components/Button.jsx";
import { UpdateAction } from "../updates/UpdateAction.jsx";
import { CheckAgainButton, CheckStatus, ReleaseHistory, SHOWN_RELEASES, formatTime, MUTED_CLASS } from "../updates/ReleaseHistory.jsx";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { UPDATE_CHANNELS, UpdateChannelRow } from "./UpdateChannelRow.jsx";

/**
 * The Updates page under About: how this app takes its updates, and what the
 * newer releases hold. In a desktop app the settings go to its own updater
 * through the tray; in a browser there is the check against GitHub and the
 * download. Under either, the releases since this one, or else the latest few.
 */
export function UpdatesSettings() {
  const native = useNativeSettings();
  const updates = useUpdates();
  const locale = getCopyLocale();
  const { loading, failed, checkedAt, releases, update, since, currentVersion } = updates;
  const listed = Array.isArray(releases) ? releases : [];
  const settings = native.settings || {};
  const autoUpdateEnabled = settings.autoUpdateEnabled !== false;
  const updateStatus = settings.updateStatus || null;
  const updateBusy = Boolean(settings.updateBusy);
  // Only a fork build offers a choice (updateChannelSupported); it follows its
  // own releases until the user picks another channel.
  const updateChannelSupported = settings.updateChannelSupported === true;
  const updateChannel = UPDATE_CHANNELS.includes(settings.updateChannel) ? settings.updateChannel : "fork";
  const updateChannelRepo = typeof settings.updateChannelRepo === "string" ? settings.updateChannelRepo : "";

  // With a newer release the list covers each version the reader would cross;
  // when that list has not arrived, at least the newest. Named only when more
  // than one version is crossed: with one, the entry already says which.
  const shown = update
    ? (since?.length ? since : [update])
    : listed.slice(0, SHOWN_RELEASES);
  const listLabel = update
    ? (shown.length > 1 ? copy("updates.changesSince", { from: currentVersion || copy("updates.unknownVersion"), to: update.tag }) : "")
    : copy("updates.recent");

  return (
    <div className="space-y-4">
      <SectionCard title={copy("settings.menubar.updates")}>
        {native.available ? (
          <>
            <SettingsRow
              label={copy("settings.menubar.autoUpdate")}
              hint={copy("settings.menubar.autoUpdateHint")}
              control={
                <ToggleSwitch
                  checked={autoUpdateEnabled}
                  onChange={() => native.setSetting?.("autoUpdateEnabled", !autoUpdateEnabled)}
                  ariaLabel={copy("settings.menubar.autoUpdate")}
                />
              }
            />
            {updateChannelSupported ? (
              <UpdateChannelRow
                channel={updateChannel}
                repo={updateChannelRepo}
                busy={updateBusy}
                onChange={(channelId, repo) => {
                  // A repository goes first, so that "custom" has a name to
                  // follow by the time it arrives.
                  if (channelId === "custom") native.setSetting?.("updateChannelRepo", repo);
                  native.setSetting?.("updateChannel", channelId);
                }}
              />
            ) : null}
            <SettingsRow
              label={copy("settings.menubar.checkUpdates")}
              hint={updateStatus || undefined}
              control={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => native.runAction?.("checkForUpdates")}
                  disabled={updateBusy}
                  className="gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                  <span>{copy("settings.menubar.checkUpdates")}</span>
                </Button>
              }
            />
          </>
        ) : (
          <SettingsRow
            label={copy("settings.menubar.checkUpdates")}
            control={<CheckAgainButton loading={loading} onCheck={() => updates.refresh?.()} />}
          />
        )}
        <div className="py-3">
          <CheckStatus
            loading={loading}
            failed={failed}
            update={update}
            hasReleases={listed.length !== 0}
            stale={listed.length !== 0}
            action={<UpdateAction update={update} native={native} />}
          />
        </div>
      </SectionCard>
      <SectionCard title={copy("updates.title")} subtitle={copy("updates.current", { version: currentVersion || copy("updates.unknownVersion") })}>
        <ReleaseHistory releases={shown} label={listLabel} />
        <div className={`mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-oai-gray-200 py-3 text-xs dark:border-oai-gray-800 ${MUTED_CLASS}`}>
          <span>
            {checkedAt
              ? copy("updates.lastChecked", { time: formatTime(checkedAt, locale) })
              : copy("updates.neverChecked")}
          </span>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-2 transition-colors hover:text-oai-black hover:underline dark:hover:text-white"
          >
            {copy("updates.allReleases")}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </SectionCard>
    </div>
  );
}
