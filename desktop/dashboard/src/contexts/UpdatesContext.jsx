import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useNativeSettings } from "../hooks/use-native-settings.js";
import { useAppUpdates } from "../hooks/use-app-updates.js";
import { useUpdatePreferences } from "../hooks/use-update-preferences.js";
import { intervalMs } from "../lib/update-preferences";
import { RELEASE_REPO } from "../lib/release-repo";
import { isNativeApp, onNativeOpenUpdates } from "../lib/native-bridge";
import { hasUpdate } from "../lib/release-version";

// One release check for the whole dashboard: the sidebar's button, the About
// section's Updates page and the dialog itself all read it. The native app
// reaches the dialog through here too, when its tray balloon or menu item is
// clicked.
const UpdatesContext = createContext(null);

// The version the dashboard last ran as, per profile. When it changes to a
// newer one, the What's new page opens once with that version's notes.
export const SEEN_VERSION_KEY = "tokentracker_whatsnew_seen";

/**
 * The update a fresh start has to show, or null: only when the version that
 * ran before is older than this one and this one is a release with notes.
 */
export function freshUpdate({ currentVersion, seen, releases }) {
  if (!currentVersion || !seen || seen === currentVersion) return null;
  if (!hasUpdate(seen, currentVersion)) return null;
  const release = (releases || []).find((entry) => String(entry.tag || "").replace(/^v/, "") === currentVersion);
  return release ? { from: seen, release } : null;
}

export function UpdatesProvider({ children }) {
  const { available, settings } = useNativeSettings();
  // The app's own number when its native shell reports one, else the build's.
  const currentVersion = useMemo(() => (
    (available && typeof settings?.version === "string" && settings.version.trim()) || import.meta.env.VITE_APP_VERSION || ""
  ), [available, settings?.version]);
  const preferences = useUpdatePreferences();
  const updates = useAppUpdates({
    repo: RELEASE_REPO,
    currentVersion,
    enabled: preferences.enabled,
    channel: preferences.channel,
    source: preferences.source,
  });
  const { refresh, releases } = updates;
  const [searchParams, setSearchParams] = useSearchParams();
  // The native app opens a dashboard that is not up yet with the request in
  // its address (`?whatsnew=1`); the request is taken out again at once, so a
  // reload does not repeat it.
  const [open, setOpen] = useState(() => searchParams.get("whatsnew") === "1");
  const [fresh, setFresh] = useState(null);
  useEffect(() => {
    if (searchParams.get("whatsnew") !== "1") return;
    const params = new URLSearchParams(searchParams);
    params.delete("whatsnew");
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  // Checks repeat while the window stays open. With automatic updates off, or
  // an interval of "at startup", only the check on mount happens.
  useEffect(() => {
    if (!preferences.enabled || !preferences.autoUpdate) return undefined;
    const every = intervalMs(preferences.intervalHours);
    if (!every || typeof window === "undefined") return undefined;
    const timer = window.setInterval(() => refresh(), every);
    return () => window.clearInterval(timer);
  }, [preferences.enabled, preferences.autoUpdate, preferences.intervalHours, refresh]);

  // `refresh` asks GitHub again before showing; for a "check for updates"
  // button, where the whole point is asking now.
  const openUpdates = useCallback((options) => {
    setFresh(null);
    setOpen(true);
    if (typeof options === "object" && options !== null && options.refresh) refresh();
  }, [refresh]);
  const closeUpdates = useCallback(() => {
    setOpen(false);
    setFresh(null);
  }, []);

  // The tray found something and sends the reader here: the notes are in
  // this page, so GitHub is asked again rather than showing a stored answer.
  useEffect(() => onNativeOpenUpdates(() => {
    setFresh(null);
    setOpen(true);
    refresh();
  }), [refresh]);

  // A version seen for the first time is recorded; when it replaced an older
  // one, its notes are shown once. The first run ever has nothing to compare,
  // and a version whose notes are not at hand yet waits for them.
  //
  // Inside an app only — any app, also one whose shell reports no version of
  // its own, for there the page's number is the app's: it changes when the app
  // is updated. An app updates, and its reader is told what arrived; a page
  // in a browser does not — its number changes whenever the site is built
  // again, which is no event of the reader's — so there the sheet never opens
  // by itself, and the notes stay under About and on the site's About page.
  useEffect(() => {
    if (typeof window === "undefined" || !currentVersion || !isNativeApp()) return undefined;
    // The sheet can be turned off: it then stays closed after an update, and
    // the release notes remain in Settings.
    if (!preferences.whatsNew) return undefined;
    const known = (releases || []).some((entry) => String(entry.tag || "").replace(/^v/, "") === currentVersion);
    if (!known) return undefined;
    let seen = "";
    try {
      seen = window.localStorage.getItem(SEEN_VERSION_KEY) || "";
      if (seen !== currentVersion) window.localStorage.setItem(SEEN_VERSION_KEY, currentVersion);
    } catch {
      return undefined;
    }
    if (seen === currentVersion) return undefined;
    const arrived = freshUpdate({ currentVersion, seen, releases });
    if (arrived) {
      setFresh(arrived);
      setOpen(true);
    }
    return undefined;
  }, [currentVersion, releases, preferences.whatsNew]);

  const value = useMemo(
    () => ({ ...updates, open, fresh, openUpdates, closeUpdates, enabled: preferences.enabled, preferences }),
    [updates, open, fresh, openUpdates, closeUpdates, preferences],
  );
  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
}

const QUIET = {
  open: false, fresh: null, loading: false, failed: false, checkedAt: null, releases: [], update: null, since: [], currentVersion: "",
  openUpdates: () => {}, closeUpdates: () => {}, refresh: () => {}, enabled: true, preferences: null,
};

export function useUpdates() {
  return useContext(UpdatesContext) || QUIET;
}
