import React from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowUpRight, ChevronRight } from "lucide-react";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useUpdates } from "../../contexts/UpdatesContext.jsx";
import { STATUSPAGE_URL } from "../../lib/config";
import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";

/**
 * How the desktop app starts: with the system, and quietly. It shows only in
 * an app with a native bridge. Updates have their own page under About, the
 * limit-reset effects sit under Appearance, and reading this device's usage
 * again is under Data.
 */
export function MenuBarSection({ onOpenUpdates } = {}) {
  const { available, settings, setSetting } = useNativeSettings();
  if (!available) return null;
  const isWindows = isNativeWindowsApp() || settings?.platform === "windows";

  // What the menu bar shows is set on the Widgets page, where it sits next to
  // the live preview; this page only leads there.
  const launchAtLogin = Boolean(settings?.launchAtLogin);
  const launchSilently = Boolean(settings?.launchSilently);
  const launchAtLoginSupported = settings?.launchAtLoginSupported ?? !isWindows;
  const quitOnClose = Boolean(settings?.quitOnClose);
  const launchSilentlySupported = settings?.launchSilentlySupported !== false;

  return (
    <SectionCard title={copy("settings.section.menubar")}>
      {!isWindows ? (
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
          hint={isWindows ? copy("settings.menubar.silentStartWindows") : copy("settings.menubar.silentStartHint")}
          control={
            <ToggleSwitch
              checked={launchSilently}
              onChange={() => setSetting("launchSilently", !launchSilently)}
              ariaLabel={copy("settings.menubar.silentStart")}
            />
          }
        />
      ) : null}
      {settings?.quitOnCloseSupported === true && (
        <SettingsRow
          label={copy("settings.menubar.quitOnClose")}
          hint={copy("settings.menubar.quitOnCloseHint")}
          control={
            <ToggleSwitch
              checked={quitOnClose}
              onChange={() => setSetting("quitOnClose", !quitOnClose)}
              ariaLabel={copy("settings.menubar.quitOnClose")}
            />
          }
        />
      )}
      {onOpenUpdates && (
        <SettingsRow
          label={copy("settings.menubar.updates")}
          hint={settings?.updateStatus || (settings?.version && copy("updates.current", { version: settings.version }))}
          control={
            <Button type="button" variant="secondary" size="sm" onClick={onOpenUpdates} className="gap-1">
              <span>{copy("settings.menubar.updateSettings")}</span>
              <ChevronRight size={14} aria-hidden />
            </Button>
          }
        />
      )}
    </SectionCard>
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
