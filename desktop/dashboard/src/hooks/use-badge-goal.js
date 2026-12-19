import { useMemo } from "react";
import { useAchievements } from "./use-achievements.js";
import { useCloudBadges } from "./use-cloud-badges.js";
import { useBadgeNotices } from "./use-badge-notices.js";
import { CLOUD_USAGE_SYNCED_EVENT } from "../lib/cloud-sync-prefs";
import { isLocalDashboardHost } from "../lib/host-mode.mjs";
import { isMockEnabled } from "../lib/mock-data";
import { BADGE_CATALOG } from "../ui/achievements/badge-catalog.js";
import { earnedCount, everyBadgeAtTop, nextGoal } from "../ui/achievements/badge-goal.js";

/**
 * This fork: the badges as one wall for the Dashboard's card — what this
 * device computes where there is a device to compute them, and what the
 * instance works out for the signed-in account — with the badge nearest its
 * next tier picked out, and a notice when one is earned or moves up.
 *
 * Both are asked for again when usage was uploaded to the account: usage
 * moved, and a badge may have been earned since.
 *
 *   badges    both lists, one after the other
 *   goal      the next tier nearest reached (see nextGoal), or null
 *   atTop     every badge is at its top tier
 *   earned    how many are earned, at any tier
 *   settled   false only while something is still being brought
 */
export function useBadgeGoal({ refreshOn = CLOUD_USAGE_SYNCED_EVENT, enabled = true } = {}) {
  const hasLocalServer = isLocalDashboardHost();
  const mock = isMockEnabled();
  const device = useAchievements({ enabled: enabled && hasLocalServer && !mock, refreshOn });
  const cloud = useCloudBadges({ refreshOn, enabled });
  // A mock shows figures made up for a picture: nothing of them is news.
  const look = enabled && !mock;
  useBadgeNotices(device.achievements, { key: "device", ready: device.status === "ready", enabled: look });
  useBadgeNotices(cloud.achievements, {
    key: cloud.userId ? `account:${cloud.userId}` : null,
    ready: cloud.status === "ready",
    enabled: look,
  });
  const badges = useMemo(
    () => [...(cloud.achievements || []), ...(device.achievements || [])],
    [cloud.achievements, device.achievements],
  );
  const goal = useMemo(() => nextGoal(badges), [badges]);
  const atTop = useMemo(() => everyBadgeAtTop(badges), [badges]);
  return {
    badges,
    goal,
    atTop,
    earned: earnedCount(badges),
    total: BADGE_CATALOG.length,
    settled: device.status !== "loading" && cloud.settled,
  };
}
