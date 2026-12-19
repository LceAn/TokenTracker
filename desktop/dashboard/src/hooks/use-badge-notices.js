import { useEffect } from "react";
import { useNativeSettings } from "./use-native-settings.js";
import { noteBadges } from "../ui/achievements/badge-notices.js";
import { announceBadges } from "../ui/achievements/badge-announce.js";

/**
 * This fork: a notice when a badge in `badges` is earned or moves up a tier.
 *
 * Looks whenever `badges` change while `ready`, as what `key` holds, and says
 * what is new (see noteBadges: nothing the first time a key is looked at).
 * Two places may hold the same badges under one key — the Dashboard's card
 * and the achievements page — and the second to look finds nothing new.
 *
 * The paper follows the app's switch for the celebration when a limit resets;
 * where there is no such switch, as on the web, it falls.
 *
 *   key     what the badges belong to: "device", or "account:<id>"
 *   ready   false while the badges are still being brought
 *   enabled false: nothing is looked at, and nothing remembered
 */
export function useBadgeNotices(badges, { key, ready = false, enabled = true } = {}) {
  const native = useNativeSettings();
  const paper = native.settings?.confettiOnReset !== false;
  useEffect(() => {
    if (!enabled || !ready || !key || !Array.isArray(badges)) return;
    const news = noteBadges(key, badges);
    if (news.length > 0) announceBadges(news, { confetti: paper });
  }, [enabled, ready, key, badges, paper]);
}
