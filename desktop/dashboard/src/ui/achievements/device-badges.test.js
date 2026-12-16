import { beforeEach, describe, expect, it } from "vitest";
import {
  DEVICE_BADGE_IDS,
  FIRST_INSTANCE_BADGE_IDS,
  accountBadgeRecords,
  accountHasReport,
  deviceBadgeReport,
  forgetReportedBadges,
  lastReportedBadges,
  mergeDeviceBadges,
  noteRefusedBadges,
  rememberReportedBadges,
  refusedBadges,
} from "./device-badges.js";

// A badge as the local endpoint sends it: its result, the ladder the result was
// read off, and the project or the model it was computed from. The ladder
// numbers here are the test's own; the dashboard has none.
const LADDER = [10, 100, 1000, 10000];
const badge = (id, tier, metric_value, achieved = {}, extra = {}) => ({
  id,
  tier,
  metric_value,
  thresholds: LADDER.slice(),
  lower_is_better: false,
  next_threshold: tier >= 4 ? null : LADDER[tier],
  achieved: { bronze: null, silver: null, gold: null, diamond: null, ...achieved },
  meta: { project_key: "a-project-of-mine" },
  ...extra,
});
const noHours = { bronze: null, silver: null, gold: null, diamond: null };
const ids = (achievements) => achievements.map((entry) => entry.id);
// The fourth badge, as this fork's local endpoint sends it from 2.2.5 on.
const modelBadge = (tier = 2, metric_value = 900000) => badge("model_devotion", tier, metric_value, {}, { meta: { model: "a-model-of-mine" } });

beforeEach(() => {
  forgetReportedBadges();
  window.localStorage.clear();
});

describe("deviceBadgeReport", () => {
  it("names the four badges a device computes, in the order the catalog shows them", () => {
    expect(DEVICE_BADGE_IDS).toEqual(["project_hopper", "project_devotion", "model_devotion", "night_owl"]);
    // The three an instance had from the start; the fourth came with 2.2.5.
    expect(FIRST_INSTANCE_BADGE_IDS).toEqual(["project_hopper", "project_devotion", "night_owl"]);
  });

  it("reports the result alone: no ladder, no next rung, no project, no model, no serial number, no flags", () => {
    const report = deviceBadgeReport([
      badge("night_owl", 2, 25, { bronze: "2026-01-05T03:00:00Z", silver: "2026-02-06T03:00:00Z" }, { serials: { bronze: 7 } }),
      badge("project_devotion", 0, 2500),
      modelBadge(),
      badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
    ]);
    expect(report).toEqual([
      { id: "project_hopper", tier: 1, metric_value: 4,
        achieved: { ...noHours, bronze: "2026-11-01T10:00:00Z" } },
      { id: "project_devotion", tier: 0, metric_value: 2500, achieved: noHours },
      { id: "model_devotion", tier: 2, metric_value: 900000, achieved: noHours },
      { id: "night_owl", tier: 2, metric_value: 25,
        achieved: { ...noHours, bronze: "2026-01-05T03:00:00Z", silver: "2026-02-06T03:00:00Z" } },
    ]);
    const sent = JSON.stringify(report);
    for (const notSent of ["threshold", "lower_is_better", "meta", "project_key", "a-project-of-mine", "a-model-of-mine", "serial"])
      expect(sent).not.toContain(notSent);
  });

  it("reports no badge of the cloud's, and nothing it cannot read as a result", () => {
    expect(deviceBadgeReport(undefined)).toEqual([]);
    expect(deviceBadgeReport("project_hopper")).toEqual([]);
    expect(deviceBadgeReport([null, 5, {}, { tier: 3 }])).toEqual([]);
    expect(deviceBadgeReport([badge("token_titan", 4, 1), badge("streak", 1, 1)])).toEqual([]);
    // A tier outside the four or a metric below none reads as none, and an
    // hour that is not one as a tier not reached.
    expect(deviceBadgeReport([
      badge("night_owl", "2", "25", { bronze: "yesterday", silver: "2026-02-06T03:00:00Z" }),
      badge("project_devotion", 9, -5, { bronze: 5, silver: true, gold: {}, diamond: [] }),
      badge("project_hopper", 1.5, Number.NaN, null),
    ])).toEqual([
      { id: "project_hopper", tier: 0, metric_value: 0, achieved: noHours },
      { id: "project_devotion", tier: 0, metric_value: 0, achieved: noHours },
      { id: "night_owl", tier: 2, metric_value: 25, achieved: { ...noHours, silver: "2026-02-06T03:00:00Z" } },
    ]);
  });
});

describe("a badge the instance was not built with", () => {
  const all = [badge("project_hopper", 1, 4), badge("project_devotion", 0, 2500), modelBadge(), badge("night_owl", 0, 3)];
  const three = [badge("project_hopper", 1, 4), badge("project_devotion", 0, 2500), badge("night_owl", 0, 3)];

  it("is reported until the instance refuses it, and left out of every report after that", () => {
    expect(ids(deviceBadgeReport(all))).toEqual(DEVICE_BADGE_IDS);
    expect(refusedBadges()).toEqual([]);
    // The instance refused the whole report: the badge that made it do so is noted.
    expect(noteRefusedBadges(deviceBadgeReport(all))).toEqual(["model_devotion"]);
    expect(refusedBadges()).toEqual(["model_devotion"]);
    expect(ids(deviceBadgeReport(all))).toEqual(FIRST_INSTANCE_BADGE_IDS);
    // The rest is reported as it was.
    expect(deviceBadgeReport(all)).toEqual(deviceBadgeReport(three));
    // Forgotten with the run's reports, as nothing is kept for the next one.
    forgetReportedBadges();
    expect(refusedBadges()).toEqual([]);
    expect(ids(deviceBadgeReport(all))).toEqual(DEVICE_BADGE_IDS);
  });

  it("is never one of the three an instance had from the start, whatever it answered", () => {
    expect(noteRefusedBadges(deviceBadgeReport(three))).toEqual([]);
    expect(refusedBadges()).toEqual([]);
    // Nothing reported is nothing refused.
    expect(noteRefusedBadges(undefined)).toEqual([]);
    expect(noteRefusedBadges([])).toEqual([]);
    expect(refusedBadges()).toEqual([]);
  });
});

describe("accountBadgeRecords", () => {
  // The account's rows, as three devices' reports left them.
  const held = [
    { id: "night_owl", tier: 3, metric_value: 60, achieved: { ...noHours, bronze: "2026-01-05T03:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
    { id: "token_titan", tier: 4, metric_value: 1, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
    { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  ];

  it("is each of the account's rows as the wall shows it, where no device computed anything: the result alone, in the catalog's order", () => {
    expect(accountBadgeRecords(held)).toEqual([
      { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00.000Z" } },
      { id: "night_owl", tier: 3, metric_value: 60, achieved: { ...noHours, bronze: "2026-01-05T03:00:00.000Z" } },
    ]);
    // No ladder, no next rung, no hour of the account's own keeping.
    const shown = JSON.stringify(accountBadgeRecords(held));
    for (const notShown of ["threshold", "updated_at", "lower_is_better", "meta"]) expect(shown).not.toContain(notShown);
  });

  it("reads a row it cannot make sense of as no result, and a badge the account has no row for as nothing", () => {
    expect(accountBadgeRecords(undefined)).toEqual([]);
    expect(accountBadgeRecords([])).toEqual([]);
    expect(accountBadgeRecords([null, "project_hopper", { id: "streak", tier: 2 }])).toEqual([]);
    expect(accountBadgeRecords([
      { id: "project_devotion", tier: "2", metric_value: "-5", achieved: null },
    ])).toEqual([{ id: "project_devotion", tier: 2, metric_value: 0, achieved: noHours }]);
  });
});

describe("accountHasReport", () => {
  const report = deviceBadgeReport([
    badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
    badge("night_owl", 0, 3),
  ]);
  // The account's rows once that report is merged in.
  const held = [
    { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00.000Z" }, updated_at: "2026-11-02T00:00:00Z" },
    { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours, updated_at: "2026-11-02T00:00:00Z" },
  ];

  it("is true once the account holds everything the report says, and more besides", () => {
    expect(accountHasReport(report, held)).toBe(true);
    expect(accountHasReport(report, [
      { id: "project_hopper", tier: 2, metric_value: 6, achieved: { ...noHours, bronze: "2026-10-01T00:00:00Z", silver: "2026-11-01T00:00:00Z" } },
      { id: "night_owl", tier: 1, metric_value: 5, achieved: { ...noHours, bronze: "2026-01-01T03:00:00Z" } },
      { id: "project_devotion", tier: 0, metric_value: 1, achieved: noHours },
    ])).toBe(true);
    expect(accountHasReport([], undefined)).toBe(true);
  });

  it("is false when a report is missing: nothing held, or less than was said", () => {
    expect(accountHasReport(report, [])).toBe(false);
    expect(accountHasReport(report, undefined)).toBe(false);
    expect(accountHasReport(report, "achievements")).toBe(false);
    expect(accountHasReport(report, held.slice(0, 1))).toBe(false);
    expect(accountHasReport(report, [held[0], { ...held[1], tier: 0, metric_value: 2 }])).toBe(false);
    expect(accountHasReport(report, [{ ...held[0], tier: 0, metric_value: 4 }, held[1]])).toBe(false);
    // A tier reached here but not there.
    expect(accountHasReport(report, [{ ...held[0], achieved: noHours }, held[1]])).toBe(false);
    // Reached there later than here: this device's hour never arrived.
    expect(accountHasReport(report, [{ ...held[0], achieved: { ...noHours, bronze: "2026-11-02T10:00:00Z" } }, held[1]])).toBe(false);
  });
});

describe("mergeDeviceBadges", () => {
  const own = [
    badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
    badge("project_devotion", 0, 2500),
    badge("night_owl", 2, 25, { bronze: "2026-01-05T03:00:00Z", silver: "2026-02-06T03:00:00Z" }),
  ];
  const row = (id, tier, metric_value, achieved = noHours) => ({ id, tier, metric_value, achieved, updated_at: "2026-12-01T00:00:00Z" });

  it("lays the account's result over the device's: the best its devices reported", () => {
    const merged = mergeDeviceBadges(own, [
      row("project_devotion", 3, 5000, { bronze: "2026-03-01T00:00:00Z", silver: "2026-04-01T00:00:00Z", gold: "2026-05-01T00:00:00Z" }),
      row("project_hopper", 1, 4, { ...noHours, bronze: "2026-10-01T10:00:00.000Z" }),
      // Another device of the account has not reached what this one has.
      row("night_owl", 1, 6, { ...noHours, bronze: "2026-01-01T03:00:00Z" }),
    ]);
    expect(ids(merged)).toEqual(["project_hopper", "project_devotion", "night_owl"]);
    // A badge another device did better in is that device's result.
    expect(merged[1]).toMatchObject({ tier: 3, metric_value: 5000, achieved: { bronze: "2026-03-01T00:00:00Z", silver: "2026-04-01T00:00:00Z", gold: "2026-05-01T00:00:00Z", diamond: null }, next_threshold: LADDER[3] });
    // The hour a tier was first reached is the earliest any device reported.
    expect(merged[0].achieved.bronze).toBe("2026-10-01T10:00:00.000Z");
    // A badge this device did better in stays this device's result.
    expect(merged[2]).toMatchObject({ tier: 2, metric_value: 25, next_threshold: LADDER[2] });
    expect(merged[2].achieved).toEqual({ ...noHours, bronze: "2026-01-01T03:00:00Z", silver: "2026-02-06T03:00:00Z" });
  });

  it("keeps the device's own ladder and reads the next rung off it for the tier the badge is at now", () => {
    // The device computed a locked badge, so what it read as the next rung was
    // bronze's. The account has the badge further up: the rung follows.
    for (const [tier, metric_value] of [[0, 5], [1, 12], [2, 120], [3, 1200], [4, 12000]]) {
      const [merged] = mergeDeviceBadges([badge("project_hopper", 0, 2)], [row("project_hopper", tier, metric_value)]);
      expect(merged).toMatchObject({ tier, metric_value, next_threshold: tier >= 4 ? null : LADDER[tier] });
      expect(merged.thresholds).toEqual(LADDER);
      expect(merged.lower_is_better).toBe(false);
      expect(merged.meta).toEqual({ project_key: "a-project-of-mine" });
      expect("updated_at" in merged).toBe(false);
    }
  });

  it("never shows a badge behind what the device computed by itself", () => {
    const merged = mergeDeviceBadges(own, [row("project_hopper", 0, 1), row("night_owl", 1, 6), row("project_devotion", 0, 1)]);
    expect(merged.map((entry) => [entry.tier, entry.metric_value])).toEqual([[1, 4], [0, 2500], [2, 25]]);
    expect(merged[0].achieved.bronze).toBe("2026-11-01T10:00:00Z");
    expect(merged[2].achieved).toEqual({ ...noHours, bronze: "2026-01-05T03:00:00Z", silver: "2026-02-06T03:00:00Z" });
  });

  it("leaves alone what the account has no row for, and what is not a device badge", () => {
    const cloud = badge("token_titan", 2, 50);
    const merged = mergeDeviceBadges([cloud, ...own], [row("token_titan", 4, 9999), row("made_up_badge", 4, 9999)]);
    expect(merged[0]).toBe(cloud);
    for (const entry of merged.slice(1)) expect(entry.next_threshold).toBe(entry.thresholds[entry.tier]);
    expect(mergeDeviceBadges(own, undefined).every((entry, index) => entry === own[index])).toBe(true);
    expect(mergeDeviceBadges(undefined, [row("night_owl", 4, 9999)])).toEqual([]);
    expect(mergeDeviceBadges([null, ...own], [row("project_devotion", 1, 9999)])[0]).toBeNull();
  });
});

describe("what a device last reported", () => {
  it("is kept per account, as the last report of each, and only in memory", () => {
    expect(lastReportedBadges("user-1")).toBeNull();
    rememberReportedBadges("user-1", "first");
    rememberReportedBadges("user-2", "second");
    expect(lastReportedBadges("user-1")).toBe("first");
    expect(lastReportedBadges("user-2")).toBe("second");
    expect(lastReportedBadges("user-3")).toBeNull();
    // A later report is the one remembered.
    rememberReportedBadges("user-1", "changed");
    expect(lastReportedBadges("user-1")).toBe("changed");
    expect(lastReportedBadges("user-2")).toBe("second");
    // Nothing is stored: it is kept for this run of the app, and no longer.
    expect(window.localStorage.length).toBe(0);
    forgetReportedBadges();
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(lastReportedBadges("user-2")).toBeNull();
  });
});
