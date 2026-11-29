import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useNativeSettings } from "../hooks/use-native-settings.js";
import { useAppUpdates } from "../hooks/use-app-updates.js";
import { RELEASE_REPO } from "../lib/release-repo";

// One release check for the whole dashboard: the sidebar's button, the About
// page, the App & Updates settings and the dialog itself all read it.
const UpdatesContext = createContext(null);

export function UpdatesProvider({ children }) {
  const { available, settings } = useNativeSettings();
  // The app's own number when its native shell reports one, else the build's.
  const currentVersion = useMemo(() => (
    (available && typeof settings?.version === "string" && settings.version.trim()) || import.meta.env.VITE_APP_VERSION || ""
  ), [available, settings?.version]);
  const updates = useAppUpdates({ repo: RELEASE_REPO, currentVersion });
  const { refresh } = updates;
  const [open, setOpen] = useState(false);

  // `refresh` asks GitHub again before showing; for a "check for updates"
  // button, where the whole point is asking now.
  const openUpdates = useCallback((options) => {
    setOpen(true);
    if (typeof options === "object" && options !== null && options.refresh) refresh();
  }, [refresh]);
  const closeUpdates = useCallback(() => setOpen(false), []);
  const value = useMemo(
    () => ({ ...updates, open, openUpdates, closeUpdates }),
    [updates, open, openUpdates, closeUpdates],
  );
  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
}

const QUIET = {
  open: false, loading: false, failed: false, checkedAt: null, releases: [], update: null, currentVersion: "",
  openUpdates: () => {}, closeUpdates: () => {}, refresh: () => {},
};

export function useUpdates() {
  return useContext(UpdatesContext) || QUIET;
}
