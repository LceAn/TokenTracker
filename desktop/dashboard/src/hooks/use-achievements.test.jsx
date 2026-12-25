import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccountDeviceBadges, getLocalAchievements, pushAccountDeviceBadges } from "../lib/api";
import { forgetReportedBadges, lastReportedBadges, rememberReportedBadges, refusedBadges } from "../ui/achievements/device-badges";
import {
  ACCOUNT_BADGES_RETRY_DELAYS_MS,
  ACCOUNT_BADGES_WAIT_MS,
  badgeSyncFailureReason,
  useAccountDeviceBadges,
  useAchievements,
  useCloudSyncPreference,
} from "./use-achievements";

const prefs = vi.hoisted(() => ({ getCloudSyncEnabled: vi.fn(() => false) }));

vi.mock("../lib/api", () => ({
  getLocalAchievements: vi.fn(),
  getAccountDeviceBadges: vi.fn(),
  pushAccountDeviceBadges: vi.fn(),
}));
vi.mock("../lib/cloud-sync-prefs", () => ({ getCloudSyncEnabled: prefs.getCloudSyncEnabled }));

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
// Three of the four a device computes: the hook asks about whatever the device
// computed. The fourth has the tests of its own below.
const OWN = [
  badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
  badge("project_devotion", 0, 2500),
  badge("night_owl", 0, 3),
];
// What the device reports for them.
const REPORT = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00Z" } },
  { id: "project_devotion", tier: 0, metric_value: 2500, achieved: noHours },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours },
];
// The account's rows once another device's better results are in.
const HELD = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "project_devotion", tier: 2, metric_value: 9000, achieved: { ...noHours, bronze: "2026-03-01T00:00:00.000Z", silver: "2026-04-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
];
// A token InsForge would take: three parts, the middle a JSON payload.
const TOKEN = `${Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "user-1", exp: 4102444800 })).toString("base64url")}.sig`;
const MISSING = Object.assign(new Error("Request failed with HTTP 404"), { status: 404, reason: "Function not found or not active" });
const UNAUTHORIZED = Object.assign(new Error("Request failed with HTTP 401"), { status: 401, reason: "Unauthorized" });
const REFUSED = Object.assign(new Error("Request failed with HTTP 400"), { status: 400 });
// What fails in a way that passes: nothing answered; the server erred.
const OFFLINE = () => new TypeError("Failed to fetch");
const ERRED = () => Object.assign(new Error("Request failed with HTTP 500"), { status: 500, reason: "Failed to save achievements" });
// What the deployed web dashboard gets from the local endpoint: there is no
// local server behind it.
const WEB = { status: "error", achievements: [], error: Object.assign(new Error("Local API is unavailable on this host"), { status: 404 }) };
// What every answer of the hook carries besides.
const ELSE = { reason: null, retry: expect.any(Function) };
const UNAVAILABLE = (achievements, reason) => ({ status: "unavailable", scope: "local", achievements, settled: true, reason, retry: expect.any(Function) });
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const LOCAL = { status: "ready", achievements: OWN, error: null };
// Let fake time pass, and with it everything that was waiting on it.
const pass = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const backOnline = () => act(async () => { window.dispatchEvent(new Event("online")); });
const askAgain = (result) => act(async () => { result.current.retry(); });
const tiers = (result) => result.current.achievements.map((entry) => [entry.id, entry.tier]);

let getAccessToken;
let quiet;
beforeEach(() => {
  forgetReportedBadges();
  window.localStorage.clear();
  vi.clearAllMocks();
  prefs.getCloudSyncEnabled.mockReturnValue(false);
  getAccessToken = vi.fn(async () => TOKEN);
  quiet = [vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
});
afterEach(() => {
  for (const spy of quiet) spy.mockRestore();
  vi.useRealTimers();
});

const saidNothing = () => {
  for (const spy of quiet) expect(spy).not.toHaveBeenCalled();
};

describe("badgeSyncFailureReason", () => {
  it("names why an ask failed, from the status it failed with", () => {
    expect(badgeSyncFailureReason(MISSING)).toBe("missing");
    expect(badgeSyncFailureReason(UNAUTHORIZED)).toBe("session");
    expect(badgeSyncFailureReason(Object.assign(new Error("forbidden"), { status: 403 }))).toBe("session");
    expect(badgeSyncFailureReason(REFUSED)).toBe("refused");
    for (const status of [408, 429, 500, 502, 503]) {
      expect(badgeSyncFailureReason(Object.assign(new Error("later"), { status }))).toBe("server");
    }
    // Nothing answered, or nothing to go by.
    expect(badgeSyncFailureReason(OFFLINE())).toBe("network");
    expect(badgeSyncFailureReason(new Error("no status"))).toBe("network");
    expect(badgeSyncFailureReason(null)).toBe("network");
  });
});

describe("useAchievements", () => {
  it("hands back what the local endpoint computed", async () => {
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN });
    const { result } = renderHook(() => useAchievements());
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.achievements).toBe(OWN);
    expect(getLocalAchievements).toHaveBeenCalledTimes(1);
  });

  it("ends on an error rather than throwing when the endpoint does not answer", async () => {
    getLocalAchievements.mockRejectedValue(new Error("local server down"));
    const { result } = renderHook(() => useAchievements());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.achievements).toEqual([]);
    expect(result.current.annualAwards).toEqual([]);
    expect(result.current.annualCatalog).toEqual([]);
    expect(result.current.error.message).toBe("local server down");
  });

  // The annual badges come with the others since upstream v1.5.60.
  it("hands back the annual badges the device earned, and the designs they are chosen from", async () => {
    const catalog = [{ id: "device", title_en: "Device badge", emblem: { path: "device" } }];
    const awards = [{ year: 2025, persona: { id: "device" } }];
    getLocalAchievements.mockResolvedValue({ achievements: OWN, annual_awards: awards, annual_catalog: catalog });
    const { result } = renderHook(() => useAchievements());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.annualAwards).toBe(awards);
    expect(result.current.annualCatalog).toBe(catalog);
  });

  it("from a server that says nothing of them, an older one, the annual badges are empty and nothing is said", async () => {
    getLocalAchievements.mockResolvedValue({ achievements: OWN });
    const { result } = renderHook(() => useAchievements());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.annualAwards).toEqual([]);
    expect(result.current.annualCatalog).toEqual([]);
  });
});

describe("useAchievements, computing again", () => {
  const EVENT = "tt.usageMoved";
  const render = (props = {}) => renderHook((over) => useAchievements({ refreshOn: EVENT, ...over }), { initialProps: props });
  const moved = () => act(async () => { window.dispatchEvent(new Event(EVENT)); });

  it("computes again when the event comes, keeping what was computed on show; a result that is the same is the same array", async () => {
    getLocalAchievements.mockResolvedValue({ achievements: OWN });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(getLocalAchievements).toHaveBeenCalledTimes(1);
    // Nothing of another event is taken for this one.
    await act(async () => { window.dispatchEvent(new Event("tt.somethingElse")); });
    expect(getLocalAchievements).toHaveBeenCalledTimes(1);
    getLocalAchievements.mockResolvedValue({ achievements: OWN.map((entry) => ({ ...entry })) });
    await moved();
    await settle();
    expect(getLocalAchievements).toHaveBeenCalledTimes(2);
    // The same result, as a new array from the endpoint: what is on show is not replaced, so nothing downstream asks the account again.
    expect(result.current.status).toBe("ready");
    expect(result.current.achievements).toBe(OWN);
    // A badge earned since: on show at once.
    const grown = [badge("project_hopper", 2, 6, { bronze: "2026-11-01T10:00:00Z", silver: "2026-12-03T10:00:00Z" }), ...OWN.slice(1)];
    getLocalAchievements.mockResolvedValue({ achievements: grown });
    await moved();
    await waitFor(() => expect(result.current.achievements).toBe(grown));
    expect(getLocalAchievements).toHaveBeenCalledTimes(3);
  });

  it("a refresh that fails leaves what was computed last time on show", async () => {
    getLocalAchievements.mockResolvedValue({ achievements: OWN });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    getLocalAchievements.mockRejectedValue(new Error("local server down"));
    await moved();
    await settle();
    expect(result.current.status).toBe("ready");
    expect(result.current.achievements).toBe(OWN);
  });

  it("while disabled, as where no local server answers, asks nothing and says so", async () => {
    const { result } = render({ enabled: false });
    await settle();
    expect(result.current).toEqual({ status: "disabled", achievements: [], annualAwards: [], annualCatalog: [], error: null });
    expect(getLocalAchievements).not.toHaveBeenCalled();
  });
});

describe("useCloudSyncPreference", () => {
  it("reads the switch where the Settings page keeps it, off until it is turned on", async () => {
    prefs.getCloudSyncEnabled.mockReturnValue(false);
    const { result } = renderHook(() => useCloudSyncPreference());
    expect(result.current).toBe(false);
    expect(prefs.getCloudSyncEnabled).toHaveBeenCalled();
    // Turned in this tab.
    prefs.getCloudSyncEnabled.mockReturnValue(true);
    await act(async () => { window.dispatchEvent(new Event("tt.cloudSyncChanged")); });
    expect(result.current).toBe(true);
    // Turned in another tab of the dashboard.
    prefs.getCloudSyncEnabled.mockReturnValue(false);
    await act(async () => { window.dispatchEvent(new Event("storage")); });
    expect(result.current).toBe(false);
    expect(window.localStorage.length).toBe(0);
  });

  it("reads it again when the page is opened after it was turned", async () => {
    prefs.getCloudSyncEnabled.mockReturnValue(true);
    expect(renderHook(() => useCloudSyncPreference()).result.current).toBe(true);
    prefs.getCloudSyncEnabled.mockReturnValue(false);
    expect(renderHook(() => useCloudSyncPreference()).result.current).toBe(false);
  });
});

describe("useAccountDeviceBadges with nobody to ask", () => {
  it("signed out, hands back the device's badges untouched and asks nothing, whatever the switch is", async () => {
    for (const cloudSyncOn of [false, true]) {
      const { result } = renderHook(() => useAccountDeviceBadges({ signedIn: false, userId: null, getAccessToken, local: LOCAL, cloudSyncOn }));
      await settle();
      expect(result.current).toEqual({ status: "device", scope: "local", achievements: OWN, settled: true, ...ELSE });
    }
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("asks nothing while the device is still computing, nor when what it computed holds none of the badges", async () => {
    for (const cloudSyncOn of [false, true]) {
      const { result, rerender } = renderHook(
        ({ local }) => useAccountDeviceBadges({ signedIn: true, userId: "user-1", getAccessToken, local, cloudSyncOn }),
        { initialProps: { local: { status: "loading", achievements: [], error: null } } },
      );
      await settle();
      expect(result.current).toMatchObject({ status: "device", scope: "local", settled: true });
      // An endpoint that answers with none of the four is nothing to ask about either.
      rerender({ local: { status: "ready", achievements: [badge("token_titan", 3, 500)], error: null } });
      await settle();
      expect(result.current).toMatchObject({ status: "device", scope: "local", settled: true });
      expect(result.current.achievements[0].id).toBe("token_titan");
    }
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });
});

describe("useAccountDeviceBadges on the web dashboard, which has no local server", () => {
  const render = (props = {}) => renderHook(
    (over) => useAccountDeviceBadges({ getAccessToken, local: WEB, ...over }),
    { initialProps: { signedIn: true, userId: "user-1", cloudSyncOn: false, ...props } },
  );

  it("asks the account for its badges and shows them as its devices reported them, whatever the cloud sync switch is", async () => {
    for (const cloudSyncOn of [false, true]) {
      getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
      const { result, unmount } = render({ cloudSyncOn });
      expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: false });
      await waitFor(() => expect(result.current.status).toBe("account"));
      // One read, with the caller's token. Nothing is reported from the web:
      // there is nothing computed here, and the switch is a device's.
      expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
      expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
      expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
      // What is shown is the result alone — the tier, the metric, the hours —
      // under the account's label. No ladder comes with a row.
      expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true, reason: null });
      expect(result.current.achievements).toEqual([
        { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T00:00:00.000Z" } },
        { id: "project_devotion", tier: 2, metric_value: 9000, achieved: { ...noHours, bronze: "2026-03-01T00:00:00.000Z", silver: "2026-04-01T00:00:00.000Z" } },
        { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours },
      ]);
      expect(lastReportedBadges("user-1")).toBeNull();
      expect(window.localStorage.length).toBe(0);
      saidNothing();
      unmount();
      vi.clearAllMocks();
    }
  });

  it("signed out there, asks nothing", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render({ signedIn: false, userId: null });
    await settle();
    expect(result.current).toEqual({ status: "device", scope: "local", achievements: [], settled: true, ...ELSE });
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("when no device has reported anything, the badges are the account's and there are none", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(result.current).toMatchObject({ scope: "account", achievements: [] });
  });

  it("becomes a device's badges, laid over the account's, once a local server answers", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    rerender({ signedIn: true, userId: "user-1", cloudSyncOn: false, local: LOCAL });
    // This device's own result is shown at once, and the account's laid over it once read.
    await waitFor(() => {
      expect(result.current.status).toBe("account");
      expect(result.current.achievements[1]?.next_threshold).toBe(1000);
    });
    // This device's ladder is back, read for the tier the account's row is at.
    expect(result.current.achievements.map((entry) => [entry.id, entry.tier, entry.next_threshold]))
      .toEqual([["project_hopper", 1, 100], ["project_devotion", 2, 1000], ["night_owl", 0, 10]]);
  });

  it("when the account cannot be reached, says so, and asks again when told to", async () => {
    vi.useFakeTimers();
    getAccountDeviceBadges.mockRejectedValue(OFFLINE());
    const { result } = render();
    await pass(ACCOUNT_BADGES_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0) + 1);
    expect(result.current).toEqual(UNAVAILABLE([], "network"));
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(3);
    // The page's way to ask once more. The wall keeps what it has while it waits.
    let answer;
    getAccountDeviceBadges.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await askAgain(result);
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: true });
    await act(async () => { answer({ achievements: HELD }); });
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(4);
    expect(tiers(result)).toEqual([["project_hopper", 1], ["project_devotion", 2], ["night_owl", 0]]);
    saidNothing();
  });
});

describe("useAccountDeviceBadges, signed in with cloud sync on", () => {
  const render = (props = {}) => renderHook(
    (over) => useAccountDeviceBadges({ getAccessToken, local: LOCAL, cloudSyncOn: true, ...over }),
    { initialProps: { signedIn: true, userId: "user-1", ...props } },
  );
  const retriesDone = () => pass(ACCOUNT_BADGES_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0) + 1);

  it("reports the device's result, then shows the account's", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    // Nothing of the account's is shown before it answered, and there is something to wait for.
    expect(result.current).toEqual({ status: "syncing", scope: "local", achievements: OWN, settled: false, ...ELSE });
    await waitFor(() => expect(result.current.status).toBe("account"));
    // What was sent is the result alone, with the caller's token.
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    // What is shown is the account's result, under the account's label.
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true, reason: null });
    expect(result.current.achievements.map((entry) => [entry.id, entry.tier, entry.metric_value, entry.next_threshold]))
      .toEqual([["project_hopper", 1, 4, 100], ["project_devotion", 2, 9000, 1000], ["night_owl", 0, 3, 10]]);
    // And the device remembers what the account took, in memory only.
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
    expect(window.localStorage.length).toBe(0);
    saidNothing();
  });

  it("does not report the same badges twice in one run of the app, and reads what the other devices reported", async () => {
    rememberReported("user-1");
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
    expect(tiers(result)).toEqual([["project_hopper", 1], ["project_devotion", 2], ["night_owl", 0]]);
  });

  it("reports a badge earned while the app is open: what is remembered is the payload, not that one was sent", async () => {
    rememberReported("user-1");
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const grown = [badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }), badge("project_devotion", 0, 2500), badge("night_owl", 1, 12, { bronze: "2026-12-03T02:00:00Z" })];
    pushAccountDeviceBadges.mockResolvedValue({ achievements: [...HELD.slice(0, 2), { id: "night_owl", tier: 1, metric_value: 12, achieved: { ...noHours, bronze: "2026-12-03T02:00:00.000Z" }, updated_at: "2026-12-03T02:00:00.000Z" }] });
    const { result } = render({ local: { status: "ready", achievements: grown, error: null } });
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges.mock.calls[0][0].achievements[2]).toEqual({ id: "night_owl", tier: 1, metric_value: 12, achieved: { ...noHours, bronze: "2026-12-03T02:00:00Z" } });
    expect(JSON.parse(lastReportedBadges("user-1"))[2].metric_value).toBe(12);
    expect(lastReportedBadges("user-2")).toBeNull();
  });

  it("reports again when the account has lost what it was told: a read with less in it than the device said", async () => {
    rememberReported("user-1");
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD.slice(0, 1) });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current.achievements.map((entry) => entry.id)).toEqual(["project_hopper", "project_devotion", "night_owl"]);
  });

  it("falls back to the device's own badges when the instance has no such function, says why, and asks nothing more", async () => {
    pushAccountDeviceBadges.mockRejectedValue(MISSING);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current).toEqual(UNAVAILABLE(OWN, "missing"));
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
    // And it does not keep asking: not on a timer, not when the network comes
    // back — that is not what kept it — and not until the page is opened again.
    vi.useFakeTimers();
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60 * 1000); });
    await backOnline();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(result.current.status).toBe("unavailable");
  });

  it("when nothing answers, asks again a second and four seconds on; then says so, and shows the device's own", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockRejectedValue(OFFLINE());
    const { result } = render();
    await pass(0);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: false });
    expect(ACCOUNT_BADGES_RETRY_DELAYS_MS).toEqual([1000, 4000]);
    await pass(999);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    await pass(3999);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    await pass(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual(UNAVAILABLE(OWN, "network"));
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });

  it("asks once more when the network comes back", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockRejectedValue(OFFLINE());
    const { result } = render();
    await retriesDone();
    expect(result.current).toEqual(UNAVAILABLE(OWN, "network"));
    // On show meanwhile: the device's own badges, and the wall does not blank for the asking.
    let answer;
    pushAccountDeviceBadges.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await backOnline();
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: true });
    expect(result.current.achievements).toBe(OWN);
    await act(async () => { answer({ achievements: HELD }); });
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(4);
    expect(result.current.achievements[1].tier).toBe(2);
  });

  it("when the server answers with an error, asks again the same way, and takes its answer when it gives one", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockRejectedValue(ERRED());
    const { result } = render();
    await pass(1000);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    await retriesDone();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
  });

  it("when the server keeps answering with an error, ends on the device's own badges and says that the server erred", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockRejectedValue(ERRED());
    const { result } = render();
    await retriesDone();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual(UNAVAILABLE(OWN, "server"));
    // A busy server that says to come back later is the same.
    pushAccountDeviceBadges.mockRejectedValue(Object.assign(new Error("Request failed with HTTP 429"), { status: 429 }));
    const again = render();
    await retriesDone();
    expect(again.result.current).toEqual(UNAVAILABLE(OWN, "server"));
  });

  it("an answer that holds no badges is not an answer: it is asked again, and nothing is remembered", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockResolvedValue({ error: "Failed to save achievements" });
    const { result } = render();
    await retriesDone();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual(UNAVAILABLE(OWN, "server"));
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });

  it("when the sign-in is no longer accepted, says so at once and asks nothing more", async () => {
    pushAccountDeviceBadges.mockRejectedValue(UNAUTHORIZED);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current).toEqual(UNAVAILABLE(OWN, "session"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(lastReportedBadges("user-1")).toBeNull();
  });

  it("waits for the token of the first frames, while the sign-in is still being restored", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    getAccessToken.mockResolvedValueOnce(null);
    const { result } = render();
    await pass(0);
    // Nothing is sent without a token; the sign-in is asked again for one.
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    await pass(ACCOUNT_BADGES_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0));
    expect(result.current).toMatchObject({ status: "account", scope: "account" });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
  });

  it("asks nothing without a token it can send, and says that the sign-in is the reason", async () => {
    vi.useFakeTimers();
    getAccessToken.mockResolvedValue(null);
    const { result } = render();
    await retriesDone();
    expect(result.current).toEqual(UNAVAILABLE(OWN, "session"));
    expect(getAccessToken.mock.calls.length).toBeGreaterThan(1);
    // A token that is not shaped like one is not sent either.
    getAccessToken.mockResolvedValue("opaque-token");
    const again = render();
    await settle();
    expect(again.result.current).toEqual(UNAVAILABLE(OWN, "session"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(lastReportedBadges("user-1")).toBeNull();
  });

  it("asks again when told to, without blanking what is on show", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    // The badges are as they were reported: asking again is a read.
    let answer;
    getAccountDeviceBadges.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    await askAgain(result);
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: true });
    expect(result.current.achievements[1].tier).toBe(2);
    await act(async () => { answer({ achievements: HELD }); });
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
  });

  it("on an instance built before the fourth badge, sends the report again without it, and leaves it out from then on", async () => {
    pushAccountDeviceBadges.mockRejectedValueOnce(REFUSED);
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const local = { status: "ready", achievements: FOUR, error: null };
    const { result } = render({ local });
    await waitFor(() => expect(result.current.status).toBe("account"));
    // The whole report first, then the three the instance knows.
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    expect(pushAccountDeviceBadges.mock.calls[0][0].achievements).toEqual(FOUR_REPORT);
    expect(pushAccountDeviceBadges.mock.calls[1][0].achievements).toEqual(REPORT);
    expect(refusedBadges()).toEqual(["model_devotion"]);
    // The account has no row for the fourth: it stays this device's own result,
    // among the account's.
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(result.current.achievements.map((entry) => [entry.id, entry.tier, entry.metric_value]))
      .toEqual([["project_hopper", 1, 4], ["project_devotion", 2, 9000], ["model_devotion", 1, 150000], ["night_owl", 0, 3]]);
    // What is remembered is the report the account took. Opened again, the
    // three are not reported a second time; they are read.
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
    pushAccountDeviceBadges.mockClear();
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const again = render({ local });
    await waitFor(() => expect(again.result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
    expect(window.localStorage.length).toBe(0);
    saidNothing();
  });

  it("takes a refusal for that only when the report holds a badge the instance was not built with: the account's badges are read all the same", async () => {
    // The three an instance had from the start: a refusal is not about a
    // fourth, and nothing is sent again. What the account holds is still shown.
    pushAccountDeviceBadges.mockRejectedValue(REFUSED);
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(tiers(result)).toEqual([["project_hopper", 1], ["project_devotion", 2], ["night_owl", 0]]);
    expect(refusedBadges()).toEqual([]);
    // The account was not told this device's result: nothing is remembered as taken.
    expect(lastReportedBadges("user-1")).toBeNull();
  });

  it("shows the device's own badges and says the report was refused when the account cannot be read either", async () => {
    pushAccountDeviceBadges.mockRejectedValue(REFUSED);
    getAccountDeviceBadges.mockRejectedValue(REFUSED);
    const { result } = render({ local: { status: "ready", achievements: FOUR, error: null } });
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(UNAVAILABLE(FOUR, "refused"));
    expect(refusedBadges()).toEqual([]);
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });

  it("stops showing the account's badges the moment the user is signed out", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(result.current.achievements[1].tier).toBe(2);
    rerender({ signedIn: false, userId: null });
    await settle();
    expect(result.current).toEqual({ status: "device", scope: "local", achievements: OWN, settled: true, ...ELSE });
    expect(result.current.achievements[1].tier).toBe(0);
  });

  it("shows one account's badges to that account alone, and remembers each one's report apart", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    // Another account signs in: while they are asked about, the badges on
    // show are this device's own, not the first account's.
    rerender({ signedIn: true, userId: "user-2" });
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: false });
    expect(result.current.achievements[1].tier).toBe(0);
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    // Each account's report is remembered under its own name.
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
    expect(lastReportedBadges("user-2")).toBe(JSON.stringify(REPORT));
    forgetReportedBadges();
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(lastReportedBadges("user-2")).toBeNull();
  });

  it("stops waiting for an answer that is long in coming, and takes it when it comes", async () => {
    vi.useFakeTimers();
    let answer;
    pushAccountDeviceBadges.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { result } = render();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(ACCOUNT_BADGES_WAIT_MS - 1); });
    expect(result.current.settled).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    // The page may show the device's badges now; the account's are still waited for.
    expect(result.current).toMatchObject({ status: "syncing", scope: "local", settled: true });
    await act(async () => { answer({ achievements: HELD }); await vi.advanceTimersByTimeAsync(0); });
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    expect(result.current.achievements[1].tier).toBe(2);
  });
});

describe("useAccountDeviceBadges, signed in with cloud sync off", () => {
  // `rerender` is given the whole set of options, not only what changed.
  const render = (props = {}) => renderHook(
    (over) => useAccountDeviceBadges({ getAccessToken, local: LOCAL, cloudSyncOn: false, ...over }),
    { initialProps: { signedIn: true, userId: "user-1", ...props } },
  );

  it("never reports: it reads, and shows the best of this device's own results and what the others reported", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
    // Another device's result where it is better, this device's own where it is.
    expect(result.current.achievements.map((entry) => [entry.id, entry.tier, entry.metric_value, entry.next_threshold]))
      .toEqual([["project_hopper", 1, 4, 100], ["project_devotion", 2, 9000, 1000], ["night_owl", 0, 3, 10]]);
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(window.localStorage.length).toBe(0);
    saidNothing();
  });

  it("shows this device's own results alone when no device has reported anything", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(result.current.achievements.map((entry) => [entry.tier, entry.metric_value])).toEqual([[1, 4], [0, 2500], [0, 3]]);
    // What other devices reported earlier, less than this device has, is not shown over it.
    getAccountDeviceBadges.mockResolvedValue({ achievements: [{ id: "project_devotion", tier: 0, metric_value: 500, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" }] });
    const again = render();
    await waitFor(() => expect(again.result.current.status).toBe("account"));
    expect(again.result.current.achievements.map((entry) => [entry.tier, entry.metric_value])).toEqual([[1, 4], [0, 2500], [0, 3]]);
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("does not send a report the account is missing, even one it is said to have taken before", async () => {
    rememberReported("user-1");
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("with no such function on the instance, falls back to the device's own badges after that one request", async () => {
    getAccountDeviceBadges.mockRejectedValue(MISSING);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current).toEqual(UNAVAILABLE(OWN, "missing"));
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
  });

  it("reads while the switch is off, and reports once it is turned on", async () => {
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    rerender({ signedIn: true, userId: "user-1", cloudSyncOn: true });
    await waitFor(() => expect(result.current.achievements[1].tier).toBe(2));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
  });

  it("stops reporting the moment the switch is turned off", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render({ cloudSyncOn: true });
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    rerender({ signedIn: true, userId: "user-1", cloudSyncOn: false });
    await waitFor(() => expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.status).toBe("account"));
    // The badges are still the account's; the report is not sent again.
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "account", scope: "account" });
  });
});

describe("useAccountDeviceBadges when the device only reports, as the app does from the moment it is open", () => {
  const render = (props = {}) => renderHook(
    (over) => useAccountDeviceBadges({ getAccessToken, local: LOCAL, cloudSyncOn: true, onlyReport: true, ...over }),
    { initialProps: { signedIn: true, userId: "user-1", ...props } },
  );

  it("reports the device's result once it has it, and reads nothing", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
  });

  it("sends nothing while the badges are as the account took them, opened as often as the app is", async () => {
    rememberReported("user-1");
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    await settle();
    expect(result.current).toMatchObject({ status: "device", settled: true });
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it("reports again once the device's badges changed", async () => {
    rememberReported("user-1");
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const grown = [badge("project_hopper", 2, 6, { bronze: "2026-11-01T10:00:00Z", silver: "2026-12-03T10:00:00Z" }), ...OWN.slice(1)];
    const { result } = render({ local: { status: "ready", achievements: grown, error: null } });
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges.mock.calls[0][0].achievements[0].tier).toBe(2);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("with the switch off, or signed out, asks nothing at all", async () => {
    for (const over of [{ cloudSyncOn: false }, { signedIn: false, userId: null }]) {
      const { result } = render(over);
      await settle();
      expect(result.current).toMatchObject({ status: "device", settled: true });
    }
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("on an instance built before the fourth badge, sends the three it knows and reads nothing", async () => {
    pushAccountDeviceBadges.mockRejectedValueOnce(REFUSED);
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render({ local: { status: "ready", achievements: FOUR, error: null } });
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(pushAccountDeviceBadges.mock.calls.map((call) => call[0].achievements)).toEqual([FOUR_REPORT, REPORT]);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(refusedBadges()).toEqual(["model_devotion"]);
  });

  it("when nothing answers, asks again as the page does, and remembers nothing until it is taken", async () => {
    vi.useFakeTimers();
    pushAccountDeviceBadges.mockRejectedValue(OFFLINE());
    const { result } = render();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(result.current).toMatchObject({ status: "unavailable", reason: "network" });
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
  });
});

// What the device computes from 2.2.5 on, the fourth badge in its place; and
// what an instance whose badges function was not deployed again answers a
// report that carries it: it refuses the whole report.
const FOUR = [...OWN.slice(0, 2), badge("model_devotion", 1, 150000, { bronze: "2026-11-20T10:00:00Z" }), ...OWN.slice(2)];
const FOUR_REPORT = [...REPORT.slice(0, 2), { id: "model_devotion", tier: 1, metric_value: 150000, achieved: { ...noHours, bronze: "2026-11-20T10:00:00Z" } }, ...REPORT.slice(2)];

// What the hook is told the device reported before: the payload as it was sent.
function rememberReported(userId) {
  rememberReportedBadges(userId, JSON.stringify(REPORT));
}
