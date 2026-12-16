// The badges each device computes, shared across the devices of a signed-in
// account.
//
// Four of the catalog's badges (scope "local") are computed on each device,
// from project and model usage that never leaves it: three from the start, and
// this fork's Model Devotion (upstream's #1259) from 2.2.5 on. A result used to
// reach the device that computed it alone. Signed in, a device reports its
// results and reads back the best any of the account's devices reported, so
// the badges are the same on all of them.
//
// What a device reports is the result alone: the tier, the metric and the hour
// each tier was first reached. Not the usage it was computed from, not the
// project or the model behind a badge, not a serial number — and not the
// thresholds: each device keeps its own ladder, and reads it from its own
// payload. No number of a threshold is written here.
import { BADGE_CATALOG } from "./badge-catalog";
import { TIER_ORDER } from "./tier-palette";

/** The badges each device computes, in the order the catalog shows them. */
export const DEVICE_BADGE_IDS = BADGE_CATALOG.filter((badge) => badge.scope === "local").map((badge) => badge.id);
const DEVICE_BADGES = new Set(DEVICE_BADGE_IDS);

// What an instance takes in a report has grown: the badges it lists are the
// ones its `tokentracker-device-badges` was built with, and a badge added
// since (this fork's Model Devotion, for upstream #1259) is refused there —
// with the whole report, since an instance takes all of one or none. Such a
// refusal is answered with the report less what the instance does not know,
// and the badge is left out of this run's reports from then on. An instance
// deployed again takes it, and nothing is left out there.
export const FIRST_INSTANCE_BADGE_IDS = ["project_hopper", "project_devotion", "night_owl"];
const refused = new Set();

/** The badges an instance refused in this run of the app, as this device computed them. */
export function refusedBadges() {
  return [...refused];
}

/** Notes that the instance refused a report, for every badge in it that its kind of instance was not built with; says which those were. */
export function noteRefusedBadges(report) {
  const unknown = [];
  for (const item of Array.isArray(report) ? report : NO_BADGES) {
    if (FIRST_INSTANCE_BADGE_IDS.includes(item?.id)) continue;
    refused.add(item.id);
    unknown.push(item.id);
  }
  return unknown;
}

// What this device last reported for an account, exactly as it was sent, for
// as long as the app runs. A device whose badges are as it last reported them
// does not report them again; it still reads, for what the other devices
// reported in the meantime. Kept in memory, and per account — nothing is
// stored, and one account's report is never taken for another's. Keyed on
// the payload itself: a badge earned while the app is open is a payload that
// changed, and is reported.
const reported = new Map();

/** What this device last reported for the account, or null if it reported nothing in this run. */
export function lastReportedBadges(userId) {
  return reported.get(userId) ?? null;
}

export function rememberReportedBadges(userId, fingerprint) {
  reported.set(userId, fingerprint);
}

/** Forgets every report remembered in this run of the app, and every refusal. */
export function forgetReportedBadges() {
  reported.clear();
  refused.clear();
}

const NO_BADGES = [];

const tierOf = (value) => {
  const tier = Number(value);
  return Number.isInteger(tier) && tier >= 0 && tier <= 4 ? tier : 0;
};
const metricOf = (value) => {
  const metric = Number(value);
  return Number.isFinite(metric) && metric >= 0 ? metric : 0;
};
// An hour as it was written, or null for a tier not reached.
const hourOf = (value) => {
  if (typeof value !== "string") return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
};
const hoursOf = (achieved) => {
  const hours = {};
  for (const name of TIER_ORDER) hours[name] = hourOf(achieved?.[name]);
  return hours;
};
const rowsById = (rows) => {
  const byId = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.id && DEVICE_BADGES.has(row.id)) byId.set(row.id, row);
  }
  return byId;
};
// The earlier of two hours, and the one there is when only one is.
const earliestHour = (first, second) => {
  if (first === null) return second;
  if (second === null) return first;
  return Date.parse(second) < Date.parse(first) ? second : first;
};
// The next rung of a device's own ladder, for the tier a badge is at.
const nextThreshold = (thresholds, tier) => {
  if (!Array.isArray(thresholds) || tier >= 4 || tier >= thresholds.length) return null;
  return thresholds[tier] ?? null;
};

/**
 * What a device reports for its badges: the result of each of the ones the
 * catalog marks as its own, and nothing besides the result. A badge the
 * instance refused is left out.
 */
export function deviceBadgeReport(achievements) {
  const byId = new Map();
  for (const entry of Array.isArray(achievements) ? achievements : NO_BADGES) {
    if (entry?.id && DEVICE_BADGES.has(entry.id)) byId.set(entry.id, entry);
  }
  return DEVICE_BADGE_IDS.flatMap((id) => {
    const entry = byId.get(id);
    if (!entry || refused.has(id)) return NO_BADGES;
    return [{ id, tier: tierOf(entry.tier), metric_value: metricOf(entry.metric_value), achieved: hoursOf(entry.achieved) }];
  });
}

/**
 * Whether the account's rows already hold everything a report says. They do
 * once the report was merged in. If they do not, a report that was sent
 * earlier never arrived — the instance was built again, say — and is to be
 * sent once more rather than left out.
 */
export function accountHasReport(report, rows) {
  const byId = rowsById(rows);
  return report.every((item) => {
    const row = byId.get(item.id);
    if (!row || tierOf(row.tier) < item.tier || metricOf(row.metric_value) < item.metric_value) return false;
    const hours = hoursOf(row.achieved);
    return TIER_ORDER.every((name) => {
      const mine = item.achieved?.[name];
      return mine == null || (hours[name] !== null && Date.parse(hours[name]) <= Date.parse(mine));
    });
  });
}

/**
 * The account's rows as the wall shows them, where nothing was computed here
 * to lay them over — the web dashboard, which has no local server. Each is
 * the result alone: the tier, the metric and the hours. No ladder comes with
 * a row, so there is no next rung to show and no bar under a badge still
 * locked: its locked face is all.
 */
export function accountBadgeRecords(rows) {
  const byId = rowsById(rows);
  return DEVICE_BADGE_IDS.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return NO_BADGES;
    return [{ id, tier: tierOf(row.tier), metric_value: metricOf(row.metric_value), achieved: hoursOf(row.achieved) }];
  });
}

/**
 * The device's badges with the account's answer laid over them. The tier, the
 * metric and the hours become the account's, which are the best its devices
 * reported, this one included. Everything else stays the device's own, because
 * the account keeps nothing of it: the ladder, the project behind a badge and
 * the flags. The next rung is read off the device's ladder for the tier the
 * badge is at now, as the device would have read it.
 *
 * A badge is never shown behind what this device computed by itself: an
 * answer with less in it is missing a report, not a result to show.
 */
export function mergeDeviceBadges(achievements, rows) {
  const byId = rowsById(rows);
  return (Array.isArray(achievements) ? achievements : NO_BADGES).map((entry) => {
    const row = entry?.id ? byId.get(entry.id) : undefined;
    if (!row) return entry;
    const tier = Math.max(tierOf(entry.tier), tierOf(row.tier));
    const mine = hoursOf(entry.achieved);
    const theirs = hoursOf(row.achieved);
    const achieved = {};
    for (const name of TIER_ORDER) achieved[name] = earliestHour(mine[name], theirs[name]);
    return {
      ...entry,
      tier,
      metric_value: Math.max(metricOf(entry.metric_value), metricOf(row.metric_value)),
      achieved,
      next_threshold: nextThreshold(entry.thresholds, tier),
    };
  });
}
