import { useCallback, useEffect, useState } from "react";
import {
  readUpdatePreferences,
  subscribeUpdatePreferences,
  writeUpdatePreference,
} from "../lib/update-preferences";

/**
 * The update choices this machine holds. Every window stays in step: writing
 * one raises an event, and the hook re-reads on it and on storage changes from
 * another tab.
 */
export function useUpdatePreferences() {
  const [preferences, setPreferences] = useState(readUpdatePreferences);

  useEffect(() => subscribeUpdatePreferences(() => setPreferences(readUpdatePreferences())), []);

  const set = useCallback((name, value) => {
    writeUpdatePreference(name, value);
    setPreferences(readUpdatePreferences());
  }, []);

  return { ...preferences, set };
}
