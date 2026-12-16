import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccountDeviceBadges, getLocalAchievements, pushAccountDeviceBadges } from "../lib/api";
import { CLOUD_USAGE_SYNCED_EVENT } from "../lib/cloud-sync-prefs";
import { forgetReportedBadges, lastReportedBadges } from "../ui/achievements/device-badges";
import { useDeviceBadgeSync } from "./use-device-badge-sync.js";

// Where the dashboard is served from, and the account it is signed in to, as
// each test sets them.
const where = vi.hoisted(() => ({ localServer: true }));
const auth = vi.hoisted(() => ({ enabled: true, signedIn: true, loading: false, user: { id: "user-1" }, getAccessToken: vi.fn() }));

vi.mock("../lib/api", () => ({
  getLocalAchievements: vi.fn(),
  getAccountDeviceBadges: vi.fn(),
  pushAccountDeviceBadges: vi.fn(),
}));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../lib/host-mode.mjs", () => ({ isLocalDashboardHost: () => where.localServer }));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));

// A badge as the local endpoint sends it. The ladder numbers are the test's own.
const badge = (id, tier, metric_value, achieved = {}) => ({
  id,
  tier,
  metric_value,
  thresholds: [10, 100, 1000, 10000],
  lower_is_better: false,
  next_threshold: tier >= 4 ? null : [10, 100, 1000, 10000][tier],
  achieved: { bronze: null, silver: null, gold: null, diamond: null, ...achieved },
  meta: {},
});
const noHours = { bronze: null, silver: null, gold: null, diamond: null };
const OWN = [
  badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
  badge("project_devotion", 0, 2500),
  badge("night_owl", 0, 3),
];
const REPORT = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00Z" } },
  { id: "project_devotion", tier: 0, metric_value: 2500, achieved: noHours },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours },
];
const HELD = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "project_devotion", tier: 0, metric_value: 2500, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
];
const TOKEN = `${Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "user-1", exp: 4102444800 })).toString("base64url")}.sig`;
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const usageUploaded = () => act(async () => { window.dispatchEvent(new Event(CLOUD_USAGE_SYNCED_EVENT)); });

beforeEach(() => {
  forgetReportedBadges();
  window.localStorage.clear();
  vi.clearAllMocks();
  where.localServer = true;
  auth.enabled = true;
  auth.signedIn = true;
  auth.user = { id: "user-1" };
  auth.getAccessToken.mockResolvedValue(TOKEN);
  // The cloud sync switch, on, where the Settings page keeps it.
  window.localStorage.setItem("tokentracker_cloud_sync_enabled", "1");
  getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN });
  pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
});

describe("useDeviceBadgeSync", () => {
  it("signed in with the switch on: computes the device's badges once the dashboard starts and reports them, with the achievements page never opened", async () => {
    renderHook(() => useDeviceBadgeSync());
    await waitFor(() => expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1));
    expect(getLocalAchievements).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
    // The result alone; nothing is read for its own sake.
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
    // Nothing of it is kept on this device, besides the switch that was already there.
    expect(Object.keys(window.localStorage)).toEqual(["tokentracker_cloud_sync_enabled"]);
  });

  it("computes them again after usage was uploaded, and reports only when they changed", async () => {
    renderHook(() => useDeviceBadgeSync());
    await waitFor(() => expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1));
    // The same badges: computed again, sent not again.
    getLocalAchievements.mockResolvedValue({ achievements: OWN.map((entry) => ({ ...entry })) });
    await usageUploaded();
    await settle();
    expect(getLocalAchievements).toHaveBeenCalledTimes(2);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    // A badge earned since: reported.
    const grown = [badge("project_hopper", 2, 6, { bronze: "2026-11-01T10:00:00Z", silver: "2026-12-03T10:00:00Z" }), ...OWN.slice(1)];
    getLocalAchievements.mockResolvedValue({ achievements: grown });
    await usageUploaded();
    await waitFor(() => expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2));
    expect(pushAccountDeviceBadges.mock.calls[1][0].achievements[0].tier).toBe(2);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("with the switch off: sends nothing and reads nothing", async () => {
    window.localStorage.setItem("tokentracker_cloud_sync_enabled", "0");
    renderHook(() => useDeviceBadgeSync());
    await waitFor(() => expect(getLocalAchievements).toHaveBeenCalledTimes(1));
    await settle();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(auth.getAccessToken).not.toHaveBeenCalled();
  });

  it("signed out: sends nothing and reads nothing", async () => {
    auth.signedIn = false;
    auth.user = null;
    renderHook(() => useDeviceBadgeSync());
    await waitFor(() => expect(getLocalAchievements).toHaveBeenCalledTimes(1));
    await settle();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(auth.getAccessToken).not.toHaveBeenCalled();
  });

  it("where no local server answers, as on the deployed web dashboard: computes nothing and asks nothing", async () => {
    where.localServer = false;
    renderHook(() => useDeviceBadgeSync());
    await settle();
    await usageUploaded();
    await settle();
    expect(getLocalAchievements).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(auth.getAccessToken).not.toHaveBeenCalled();
  });
});
