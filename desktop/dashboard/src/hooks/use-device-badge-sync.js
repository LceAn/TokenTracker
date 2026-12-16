import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { CLOUD_USAGE_SYNCED_EVENT } from "../lib/cloud-sync-prefs";
import { isMockEnabled } from "../lib/mock-data";
import { isLocalDashboardHost } from "../lib/host-mode.mjs";
import { useAccountDeviceBadges, useAchievements, useCloudSyncPreference } from "./use-achievements";

/**
 * A device shares the badges it computes from the moment the app is open, not
 * only while the achievements page is showing. It computes them once when the
 * dashboard starts and again every time usage was uploaded to the account —
 * usage moved, and a badge may have been earned since — and reports what the
 * account has not.
 *
 * It follows the same rules as the page does, and asks no more of the account:
 * signed out, with the cloud sync switch off, or where no local server answers
 * (the deployed web dashboard, which computes none of them), nothing is asked;
 * while the badges are as the account last took them, nothing is sent. What
 * leaves the device is the result alone (see useAccountDeviceBadges).
 *
 * Shows nothing. The achievements page asks the account in its own right when
 * it is opened, and reads there what the other devices reported.
 */
export function useDeviceBadgeSync() {
  const auth = useInsforgeAuth();
  const mockEnabled = isMockEnabled();
  const cloudSyncOn = useCloudSyncPreference();
  const hasLocalServer = isLocalDashboardHost();
  const local = useAchievements({
    enabled: hasLocalServer && !mockEnabled,
    refreshOn: CLOUD_USAGE_SYNCED_EVENT,
  });
  useAccountDeviceBadges({
    signedIn: Boolean(auth?.enabled && auth?.signedIn) && !mockEnabled,
    userId: auth?.user?.id ?? null,
    getAccessToken: auth?.getAccessToken,
    local,
    cloudSyncOn,
    onlyReport: true,
  });
}
