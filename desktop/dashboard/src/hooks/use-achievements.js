import { useCallback, useEffect, useMemo, useState } from "react";
import { getAccountDeviceBadges, getLocalAchievements, pushAccountDeviceBadges } from "../lib/api";
import { isValidJwtShape, resolveAuthAccessTokenWithRetry } from "../lib/auth-token";
import { getCloudSyncEnabled } from "../lib/cloud-sync-prefs";
import { getBrowserTimeZone, getBrowserTimeZoneOffsetMinutes } from "../lib/timezone";
import {
  accountBadgeRecords,
  accountHasReport,
  deviceBadgeReport,
  FIRST_INSTANCE_BADGE_IDS,
  lastReportedBadges,
  mergeDeviceBadges,
  noteRefusedBadges,
  rememberReportedBadges,
} from "../ui/achievements/device-badges";

/**
 * Local achievements (project_hopper / project_devotion / model_devotion /
 * night_owl) from the local CLI endpoint. Status machine, never throws — the
 * achievements page renders the locked catalog on error.
 *
 *   Along with them come the annual badges (upstream v1.5.60):
 *   annualAwards  the ones this device earned, one a year
 *   annualCatalog the designs they are chosen from. Both are empty where the
 *               server is older, and the first where none was earned.
 *   enabled     false: nothing is asked, and the status is "disabled" — as
 *               where no local server answers, the deployed web dashboard
 *   refreshOn   the name of a window event after which the device's badges are
 *               computed again: usage moved, and a badge may have been earned
 *               since. What was computed stays on show meanwhile. A result
 *               that is the same is the same array, so nothing downstream asks
 *               the account again for it.
 */
export function useAchievements({ enabled = true, refreshOn = null } = {}) {
  const [state, setState] = useState({ status: "loading", achievements: [], annualAwards: [], annualCatalog: [], error: null });
  const timeZone = useMemo(() => getBrowserTimeZone(), []);

  useEffect(() => {
    if (!enabled) {
      setState({ status: "disabled", achievements: [], annualAwards: [], annualCatalog: [], error: null });
      return undefined;
    }
    let cancelled = false;
    const compute = (again) => {
      if (!again) setState((prev) => ({ ...prev, status: "loading" }));
      getLocalAchievements({ timeZone, tzOffsetMinutes: getBrowserTimeZoneOffsetMinutes() })
        .then((data) => {
          if (cancelled) return;
          const achievements = Array.isArray(data?.achievements) ? data.achievements : [];
          // The annual badges come with them (upstream v1.5.60): the ones this
          // device earned, and the catalogue they are chosen from.
          const annualAwards = Array.isArray(data?.annual_awards) ? data.annual_awards : [];
          const annualCatalog = Array.isArray(data?.annual_catalog) ? data.annual_catalog : [];
          setState((prev) => (prev.status === "ready" && sameBadges(prev.achievements, achievements)
            && sameBadges(prev.annualAwards, annualAwards) && sameBadges(prev.annualCatalog, annualCatalog)
            ? prev
            : { status: "ready", achievements, annualAwards, annualCatalog, error: null }));
        })
        .catch((error) => {
          // A refresh that fails leaves what was computed last time on show.
          if (cancelled || again) return;
          setState({ status: "error", achievements: [], annualAwards: [], annualCatalog: [], error });
        });
    };
    compute(false);
    const onRefresh = () => compute(true);
    if (refreshOn) window.addEventListener(refreshOn, onRefresh);
    return () => {
      cancelled = true;
      if (refreshOn) window.removeEventListener(refreshOn, onRefresh);
    };
  }, [enabled, timeZone, refreshOn]);

  return state;
}

// Whether two results say the same: the badges, their tiers, metrics and hours.
const sameBadges = (one, other) => one === other
  || (Array.isArray(one) && Array.isArray(other) && one.length === other.length && JSON.stringify(one) === JSON.stringify(other));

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

// How long to wait before the account is asked a second and a third time,
// when an ask failed in a way that passes: the network was down, or the
// server was starting or busy.
export const ACCOUNT_BADGES_RETRY_DELAYS_MS = [1000, 4000];

// Why the account could not be asked, in a word — one of the reasons the
// achievements page knows how to say (achievements.sync.reason.*):
//   network     nothing answered
//   server      answered with an error, or said to come back later
//   session     the sign-in was not accepted; or there was no token to send
//   missing     the instance has no such function
//   refused     the instance would not take the device's report
// The first two pass by themselves, and are asked again.
const PASSING_REASONS = new Set(["network", "server"]);

/** Why an ask failed, from what it failed with. */
export function badgeSyncFailureReason(error) {
  const status = Number(error?.status) || 0;
  if (status === 404) return "missing";
  if (status === 401 || status === 403) return "session";
  if (status === 400) return "refused";
  if (status === 408 || status === 429 || status >= 500) return "server";
  return "network";
}

const NO_BADGES = [];

/**
 * The badges a device computes for itself, as the signed-in account's.
 *
 * Takes what useAchievements computed on this device. Signed out, that is
 * what it hands back, untouched: the badges are this device's own, as they
 * always were, and no account is asked.
 *
 * Signed in, once the device's result is here, the account is asked and its
 * answer is laid over it: the tier, the metric and the hour each tier was
 * first reached become the best any of the account's devices reported, so the
 * badges are the same on all of them. The ladder of thresholds stays the
 * device's own; the account keeps none.
 *
 * Where no local server answered — the web dashboard, which has none — there
 * is nothing computed here to lay an answer over, and nothing to report. The
 * account is asked all the same, and its badges are shown as its devices
 * reported them: on the web they are what the devices have, not a wall of
 * locked faces.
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
 * Never throws and never logs. An ask that fails in a way that passes —
 * nothing answered, or the server erred — is made two more times, a second
 * and four seconds on, and once more when the network comes back. Whatever
 * the outcome, the page is told: the account's badges are in use, or they are
 * not and why, with a way to ask again. The badges on show are never behind
 * what this device computed by itself.
 *
 *   status      "device"       not the account's: signed out, or the device is
 *                              still computing, or nothing to ask about
 *               "syncing"      the account is being asked
 *               "account"      the account's answer is in use
 *               "unavailable"  it could not be asked; the device's own badges
 *                              are shown, and `reason` says why
 *   scope       what to label the badges: "account" or "local"
 *   settled     false only while the account is being asked for the first
 *               time, and not for longer than ACCOUNT_BADGES_WAIT_MS; an
 *               answer that comes after is still laid over what is shown
 *   reason      why the account could not be asked, while that stands — also
 *               while it is being asked again — and null otherwise
 *   retry       asks the account again
 *
 *   onlyReport  for a device that shares its badges without showing any, as
 *               the app does from the moment it is open: with the switch off,
 *               or with the badges as the account last took them, nothing is
 *               asked at all; otherwise the report is sent and nothing is read
 *               for its own sake
 */
export function useAccountDeviceBadges({
  signedIn = false,
  userId = null,
  getAccessToken,
  local,
  cloudSyncOn = false,
  onlyReport = false,
} = {}) {
  const accountId = signedIn && userId ? userId : null;
  const localAchievements = local?.achievements;
  const localReady = local?.status === "ready";
  // No local server answered, as on the web dashboard: nothing is computed
  // here, and the account's badges stand on their own.
  const localGone = local?.status === "error";
  const [state, setState] = useState({ status: "device", achievements: NO_BADGES, userId: null });
  const [waited, setWaited] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const own = Array.isArray(localAchievements) ? localAchievements : NO_BADGES;
    const report = localReady ? deviceBadgeReport(own) : NO_BADGES;
    // With no account there is nobody to ask; nor while the device is still
    // computing; nor when what it computed holds none of the badges. Where no
    // local server answered there is nothing computed, and the account is
    // asked all the same. A device that only reports has nothing to do with
    // the switch off, nor while the account holds its badges as it last took them.
    if (!accountId || (!localReady && !localGone) || (localReady && report.length === 0)
      || (onlyReport && (!cloudSyncOn || lastReportedBadges(accountId) === JSON.stringify(report)))) {
      setState({ status: "device", achievements: own, userId: accountId });
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    // Asked again for an account whose badges were shown already — they came,
    // or they did not — the wall keeps what it has while it waits, and what
    // was said of the last ask stays said.
    setState((prev) => {
      const again = prev.own === own && prev.userId === accountId
        && (prev.status === "account" || prev.status === "unavailable");
      return {
        status: "syncing",
        achievements: again ? prev.achievements : own,
        own,
        userId: accountId,
        again,
        reason: prev.status === "unavailable" ? prev.reason : null,
      };
    });
    const noToken = () => Object.assign(new Error("no token to send"), { status: 401 });
    const noAnswer = () => Object.assign(new Error("the answer held no badges"), { status: 502 });

    const ask = async () => {
      // The first frames of the app can still be restoring the sign-in.
      const accessToken = await resolveAuthAccessTokenWithRetry(getAccessToken);
      if (signal.aborted) return null;
      if (typeof accessToken !== "string" || !isValidJwtShape(accessToken)) throw noToken();
      const read = () => getAccountDeviceBadges({ accessToken });
      const settledWith = (rows) => ({
        status: "account",
        achievements: localReady ? mergeDeviceBadges(own, rows) : accountBadgeRecords(rows),
        own,
        userId: accountId,
      });
      let data;
      if (!localReady || !cloudSyncOn) {
        // Nothing is reported: the switch is off, or this is the web.
        data = await read();
      } else {
        // Read the account when this device's badges are as it last reported them — unless it only reports, and so was not started unless they are not.
        if (!onlyReport && lastReportedBadges(accountId) === JSON.stringify(report)) data = await read();
        // Report only what the account has not.
        if (!data || !accountHasReport(report, data.achievements)) {
          try {
            data = await sendReport(accessToken, report);
          } catch (error) {
            // A report the instance would not take is no reason to show none
            // of the account's: its badges are read as they are — and nothing
            // is remembered as taken.
            if (badgeSyncFailureReason(error) !== "refused") throw error;
            const held = await read();
            if (!Array.isArray(held?.achievements)) throw noAnswer();
            return settledWith(held.achievements);
          }
          if (!Array.isArray(data?.achievements)) throw noAnswer();
          // Remembered only once the account has taken it — as it was taken:
          // less a badge the instance refused.
          rememberReportedBadges(accountId, JSON.stringify(deviceBadgeReport(own)));
        }
      }
      if (!Array.isArray(data?.achievements)) throw noAnswer();
      return settledWith(data.achievements);
    };

    (async () => {
      let failure = null;
      // The first ask, and one after each of the waits.
      for (let round = 0; round <= ACCOUNT_BADGES_RETRY_DELAYS_MS.length; round += 1) {
        if (round > 0) {
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, ACCOUNT_BADGES_RETRY_DELAYS_MS[round - 1]);
            signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
          });
        }
        if (signal.aborted) return;
        try {
          const settled = await ask();
          if (settled && !signal.aborted) setState(settled);
          return;
        } catch (error) {
          failure = error;
          if (!PASSING_REASONS.has(badgeSyncFailureReason(error))) break;
        }
      }
      if (!signal.aborted) {
        setState({ status: "unavailable", achievements: own, own, userId: accountId, reason: badgeSyncFailureReason(failure) });
      }
    })();
    return () => controller.abort();
  }, [accountId, getAccessToken, localReady, localGone, localAchievements, cloudSyncOn, attempt]);

  useEffect(() => {
    if (state.status !== "syncing" || state.again) return undefined;
    setWaited(false);
    const timer = setTimeout(() => setWaited(true), ACCOUNT_BADGES_WAIT_MS);
    return () => clearTimeout(timer);
  }, [state.status, state.again]);

  // Asked once more when the network comes back, if that is what kept the
  // account from answering.
  useEffect(() => {
    if (state.status !== "unavailable" || !PASSING_REASONS.has(state.reason)) return undefined;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [state.status, state.reason, retry]);

  // What is on record belongs to the account asked about, or it is not shown.
  if (state.userId !== accountId) {
    return { status: "syncing", scope: "local", achievements: NO_BADGES, settled: false, reason: null, retry };
  }
  return {
    status: state.status,
    scope: state.status === "account" ? "account" : "local",
    achievements: state.achievements,
    settled: state.status !== "syncing" || state.again === true || waited,
    // Said while the account cannot be asked, and while it is asked again.
    reason: state.status === "account" ? null : state.reason ?? null,
    retry,
  };
}

/**
 * Report the device's badges, as the account takes them.
 *
 * An instance built before a badge of the report takes none of it: a report
 * is taken whole or refused whole. What the instance was not built with is
 * left out and the rest is sent alone; the badge is left out of this run's
 * reports from then on, once the rest was taken — for a refusal can be about
 * something else, and then nothing is noted.
 */
async function sendReport(accessToken, report) {
  try {
    return await pushAccountDeviceBadges({ accessToken, achievements: report });
  } catch (error) {
    if (error?.status !== 400) throw error;
    const builtWith = report.filter((item) => FIRST_INSTANCE_BADGE_IDS.includes(item.id));
    if (builtWith.length === report.length) throw error;
    try {
      const data = await pushAccountDeviceBadges({ accessToken, achievements: builtWith });
      noteRefusedBadges(report);
      return data;
    } catch {
      // The instance said itself that it does not know the badge: that stands,
      // whatever kept it from taking the rest.
      if (/is not one of/.test(String(error?.reason || ""))) noteRefusedBadges(report);
      throw error;
    }
  }
}

export default useAchievements;
