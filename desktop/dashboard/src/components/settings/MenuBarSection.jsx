import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowUpRight, Download, RefreshCw, Sparkles } from "lucide-react";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { STATUSPAGE_URL } from "../../lib/config";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { normalizeCustomRepo } from "../../lib/update-channel-repo";
import { SectionCard, SETTINGS_INPUT_CLASS, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { Select } from "../../ui/components";

// The three channels the Windows app can follow: this fork, the official
// release, or a GitHub repository the user names.
const UPDATE_CHANNELS = ["fork", "official", "custom"];

export function MenuBarSection() {
  const { available, settings, setSetting, runAction } = useNativeSettings();
  const { openUpdates, update: pendingRelease } = useUpdates();
  if (!available) return null;
  const isWindows = isNativeWindowsApp();

  // showStats + animatedIcon live on the Widgets page (Menu Bar section) where
  // they sit next to the live preview. This section keeps only the system-level
  // toggles + actions that don't have a visual analogue.
  const launchAtLogin = Boolean(settings?.launchAtLogin);
  const launchSilently = Boolean(settings?.launchSilently);
  const toastOnReset = settings?.toastOnReset !== false;
  const confettiOnReset = settings?.confettiOnReset !== false;
  const launchAtLoginSupported = settings?.launchAtLoginSupported !== false;
  const launchSilentlySupported = settings?.launchSilentlySupported !== false;
  const autoUpdateEnabled = settings?.autoUpdateEnabled !== false;
  const updateStatus = settings?.updateStatus || null;
  const updateBusy = Boolean(settings?.updateBusy);
  const isSyncing = Boolean(settings?.isSyncing);
  // Only a fork build offers a choice (updateChannelSupported); it follows its
  // own releases until the user picks another channel.
  const updateChannelSupported = settings?.updateChannelSupported === true;
  const updateChannel = UPDATE_CHANNELS.includes(settings?.updateChannel) ? settings.updateChannel : "fork";
  const updateChannelRepo = typeof settings?.updateChannelRepo === "string" ? settings.updateChannelRepo : "";

  return (
    <SectionCard title={copy("settings.section.menubar")}>
      {!isWindows ? (
        <>
          <SettingsRow
            label={copy("settings.menubar.appearance")}
            hint={copy("settings.menubar.appearanceHint")}
            control={
              <Button
                as={Link}
                to="/widgets"
                variant="secondary"
                size="sm"
                className="gap-1.5 no-underline"
              >
                <span>{copy("settings.menubar.appearanceLink")}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            }
          />
          <SettingsRow
            label={copy("settings.menubar.toastOnReset")}
            hint={copy("settings.menubar.toastOnResetHint")}
            control={
              <ToggleSwitch
                checked={toastOnReset}
                onChange={() => setSetting("toastOnReset", !toastOnReset)}
                ariaLabel={copy("settings.menubar.toastOnReset")}
              />
            }
          />
          <SettingsRow
            label={copy("settings.menubar.confettiOnReset")}
            hint={copy("settings.menubar.confettiOnResetHint")}
            control={
              <ToggleSwitch
                checked={confettiOnReset}
                onChange={() => setSetting("confettiOnReset", !confettiOnReset)}
                ariaLabel={copy("settings.menubar.confettiOnReset")}
              />
            }
          />
        </>
      ) : null}
      {launchAtLoginSupported ? (
        <SettingsRow
          label={copy("settings.menubar.launchAtLogin")}
          hint={copy("settings.menubar.launchAtLoginHint")}
          control={
            <ToggleSwitch
              checked={launchAtLogin}
              onChange={() => setSetting("launchAtLogin", !launchAtLogin)}
              ariaLabel={copy("settings.menubar.launchAtLogin")}
            />
          }
        />
      ) : null}
      {/* Outside the launchAtLoginSupported gate: Windows pushes that flag false
          but supports Silent Start natively, so this row must render there too. */}
      {launchSilentlySupported ? (
        <SettingsRow
          label={copy("settings.menubar.silentStart")}
          hint={copy("settings.menubar.silentStartHint")}
          control={
            <ToggleSwitch
              checked={launchSilently}
              onChange={() => setSetting("launchSilently", !launchSilently)}
              ariaLabel={copy("settings.menubar.silentStart")}
            />
          }
        />
      ) : null}
      <SettingsRow
        label={copy("settings.menubar.syncNow")}
        hint={copy("settings.menubar.syncNowHint")}
        control={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => runAction("syncNow")}
            disabled={isSyncing}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} aria-hidden />
            <span>{isSyncing ? copy("settings.menubar.syncing") : copy("settings.menubar.syncNow")}</span>
          </Button>
        }
      />
      <SettingsRow
        label={copy("settings.menubar.autoUpdate")}
        hint={copy("settings.menubar.autoUpdateHint")}
        control={
          <ToggleSwitch
            checked={autoUpdateEnabled}
            onChange={() => setSetting("autoUpdateEnabled", !autoUpdateEnabled)}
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
            // A repository goes first, so that "custom" has a name to follow
            // by the time it arrives.
            if (channelId === "custom") setSetting("updateChannelRepo", repo);
            setSetting("updateChannel", channelId);
          }}
        />
      ) : null}
      <SettingsRow
        label={copy("updates.title")}
        hint={pendingRelease ? copy("updates.available", { version: pendingRelease.tag }) : copy("updates.settings.hint")}
        control={
          <Button variant="secondary" size="sm" onClick={() => openUpdates()} className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            <span>{copy("updates.open")}</span>
          </Button>
        }
      />
      <SettingsRow
        label={copy("settings.menubar.updates")}
        hint={updateStatus || undefined}
        control={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => runAction("checkForUpdates")}
            disabled={updateBusy}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            <span>{copy("settings.menubar.checkUpdates")}</span>
          </Button>
        }
      />
      </SectionCard>
    );
  }

/**
 * Which releases the Windows app follows. The fork and the official release
 * switch at once; the third choice is a GitHub repository the user names, and
 * cannot be followed until it has a name, so choosing it opens a form.
 *
 * `onChange(channelId, repo)` is called with the channel to follow; `repo` is
 * the repository as "owner/repo", for the custom channel only.
 */
function UpdateChannelRow({ channel, repo, busy, onChange }) {
  const [editing, setEditing] = useState(channel === "custom");
  const [value, setValue] = useState(repo);
  const [problem, setProblem] = useState(null);

  // The app pushes the channel it actually follows: a choice it refused puts
  // the previous one back, and the form follows suit.
  useEffect(() => {
    setEditing(channel === "custom");
    setValue(repo);
    setProblem(null);
  }, [channel, repo]);

  const hint = channel === "custom"
    ? copy("settings.menubar.updateChannelHint.custom")
    : channel === "official"
      ? copy("settings.menubar.updateChannelHint.official")
      : copy("settings.menubar.updateChannelHint.fork");
  const options = [
    { value: "fork", label: copy("settings.menubar.updateChannel.fork") },
    { value: "official", label: copy("settings.menubar.updateChannel.official") },
    { value: "custom", label: copy("settings.menubar.updateChannel.custom") },
  ];

  const followRepository = () => {
    const result = normalizeCustomRepo(value);
    if (result.error) {
      setProblem(copy(`settings.menubar.updateChannel.custom.error.${result.error}`));
      return;
    }
    onChange("custom", result.repo);
  };

  return (
    <>
      <SettingsRow
        label={copy("settings.menubar.updateChannel")}
        hint={hint}
        control={
          <Select
            value={channel}
            onValueChange={(next) => {
              if (next === "custom") {
                setEditing(true);
                setProblem(null);
                return;
              }
              onChange(next);
            }}
            options={options}
            ariaLabel={copy("settings.menubar.updateChannel")}
            disabled={busy}
            className="px-3 py-1.5 text-xs font-medium"
          />
        }
      />
      {editing ? (
        <div className="flex flex-col gap-3 py-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-oai-gray-900 dark:text-oai-gray-200">
              {copy("settings.menubar.updateChannel.custom.repo")}
            </span>
            <input
              type="text"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setProblem(null);
              }}
              placeholder={copy("settings.menubar.updateChannel.custom.placeholder")}
              spellCheck={false}
              autoComplete="off"
              maxLength={500}
              disabled={busy}
              aria-invalid={Boolean(problem)}
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.menubar.updateChannel.custom.help")}
          </p>
          <p
            role="note"
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            {copy("settings.menubar.updateChannel.custom.warning")}
          </p>
          <p className="text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
            {copy("settings.menubar.updateChannel.custom.manual")}
          </p>
          {problem ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">{problem}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" disabled={busy || !value.trim()} onClick={followRepository}>
              {copy("settings.menubar.updateChannel.custom.apply")}
            </Button>
            {channel !== "custom" ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                {copy("shared.action.cancel")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

export function NativeAppFooter() {
  const { available, settings, runAction } = useNativeSettings();
  const { openUpdates } = useUpdates();
  const showNativeInfo = available && settings?.version;
  const nativePlatform = settings?.platform || "macos";
  const currentVersion = import.meta.env.VITE_APP_VERSION || "0.64.2";

  return (
    <div className="mt-6 flex flex-col items-center justify-center gap-4 text-xs text-oai-gray-500 dark:text-oai-gray-500">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {showNativeInfo ? (
          <>
            <span>
              {nativePlatform === "windows"
                ? copy("settings.menubar.updates.footerCore", { version: settings.version })
                : copy("settings.menubar.updates.footerCombined", {
                    barVersion: settings.version,
                    coreVersion: currentVersion,
                  })}
            </span>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={() => runAction("openAbout")}
              className="underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
            >
              GitHub
            </button>
            <span aria-hidden>·</span>
          </>
        ) : (
          <>
            <span>{copy("settings.menubar.updates.footerCore", { version: currentVersion })}</span>
            <span aria-hidden>·</span>
            {/* Asks GitHub again before showing the dialog, so the answer is
                from now rather than from the last six hours. */}
            <button
              type="button"
              onClick={() => openUpdates({ refresh: true })}
              className="underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
            >
              {copy("settings.menubar.checkUpdates")}
            </button>
            <span aria-hidden>·</span>
          </>
        )}
        <a
          href={STATUSPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden />
          {copy("settings.footer.statusPage")}
        </a>
      </div>
    </div>
  );
}
