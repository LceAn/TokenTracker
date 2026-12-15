import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccountDeviceBadges, getLocalAchievements, pushAccountDeviceBadges } from "../lib/api";
import { forgetReportedBadges, lastReportedBadges, rememberReportedBadges, refusedBadges } from "../ui/achievements/device-badges";
import { ACCOUNT_BADGES_WAIT_MS, useAccountDeviceBadges, useAchievements, useCloudSyncPreference } from "./use-achievements";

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
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "project_devotion", tier: 2, metric_value: 9000, achieved: { ...noHours, bronze: "2026-03-01T00:00:00.000Z", silver: "2026-04-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
];
// A token InsForge would take: three parts, the middle a JSON payload.
const TOKEN = `${Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "user-1", exp: 4102444800 })).toString("base64url")}.sig`;
const MISSING = Object.assign(new Error("Request failed with HTTP 404"), { status: 404, reason: "Function not found or not active" });
// What the device computes from 2.2.5 on, the fourth badge in its place; and
// what an instance whose badges function was not deployed again answers a
// report that carries it: it refuses the whole report.
const FOUR = [...OWN.slice(0, 2), badge("model_devotion", 1, 150000, { bronze: "2026-11-20T10:00:00Z" }), ...OWN.slice(2)];
const FOUR_REPORT = [...REPORT.slice(0, 2), { id: "model_devotion", tier: 1, metric_value: 150000, achieved: { ...noHours, bronze: "2026-11-20T10:00:00Z" } }, ...REPORT.slice(2)];
const REFUSED = Object.assign(new Error("Request failed with HTTP 400"), { status: 400 });
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const LOCAL = { status: "ready", achievements: OWN, error: null };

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
    expect(result.current.error.message).toBe("local server down");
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
      expect(result.current).toEqual({ status: "device", scope: "local", achievements: OWN, settled: true });
    }
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("asks nothing while the device has no result, or could not compute one, as on the web dashboard", async () => {
    for (const cloudSyncOn of [false, true]) {
      const { result, rerender } = renderHook(
        ({ local }) => useAccountDeviceBadges({ signedIn: true, userId: "user-1", getAccessToken, local, cloudSyncOn }),
        { initialProps: { local: { status: "loading", achievements: [], error: null } } },
      );
      await settle();
      expect(result.current).toMatchObject({ status: "device", scope: "local", settled: true });
      // What the deployed web dashboard gets: there is no local server behind it.
      rerender({ local: { status: "error", achievements: [], error: Object.assign(new Error("Local API is unavailable on this host"), { status: 404 }) } });
      await settle();
      expect(result.current).toMatchObject({ status: "device", scope: "local", achievements: [], settled: true });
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

describe("useAccountDeviceBadges, signed in with cloud sync on", () => {
  const render = (props = {}) => renderHook(
    (over) => useAccountDeviceBadges({ getAccessToken, local: LOCAL, cloudSyncOn: true, ...over }),
    { initialProps: { signedIn: true, userId: "user-1", ...props } },
  );

  it("reports the device's result, then shows the account's", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result } = render();
    // Nothing of the account's is shown before it answered, and there is something to wait for.
    expect(result.current).toEqual({ status: "syncing", scope: "local", achievements: OWN, settled: false });
    await waitFor(() => expect(result.current.status).toBe("account"));
    // What is sent is the result alone, with the caller's token.
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    // What is shown is the account's result, under the account's label.
    expect(result.current).toMatchObject({ status: "account", scope: "account", settled: true });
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
    expect(result.current.achievements.map((entry) => [entry.id, entry.tier])).toEqual([["project_hopper", 1], ["project_devotion", 2], ["night_owl", 0]]);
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

  it("falls back to the device's own badges without a word when the instance has no such function, and asks nothing more", async () => {
    pushAccountDeviceBadges.mockRejectedValue(MISSING);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current).toEqual({ status: "unavailable", scope: "local", achievements: OWN, settled: true });
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
    // And it does not keep asking: not on a timer, and not again until the page is opened again.
    vi.useFakeTimers();
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60 * 1000); });
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(result.current.status).toBe("unavailable");
  });

  it("falls back the same way when the request fails for any other reason", async () => {
    pushAccountDeviceBadges.mockRejectedValue(new TypeError("Failed to fetch"));
    const first = render();
    await waitFor(() => expect(first.result.current.status).toBe("unavailable"));
    expect(first.result.current.achievements).toBe(OWN);
    // An answer that is not an answer is the same, and is not remembered.
    pushAccountDeviceBadges.mockResolvedValue({ error: "Failed to save achievements" });
    const second = render();
    await waitFor(() => expect(second.result.current.status).toBe("unavailable"));
    expect(second.result.current.achievements).toBe(OWN);
    expect(second.result.current.scope).toBe("local");
    expect(lastReportedBadges("user-1")).toBeNull();
    // A read that fails is the same.
    rememberReported("user-1");
    getAccountDeviceBadges.mockRejectedValue(new Error("Failed to fetch"));
    const third = render();
    await waitFor(() => expect(third.result.current.status).toBe("unavailable"));
    expect(third.result.current.achievements).toBe(OWN);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    saidNothing();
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

  it("takes a refusal for that only when the report holds a badge the instance was not built with", async () => {
    // The three an instance had from the start: a refusal is not about a
    // fourth, and nothing is sent again.
    pushAccountDeviceBadges.mockRejectedValue(REFUSED);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ status: "unavailable", scope: "local", achievements: OWN, settled: true });
    expect(refusedBadges()).toEqual([]);
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });

  it("shows the device's own badges when the instance refuses the rest as well", async () => {
    pushAccountDeviceBadges.mockRejectedValue(REFUSED);
    const { result } = render({ local: { status: "ready", achievements: FOUR, error: null } });
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual({ status: "unavailable", scope: "local", achievements: FOUR, settled: true });
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });

  it("asks nothing without a token it can send", async () => {
    getAccessToken.mockResolvedValue(null);
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
    expect(result.current.achievements).toBe(OWN);
    // A token that is not shaped like one is not sent either.
    getAccessToken.mockResolvedValue("opaque-token");
    const again = render();
    await waitFor(() => expect(again.result.current.status).toBe("unavailable"));
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    expect(lastReportedBadges("user-1")).toBeNull();
  });

  it("stops showing the account's badges the moment the user is signed out", async () => {
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { result, rerender } = render();
    await waitFor(() => expect(result.current.status).toBe("account"));
    expect(result.current.achievements[1].tier).toBe(2);
    rerender({ signedIn: false, userId: null });
    await settle();
    expect(result.current).toEqual({ status: "device", scope: "local", achievements: OWN, settled: true });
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
    expect(result.current).toEqual({ status: "unavailable", scope: "local", achievements: OWN, settled: true });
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

// What the hook is told the device reported before: the payload as it was sent.
function rememberReported(userId) {
  rememberReportedBadges(userId, JSON.stringify(REPORT));
}
