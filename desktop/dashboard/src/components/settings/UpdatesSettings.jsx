import React, { useEffect } from "react";
import { Download, ExternalLink } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { RELEASES_URL } from "../../lib/release-repo";
import { Button } from "../../ui/components/Button.jsx";
import { UpdateAction } from "../updates/UpdateAction.jsx";
import { CheckAgainButton, CheckStatus, ReleaseHistory, SHOWN_RELEASES, formatTime, MUTED_CLASS } from "../updates/ReleaseHistory.jsx";
import { SectionCard, SegmentedControl, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { Select } from "../../ui/components";
import { UPDATE_CHANNELS as REPO_CHANNELS, UpdateChannelRow } from "./UpdateChannelRow.jsx";
import { useUpdatePreferences } from "../../hooks/use-update-preferences.js";
import { UPDATE_CHANNELS, UPDATE_INTERVALS, UPDATE_SOURCES } from "../../lib/update-preferences.js";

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
  const preferences = useUpdatePreferences();
  const setPreference = preferences.set;

  // The tray keeps these too, and its answer is the one that survives a
  // restart: take what it holds when it differs from what this window had.
  useEffect(() => {
    if (!native.available) return;
    const held = native.settings || {};
    if (typeof held.updateEnabled === "boolean" && held.updateEnabled !== preferences.enabled) {
      setPreference("enabled", held.updateEnabled);
    }
    if (UPDATE_CHANNELS.includes(held.updateTrack) && held.updateTrack !== preferences.channel) {
      setPreference("channel", held.updateTrack);
    }
    if (UPDATE_SOURCES.includes(held.updateSource) && held.updateSource !== preferences.source) {
      setPreference("source", held.updateSource);
    }
    const hours = Number(held.updateIntervalHours);
    if (UPDATE_INTERVALS.some((entry) => entry.hours === hours) && hours !== preferences.intervalHours) {
      setPreference("intervalHours", hours);
    }
    // Only when the app reports them: a browser has no tray to agree with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native.available, native.settings]);

  // The tray reads its own copy; the dashboard is where they are chosen.
  const pushNative = (key, value) => {
    if (native.available) native.setSetting?.(key, value);
  };
  const autoUpdateEnabled = settings.autoUpdateEnabled !== false;
  const updateStatus = settings.updateStatus || null;
  // The tray can already have a package while release notes are still
  // loading, offline, or following a different release channel.
  const nativePackage = native.available && isNativeWindowsApp() &&
    ["available", "downloading", "ready", "installing"].includes(settings.updateStage);
  const updateBusy = Boolean(settings.updateBusy);
  // Only a fork build offers a choice (updateChannelSupported); it follows its
  // own releases until the user picks another channel.
  const updateChannelSupported = settings.updateChannelSupported === true;
  const updateChannel = REPO_CHANNELS.includes(settings.updateChannel) ? settings.updateChannel : "fork";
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
        {nativePackage && (
          <div className="tt-settings-package">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">
                {settings.updateHot ? copy("settings.update.interface") : copy("settings.update.application")}
                {settings.updateVersion && <span className="ml-2 font-mono">{settings.updateVersion}</span>}
              </h3>
              <p className="mt-1 text-xs leading-5">
                {settings.updateHot ? copy("settings.update.interface_hint") : copy("settings.update.application_hint")}
              </p>
              {settings.updateStage === "available" && updateStatus && (
                <p className="mt-1 text-xs">{updateStatus}</p>
              )}
            </div>
            <div className="tt-settings-package-action">
              <UpdateAction update={update} native={native} />
            </div>
          </div>
        )}
        <SettingsRow
          label={copy("settings.update.enabled.label")}
          hint={copy("settings.update.enabled.hint")}
          control={
            <ToggleSwitch
              checked={preferences.enabled}
              onChange={() => {
                const next = !preferences.enabled;
                setPreference("enabled", next);
                pushNative("updateEnabled", next);
              }}
              ariaLabel={copy("settings.update.enabled.label")}
            />
          }
        />
        <SettingsRow
          label={copy("settings.update.whatsNew.label")}
          hint={copy("settings.update.whatsNew.hint")}
          control={
            <ToggleSwitch
              checked={preferences.whatsNew}
              disabled={!preferences.enabled}
              onChange={() => setPreference("whatsNew", !preferences.whatsNew)}
              ariaLabel={copy("settings.update.whatsNew.label")}
            />
          }
        />
        {/* An app that relaunches after installing an update can bring the
            dashboard to the front, so the sheet above is seen (upstream
            v1.5.57); it does so only when asked. */}
        {settings.openAfterUpdateSupported ? (
          <SettingsRow
            label={copy("settings.menubar.openAfterUpdate")}
            hint={copy("settings.menubar.openAfterUpdateHint")}
            control={
              <ToggleSwitch
                checked={Boolean(settings.openAfterUpdate)}
                disabled={!preferences.enabled}
                onChange={() => native.setSetting?.("openAfterUpdate", !settings.openAfterUpdate)}
                ariaLabel={copy("settings.menubar.openAfterUpdate")}
              />
            }
          />
        ) : null}
        <SettingsRow
          label={copy("settings.update.auto.label")}
          hint={copy("settings.update.auto.hint")}
          control={
            <ToggleSwitch
              checked={native.available ? autoUpdateEnabled : preferences.autoUpdate}
              disabled={!preferences.enabled}
              onChange={() => {
                if (native.available) native.setSetting?.("autoUpdateEnabled", !autoUpdateEnabled);
                else setPreference("autoUpdate", !preferences.autoUpdate);
              }}
              ariaLabel={copy("settings.update.auto.label")}
            />
          }
        />
        <SettingsRow
          label={copy("settings.update.interval.label")}
          hint={copy("settings.update.interval.hint")}
          control={
            <Select
              value={String(preferences.intervalHours)}
              disabled={!preferences.enabled}
              onValueChange={(next) => {
                setPreference("intervalHours", Number(next));
                pushNative("updateIntervalHours", Number(next));
              }}
              options={UPDATE_INTERVALS.map((entry) => ({ value: String(entry.hours), label: copy(entry.label) }))}
              ariaLabel={copy("settings.update.interval.label")}
            />
          }
        />
        <SettingsRow
          label={copy("settings.update.channel.label")}
          hint={copy("settings.update.channel.hint")}
          control={
            <SegmentedControl
              options={UPDATE_CHANNELS.map((value) => ({ value, label: copy(`settings.update.channel.${value}`) }))}
              value={preferences.channel}
              disabled={!preferences.enabled}
              onChange={(value) => {
                setPreference("channel", value);
                pushNative("updateTrack", value);
              }}
            />
          }
        />
        <SettingsRow
          label={copy("settings.update.source.label")}
          hint={copy("settings.update.source.hint")}
          control={
            <Select
              value={preferences.source}
              disabled={!preferences.enabled}
              onValueChange={(next) => {
                setPreference("source", next);
                pushNative("updateSource", next);
              }}
              options={UPDATE_SOURCES.map((value) => ({ value, label: copy(`settings.update.source.${value}`) }))}
              ariaLabel={copy("settings.update.source.label")}
            />
          }
        />
        {native.available && updateChannelSupported ? (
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
          hint={native.available && !nativePackage ? updateStatus || undefined : undefined}
          control={
            native.available ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => native.runAction?.("checkForUpdates")}
                disabled={updateBusy || !preferences.enabled}
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
                <span>{copy("settings.menubar.checkUpdates")}</span>
              </Button>
            ) : (
              <CheckAgainButton
                loading={loading}
                disabled={!preferences.enabled}
                onCheck={() => updates.refresh?.()}
              />
            )
          }
        />
        {!nativePackage && (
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
        )}
      </SectionCard>
      <SectionCard title={copy("updates.title")} subtitle={copy("updates.current", { version: currentVersion || copy("updates.unknownVersion") })}>
        {nativePackage && failed && (
          <p role="status" className="pb-2 text-xs">{copy("settings.update.notes_unavailable")}</p>
        )}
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
