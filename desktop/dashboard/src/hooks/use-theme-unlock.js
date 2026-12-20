// This fork: whether the badges the account holds open the themes that ask —
// read where themes are offered, and by the provider that wears one. Nothing
// is asked of the server unless one of the themes named does ask.
import { useMemo } from "react";
import { themeUnlocked, unlockOf } from "../ui/theme/unlock.js";
import { useCloudBadges } from "./use-cloud-badges.js";

const NONE = [];

/**
 * `themes` are the ones that may be offered. What comes back:
 *   open(theme)   whether it may be worn now; for one that asks, not until
 *                 the account's badges are brought and say so
 *   settled       whether the badges are brought — at once where none asks
 *   signedIn      whether an account is signed in
 */
export function useThemeUnlock(themes = NONE) {
  const asks = useMemo(() => themes.some((theme) => unlockOf(theme) !== null), [themes]);
  const cloud = useCloudBadges({ enabled: asks });
  const open = useMemo(() => {
    const badges = cloud.achievements;
    return (theme) => (unlockOf(theme) ? cloud.settled && themeUnlocked(theme, badges) : true);
  }, [cloud.achievements, cloud.settled]);
  return { open, settled: !asks || cloud.settled, signedIn: cloud.signedIn };
}
