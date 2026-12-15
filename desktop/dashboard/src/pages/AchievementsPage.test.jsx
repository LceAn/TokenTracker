import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccountDeviceBadges, getLocalAchievements, getUserBadges, pushAccountDeviceBadges } from "../lib/api";
import { forgetReportedBadges, lastReportedBadges, rememberReportedBadges } from "../ui/achievements/device-badges.js";
import AchievementsPage, { cloudBadgesSettled, resolveCloudBadgeIdentity } from "./AchievementsPage.jsx";

// The words the page shows. The registry has no text yet for the label the
// account's badges carry; what matters here is which key is asked for.
const LABELS = vi.hoisted(() => ({
  "achievements.page.title": "Achievements",
  "achievements.page.local_note": "The badges this device computes stay on this device.",
  "achievements.scope.local": "Local",
  "achievements.scope.account": "Account-wide",
  "achievements.badge.token_titan.name": "Token Titan",
  "achievements.badge.project_hopper.name": "Project Hopper",
  "achievements.badge.project_devotion.name": "Project Devotion",
  "achievements.badge.model_devotion.name": "Model Devotion",
  "achievements.badge.night_owl.name": "Night Owl",
  "achievements.tier.bronze": "Bronze",
  "achievements.tier.silver": "Silver",
  "achievements.tier.gold": "Gold",
  "achievements.modal.locked": "Locked",
  "achievements.signin.prompt": "Sign in to earn cloud achievements and show them on the leaderboard.",
}));

const auth = vi.hoisted(() => ({
  enabled: true,
  loading: false,
  user: null,
  getAccessToken: vi.fn(),
}));

// The cloud sync switch of the Settings page, as each test sets it.
const prefs = vi.hoisted(() => ({ cloudSyncOn: true }));

vi.mock("../lib/api", () => ({
  getLocalAchievements: vi.fn(),
  getUserBadges: vi.fn(),
  getAccountDeviceBadges: vi.fn(),
  pushAccountDeviceBadges: vi.fn(),
}));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../lib/cloud-sync-prefs", () => ({ getCloudSyncEnabled: () => prefs.cloudSyncOn }));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));
vi.mock("../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));

// A token InsForge would take: three parts, the middle a JSON payload.
const TOKEN = `${Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "user-1", exp: 4102444800 })).toString("base64url")}.sig`;
const MISSING = Object.assign(new Error("Request failed with HTTP 404"), { status: 404, reason: "Function not found or not active" });
// What the deployed web dashboard gets from the local endpoint: there is no local server behind it.
const NO_LOCAL_SERVER = Object.assign(new Error("Local API is unavailable on this host"), { status: 404, code: "LOCAL_API_UNAVAILABLE" });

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
// What this device computed: bronze in projects, and nothing in the other three.
const OWN = [
  badge("project_hopper", 1, 4, { bronze: "2026-11-01T10:00:00Z" }),
  badge("project_devotion", 0, 2500),
  badge("model_devotion", 0, 900),
  badge("night_owl", 0, 3),
];
// What it reports for them.
const REPORT = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T10:00:00Z" } },
  { id: "project_devotion", tier: 0, metric_value: 2500, achieved: noHours },
  { id: "model_devotion", tier: 0, metric_value: 900, achieved: noHours },
  { id: "night_owl", tier: 0, metric_value: 3, achieved: noHours },
];
// What the account holds: another of its devices got further in two of them.
const HELD = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { ...noHours, bronze: "2026-11-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "project_devotion", tier: 2, metric_value: 9000, achieved: { ...noHours, bronze: "2026-03-01T00:00:00.000Z", silver: "2026-04-01T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "model_devotion", tier: 0, metric_value: 900, achieved: noHours, updated_at: "2026-12-01T00:00:00.000Z" },
  { id: "night_owl", tier: 3, metric_value: 60, achieved: { ...noHours, bronze: "2026-01-05T00:00:00.000Z", silver: "2026-02-06T00:00:00.000Z", gold: "2026-03-07T00:00:00.000Z" }, updated_at: "2026-12-01T00:00:00.000Z" },
];
// A badge of the cloud's, as the badges-only profile answers.
const CLOUD = [
  { id: "token_titan", tier: 2, metric_value: 50, thresholds: [1, 10, 100, 1000], lower_is_better: false, next_threshold: 100,
    achieved: { ...noHours, bronze: "2026-06-01T00:00:00Z", silver: "2026-06-02T00:00:00Z" } },
];

// The page, on its own route: it links to the sign-in page.
function renderPage() {
  return render(<MemoryRouter><AchievementsPage /></MemoryRouter>);
}
const shown = (name, tier) => screen.findByRole("button", { name: `achievements.badge.aria:${JSON.stringify({ name, tier })}` });
const markers = (container, label) => container.querySelectorAll(`span[aria-label="${label}"]`);
const LOCAL_NOTE = "The badges this device computes stay on this device.";
const ACCOUNT_LABEL = "Account-wide";
const saidNothing = () => {
  for (const spy of quiet) expect(spy).not.toHaveBeenCalled();
};

let quiet;
beforeEach(() => {
  window.localStorage.clear();
  forgetReportedBadges();
  vi.clearAllMocks();
  prefs.cloudSyncOn = true;
  auth.enabled = true;
  auth.loading = false;
  auth.user = null;
  auth.getAccessToken.mockResolvedValue(TOKEN);
  getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN });
  quiet = [vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
});
afterEach(() => {
  for (const spy of quiet) spy.mockRestore();
});

describe("resolveCloudBadgeIdentity", () => {
  it("treats mock mode as a settled signed-in cloud identity", () => {
    expect(
      resolveCloudBadgeIdentity({
        authLoading: true,
        authEnabled: false,
        authUserId: null,
        mockEnabled: true,
      }),
    ).toEqual({ authLoading: false, signedIn: true, userId: "mock-user" });
  });

  it("keeps real auth semantics outside mock mode", () => {
    expect(
      resolveCloudBadgeIdentity({
        authLoading: false,
        authEnabled: true,
        authUserId: "real-user",
        mockEnabled: false,
      }),
    ).toEqual({ authLoading: false, signedIn: true, userId: "real-user" });
  });
});

describe("cloudBadgesSettled", () => {
  it("keeps the wall hidden while auth is hydrating", () => {
    expect(
      cloudBadgesSettled({
        authLoading: true,
        signedIn: false,
        userId: null,
        state: { status: "signed-out", userId: null },
      }),
    ).toBe(false);
  });

  it("keeps the wall hidden when a signed-in user has not settled", () => {
    expect(
      cloudBadgesSettled({
        authLoading: false,
        signedIn: true,
        userId: "new-user",
        state: { status: "signed-out", userId: null },
      }),
    ).toBe(false);
    expect(
      cloudBadgesSettled({
        authLoading: false,
        signedIn: true,
        userId: "new-user",
        state: { status: "ready", userId: "previous-user" },
      }),
    ).toBe(false);
  });

  it("reveals once the current user's request succeeds or fails", () => {
    for (const status of ["ready", "error"]) {
      expect(
        cloudBadgesSettled({
          authLoading: false,
          signedIn: true,
          userId: "current-user",
          state: { status, userId: "current-user" },
        }),
      ).toBe(true);
    }
  });
});

describe("AchievementsPage and the badges a device computes", () => {
  it("signed out, shows them as this device computed them and asks no account, whatever the cloud sync switch is", async () => {
    for (const cloudSyncOn of [true, false]) {
      prefs.cloudSyncOn = cloudSyncOn;
      const { container, unmount } = renderPage();
      await shown("Project Hopper", "Bronze");
      await shown("Project Devotion", "Locked");
      await shown("Model Devotion", "Locked");
      await shown("Night Owl", "Locked");
      // The device's badges carry its own marker, under its own note.
      expect(markers(container, "Local")).toHaveLength(4);
      expect(markers(container, ACCOUNT_LABEL)).toHaveLength(0);
      expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
      expect(screen.getByText("1")).toBeInTheDocument();
      // And the cloud's are not asked for either, as before.
      expect(screen.getByText(LABELS["achievements.signin.prompt"])).toBeInTheDocument();
      unmount();
    }
    expect(getUserBadges).not.toHaveBeenCalled();
    expect(auth.getAccessToken).not.toHaveBeenCalled();
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
  });

  it("on the web dashboard, which has no local server, is as it was and asks no account", async () => {
    for (const cloudSyncOn of [true, false]) {
      prefs.cloudSyncOn = cloudSyncOn;
      auth.user = { id: "user-1" };
      getLocalAchievements.mockRejectedValue(NO_LOCAL_SERVER);
      getUserBadges.mockResolvedValue({ badges: CLOUD, badges_include_unearned: true });
      const { container, unmount } = renderPage();
      await shown("Night Owl", "Locked");
      await shown("Token Titan", "Silver");
      expect(markers(container, "Local")).toHaveLength(4);
      expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
      expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
      expect(getAccountDeviceBadges).not.toHaveBeenCalled();
      expect(lastReportedBadges("user-1")).toBeNull();
      unmount();
    }
  });

  it("signed in with cloud sync on, reports the device's results, waits for the account, and shows its badges", async () => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: CLOUD, badges_include_unearned: true });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { container } = renderPage();
    // While the account is being asked, the wall is not shown yet: it would
    // show the device's own four first and recolor them a moment later.
    expect(screen.queryByRole("button")).toBeNull();

    // What was sent is the device's result alone.
    await shown("Night Owl", "Gold");
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(pushAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN, achievements: REPORT });
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();

    // Two of the four are another device's result now; the other two stay this device's.
    await shown("Project Devotion", "Silver");
    await shown("Project Hopper", "Bronze");
    await shown("Model Devotion", "Locked");
    expect(screen.queryByRole("button", { name: `achievements.badge.aria:${JSON.stringify({ name: "Night Owl", tier: "Locked" })}` })).toBeNull();
    // They are labelled the account's, and the note under the title says so.
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
    expect(markers(container, "Local")).toHaveLength(0);
    expect(screen.getByText(ACCOUNT_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(LOCAL_NOTE)).toBeNull();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(lastReportedBadges("user-1")).toBe(JSON.stringify(REPORT));
    expect(window.localStorage.length).toBe(0);

    // The cloud's badges are as the cloud sent them, untouched by any of it.
    expect(getUserBadges).toHaveBeenCalledWith({ accessToken: TOKEN, userId: "user-1" });
    await shown("Token Titan", "Silver");
    expect(screen.getAllByRole("button")).toHaveLength(16);
    expect(screen.queryByText(LABELS["achievements.signin.prompt"])).toBeNull();
    saidNothing();
  });

  it("signed in with cloud sync on and nothing new to report, reads the account instead of reporting to it", async () => {
    auth.user = { id: "user-1" };
    rememberReportedBadges("user-1", JSON.stringify(REPORT));
    getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { container } = renderPage();
    await shown("Night Owl", "Gold");
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
  });

  it("signed in with cloud sync off, never reports: it reads, and shows the best of this device's own results and what the others reported", async () => {
    prefs.cloudSyncOn = false;
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    const { container } = renderPage();
    await shown("Night Owl", "Gold");
    await shown("Project Devotion", "Silver");
    await shown("Project Hopper", "Bronze");
    // Nothing of this device's usage left it: one read, no report.
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(lastReportedBadges("user-1")).toBeNull();
    expect(window.localStorage.length).toBe(0);
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
    expect(markers(container, "Local")).toHaveLength(0);
    expect(screen.getByText(ACCOUNT_LABEL)).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    saidNothing();
  });

  it("signed in with cloud sync off and nothing reported by any device, shows this device's own results", async () => {
    prefs.cloudSyncOn = false;
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    const { container } = renderPage();
    await shown("Project Hopper", "Bronze");
    await shown("Night Owl", "Locked");
    expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
    expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
  });

  it("signed in on an instance without the function, shows the device's own badges, says nothing, and asks nothing more", async () => {
    for (const cloudSyncOn of [true, false]) {
      prefs.cloudSyncOn = cloudSyncOn;
      auth.user = { id: "user-1" };
      getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
      pushAccountDeviceBadges.mockRejectedValue(MISSING);
      getAccountDeviceBadges.mockRejectedValue(MISSING);
      const { container, unmount } = renderPage();
      await shown("Project Hopper", "Bronze");
      await shown("Night Owl", "Locked");
      await shown("Project Devotion", "Locked");
      await shown("Model Devotion", "Locked");
      // Exactly as signed out, but for the cloud's badges: the device's marker,
      // its own note, its own count, and no word about what could not be done.
      expect(markers(container, "Local")).toHaveLength(4);
      expect(markers(container, ACCOUNT_LABEL)).toHaveLength(0);
      expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
      expect(screen.getByText("1")).toBeInTheDocument();
      // One request found out that there is no such function; none followed it.
      expect(getUserBadges).toHaveBeenCalledTimes(1);
      expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 1 : 0);
      expect(getAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 0 : 1);
      expect(lastReportedBadges("user-1")).toBeNull();
      saidNothing();
      unmount();
      vi.clearAllMocks();
    }
  });

  it("signed in when the account cannot be reached at all, is the same", async () => {
    auth.user = { id: "user-1" };
    getUserBadges.mockRejectedValue(new Error("Request failed with HTTP 500"));
    pushAccountDeviceBadges.mockRejectedValue(new TypeError("Failed to fetch"));
    const { container } = renderPage();
    await shown("Project Hopper", "Bronze");
    await shown("Night Owl", "Locked");
    expect(markers(container, "Local")).toHaveLength(4);
    expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
  });
});
