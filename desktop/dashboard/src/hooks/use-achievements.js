import { useEffect, useMemo, useState } from "react";
import { getAccountDeviceBadges, getLocalAchievements, pushAccountDeviceBadges } from "../lib/api";
import { isValidJwtShape } from "../lib/auth-token";
import { getCloudSyncEnabled } from "../lib/cloud-sync-prefs";
import { getBrowserTimeZone, getBrowserTimeZoneOffsetMinutes } from "../lib/timezone";
import {
  accountHasReport,
  deviceBadgeReport,
  lastReportedBadges,
  mergeDeviceBadges,
  noteRefusedBadges,
  rememberReportedBadges,
} from "../ui/achievements/device-badges";

/**
 * Local achievements (project_hopper / project_devotion / model_devotion /
 * night_owl) from the local CLI endpoint. Status machine, never throws — the
 * achievements page renders the locked catalog on error.
 */
export function useAchievements({ enabled = true } = {}) {
  const [state, setState] = useState({ status: "loading", achievements: [], error: null });
  const timeZone = useMemo(() => getBrowserTimeZone(), []);

  useEffect(() => {
    if (!enabled) {
      setState({ status: "disabled", achievements: [], error: null });
      return undefined;
    }
    let cancelled = false;
    setState((prev) => ({ ...prev, status: "loading" }));
    getLocalAchievements({ timeZone, tzOffsetMinutes: getBrowserTimeZoneOffsetMinutes() })
      .then((data) => {
        if (cancelled) return;
        setState({
          status: "ready",
          achievements: Array.isArray(data?.achievements) ? data.achievements : [],
          error: null,
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setState({ status: "error", achievements: [], error });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, timeZone]);

  return state;
}

// The event the cloud sync switch sends when it is turned, here or in another
// tab of the dashboard. It is the Settings page's switch, and its name mirrors
// CLOUD_SYNC_CHANGE_EVENT in AccountViewContext.jsx.
const CLOUD_SYNC_CHANGE_EVENT = "tt.cloudSyncChanged";

/**
 * Whether cloud sync is on: the switch the Settings page shows under
 * "Sync usage metrics from this computer", read from where that switch keeps
 * it, and following it when it is turned. Off when it was never turned on.
 */
export function useCloudSyncPreference() {
  const [enabled, setEnabled] = useState(getCloudSyncEnabled);
  useEffect(() => {
    const refresh = () => setEnabled(getCloudSyncEnabled());
    refresh();
    window.addEventListener(CLOUD_SYNC_CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CLOUD_SYNC_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return enabled;
}

// How long a page may hold its wall back for the account's answer before it
// shows what the device computed on its own. An answer that comes after is
// still laid over it. A function that has not run for a while can take half a
// minute to answer the first time.
export const ACCOUNT_BADGES_WAIT_MS = 5000;

const NO_BADGES = [];

/**
 * The badges a device computes for itself, as the signed-in account's.
 *
 * Takes what useAchievements computed on this device. Signed out — or with
 * nothing computed here, as on the web dashboard, which has no local server —
 * that is what it hands back, untouched: the badges are this device's own, as
 * they always were, and no account is asked.
 *
 * Signed in, once the device's result is here, the account is asked and its
 * answer is laid over it: the tier, the metric and the hour each tier was
 * first reached become the best any of the account's devices reported, so the
 * badges are the same on all of them. The ladder of thresholds stays the
 * device's own; the account keeps none.
 *
 * What leaves the device follows the cloud sync switch, whose word is to sync
 * usage metrics from this computer. A badge's metric is one:
 *   switch on   the device reports its results, then reads the account's;
 *   switch off  it only reads. Nothing of this device's usage is sent, and what
 *               is shown is the best of its own results and what the other
 *               devices reported earlier.
 *
 * A device does not report what it reported last time, for as long as the app
 * runs: it remembers, per account, the last report the account took, and while
 * its badges are the same it only reads — which still brings what the other
 * devices reported since. A report that changed is sent. And a read that has
 * less in it than this device last said means a report went missing: with the
 * switch on, it is sent once more.
 *
 * Never throws and never says anything. An instance from a bundle without the
 * function answers 404, and one that is down does not answer: either way the
 * badges stay the device's own, nothing else is asked, and nothing is retried
 * until the page is opened again.
 *
 *   status      "device"       not the account's: signed out, or nothing computed here
 *               "syncing"      the account is being asked
 *               "account"      the account's answer is in use
 *               "unavailable"  it could not be asked; the device's own badges are shown
 *   scope       what to label the badges: "account" or "local"
 *   settled     false only while the account is being asked, and not for longer
 *               than ACCOUNT_BADGES_WAIT_MS
 */
export function useAccountDeviceBadges({
  signedIn = false,
  userId = null,
  getAccessToken,
  local,
  cloudSyncOn = false,
} = {}) {
  const accountId = signedIn && userId ? userId : null;
  const localAchievements = local?.achievements;
  const localReady = local?.status === "ready";
  const [state, setState] = useState({ status: "device", achievements: NO_BADGES, userId: null });
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const own = Array.isArray(localAchievements) ? localAchievements : NO_BADGES;
    const report = deviceBadgeReport(own);
    // With no account, or nothing this device computed, there is nobody to ask.
    if (!accountId || !localReady || report.length === 0) {
      setState({ status: "device", achievements: own, userId: accountId });
      return undefined;
    }
    let cancelled = false;
    setState({ status: "syncing", achievements: own, userId: accountId });
    (async () => {
      // What is shown if the account cannot be asked, or does not answer.
      let settled = { status: "unavailable", achievements: own, userId: accountId };
      try {
        const accessToken = await getAccessToken?.();
        if (cancelled) return;
        if (typeof accessToken === "string" && isValidJwtShape(accessToken)) {
          const fingerprint = JSON.stringify(report);
          // Read the account: always when the switch is off, and when this
          // device's badges are as it last reported them.
          let data = null;
          if (!cloudSyncOn || lastReportedBadges(accountId) === fingerprint) {
            data = await getAccountDeviceBadges({ accessToken });
          }
          // Report only with the switch on, and only what the account has not.
          if (cloudSyncOn && (!data || !accountHasReport(report, data.achievements))) {
            data = await pushAccountDeviceBadges({ accessToken, achievements: report }).catch(async (error) => {
              // An instance built before a badge of this report takes none of it.
              // The badge is left out from here on, and the rest is sent alone.
              if (error?.status !== 400 || noteRefusedBadges(report).length === 0) throw error;
              return pushAccountDeviceBadges({ accessToken, achievements: deviceBadgeReport(own) });
            });
            // Remembered only once the account has taken it — as it was taken:
            // less a badge the instance refused.
            if (Array.isArray(data?.achievements)) {
              rememberReportedBadges(accountId, JSON.stringify(deviceBadgeReport(own)));
            }
          }
          if (Array.isArray(data?.achievements)) {
            settled = { status: "account", achievements: mergeDeviceBadges(own, data.achievements), userId: accountId };
          }
        }
      } catch {
        // Nothing to show and nothing to retry: the device's own badges are
        // the answer, as they are signed out.
      }
      if (!cancelled) setState(settled);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, getAccessToken, localReady, localAchievements, cloudSyncOn]);

  useEffect(() => {
    if (state.status !== "syncing") return undefined;
    setWaited(false);
    const timer = setTimeout(() => setWaited(true), ACCOUNT_BADGES_WAIT_MS);
    return () => clearTimeout(timer);
  }, [state.status]);

  // What is on record belongs to the account asked about, or it is not shown.
  if (state.userId !== accountId) {
    return { status: "syncing", scope: "local", achievements: NO_BADGES, settled: false };
  }
  return {
    status: state.status,
    scope: state.status === "account" ? "account" : "local",
    achievements: state.achievements,
    settled: state.status !== "syncing" || waited,
  };
}

export default useAchievements;
