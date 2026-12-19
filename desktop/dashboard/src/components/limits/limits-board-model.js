// This fork: what the Limits page's board needs to know about a provider row
// before it draws it — whether it is connected, how fresh its numbers are,
// how close it is to a limit — and so which cards are shown and which go
// first. The rules for "not connected" follow the panel's own
// (renderProviderGroup in UsageLimitsPanel): a row the panel lists as unlinked
// is a row the board hides until it is asked for.
import { PROVIDER_LIMIT_SPECS } from "../../ui/dashboard/components/usage-limits-provider-specs.js";

export const LIMITS_BOARD_SORTS = Object.freeze(["order", "urgent", "name"]);

/** True for a row that has no limits to show because nothing is connected. */
export function isProviderUnconnected(id, data) {
  if (id === "claude" && data?.limits_status === "not_applicable") return true;
  if (id === "antigravity" && ["not_installed", "disabled", "unavailable"].includes(data?.limits_status)) return true;
  if (id === "opencodeGo" && data?.subscription_status === "inactive") return true;
  return !data?.configured;
}

/** "unconnected", "error", "reauth", "cached" or "live". */
export function providerConnection(id, data) {
  if (isProviderUnconnected(id, data)) return "unconnected";
  if (data.error) return "error";
  if (data.auth_action_required === "reauth") return "reauth";
  if (data.cached || data.provenance?.stale) return "cached";
  return "live";
}

/**
 * How full the fullest of a provider's windows is, 0 to 100, or null when it
 * has none. It is the same figure in both display modes: the window that is
 * most used is the one with the least left.
 */
export function providerUrgency(id, data) {
  const spec = PROVIDER_LIMIT_SPECS[id];
  if (!spec || !data || typeof spec.windows !== "function") return null;
  let windows;
  try {
    windows = spec.windows(data);
  } catch (_error) {
    return null;
  }
  let fullest = null;
  for (const item of Array.isArray(windows) ? windows : []) {
    const window = item?.window;
    if (!window) continue;
    const pct = Number(window[item.pctField ?? "used_percent"]);
    if (!Number.isFinite(pct)) continue;
    fullest = Math.max(fullest ?? 0, Math.max(0, Math.min(100, pct)));
  }
  return fullest;
}

/** A card is marked when a window is three quarters or more used. */
export function urgencyLevel(urgency) {
  if (urgency == null) return null;
  if (urgency >= 90) return "high";
  if (urgency >= 75) return "mid";
  return null;
}

/**
 * One subscription per provider, as the panel picks it: the one that ends
 * soonest among those still running, or the one that ended last when every
 * record is past.
 */
export function subscriptionByProvider(subscriptions, now = Date.now()) {
  const byProvider = new Map();
  for (const subscription of Array.isArray(subscriptions) ? subscriptions : []) {
    if (!subscription?.provider) continue;
    const endMs = new Date(subscription.nextBillingAt).getTime();
    if (!Number.isFinite(endMs)) continue;
    const existing = byProvider.get(subscription.provider);
    if (!existing) {
      byProvider.set(subscription.provider, subscription);
      continue;
    }
    const existingMs = new Date(existing.nextBillingAt).getTime();
    const upcoming = endMs > now;
    const existingUpcoming = existingMs > now;
    if (
      (upcoming && (!existingUpcoming || existingMs > endMs))
      || (!upcoming && !existingUpcoming && endMs > existingMs)
    ) {
      byProvider.set(subscription.provider, subscription);
    }
  }
  return byProvider;
}

function compareNames(a, b, nameOf, locale) {
  return String(nameOf(a) ?? a).localeCompare(String(nameOf(b) ?? b), locale, { sensitivity: "base" });
}

/** The providers in the order the board lists them. "order" leaves them as they are. */
export function sortBoardProviders(ids, { sort = "order", dataById = {}, nameOf = (id) => id, locale } = {}) {
  const list = [...ids];
  if (sort === "urgent") {
    // A provider with nothing to measure goes after the ones that have.
    list.sort((a, b) => {
      const first = providerUrgency(a, dataById[a]);
      const second = providerUrgency(b, dataById[b]);
      if (first === second) return compareNames(a, b, nameOf, locale);
      if (first == null) return 1;
      if (second == null) return -1;
      return second - first;
    });
  } else if (sort === "name") {
    list.sort((a, b) => compareNames(a, b, nameOf, locale));
  }
  return list;
}

/**
 * The rows of the board for one draw.
 *
 * A provider the user hid under Providers keeps its row only when a
 * subscription was entered for it by hand, as in the panel; such a row also
 * stays when the provider is not connected, since it has that to show. The
 * custom credit service has no row until it is set up. Providers that are not
 * connected are counted apart and left out unless they are asked for, or the
 * setting that hides them is off.
 */
export function buildBoardRows({
  order = [],
  dataById = {},
  visibility,
  subscriptions = [],
  showSubscriptions = true,
  hideUnconnected = true,
  showUnconnected = false,
  sort = "order",
  nameOf,
  locale,
  now = Date.now(),
}) {
  const subscriptionsByProvider = showSubscriptions
    ? subscriptionByProvider(subscriptions, now)
    : new Map();
  const rows = order
    .filter((id) => PROVIDER_LIMIT_SPECS[id])
    .filter((id) => visibility?.[id] !== false || subscriptionsByProvider.has(id))
    .filter((id) => id !== "customCredits" || dataById[id]?.configured || subscriptionsByProvider.has(id))
    .map((id) => {
      const data = dataById[id];
      return {
        id,
        data,
        subscription: subscriptionsByProvider.get(id) || null,
        connection: providerConnection(id, data),
      };
    });
  const sidelined = (row) => row.connection === "unconnected" && !row.subscription;
  const unconnectedCount = rows.filter(sidelined).length;
  const listed = hideUnconnected && !showUnconnected ? rows.filter((row) => !sidelined(row)) : rows;
  return {
    rows: sortBoardProviders(listed.map((row) => row.id), { sort, dataById, nameOf, locale })
      .map((id) => rows.find((row) => row.id === id)),
    connectedCount: rows.length - unconnectedCount,
    unconnectedCount,
  };
}
