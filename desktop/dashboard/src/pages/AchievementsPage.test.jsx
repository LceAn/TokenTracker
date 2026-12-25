import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccountDeviceBadges, getLocalAchievements, getPublicVisibility, getUserBadges, pushAccountDeviceBadges, setPublicVisibility } from "../lib/api";
import { forgetReportedBadges, lastReportedBadges, rememberReportedBadges } from "../ui/achievements/device-badges.js";
import { SEEN_KEY } from "../ui/achievements/badge-notices.js";
import { ACCOUNT_BADGES_RETRY_DELAYS_MS, ACCOUNT_BADGES_WAIT_MS } from "../hooks/use-achievements";
import AchievementsPage, { cloudBadgesSettled, resolveCloudBadgeIdentity } from "./AchievementsPage.jsx";

// The words the page shows. What matters here is which key is asked for, and
// with what: a string that takes a parameter comes back as its key and the
// parameter.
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
  "achievements.sync.reason.missing": "This server does not keep badges for an account yet.",
  "achievements.sync.reason.network": "The server did not answer.",
  "achievements.sync.reason.session": "The sign-in is no longer valid. Sign in again.",
  "achievements.sync.retry": "Try again",
  "achievements.share.action": "Make a share image",
  "achievements.share.disabled": "Earn a badge first",
  "wrapped.account_error": "Your annual badges could not be read.",
  "wrapped.open": "Year in review",
}));

const auth = vi.hoisted(() => ({
  enabled: true,
  loading: false,
  user: null,
  getAccessToken: vi.fn(),
}));

// The cloud sync switch of the Settings page, as each test sets it.
const prefs = vi.hoisted(() => ({ cloudSyncOn: true }));

// The annual badges (upstream v1.5.60): where the page looks for them, and
// what the account's answer is, as each test sets it.
const annual = vi.hoisted(() => ({ scope: "local", status: "loading", awards: [], catalog: [] }));

vi.mock("../lib/api", () => ({
  getLocalAchievements: vi.fn(),
  getUserBadges: vi.fn(),
  getAccountDeviceBadges: vi.fn(),
  pushAccountDeviceBadges: vi.fn(),
  getPublicVisibility: vi.fn(),
  setPublicVisibility: vi.fn(),
}));
// This fork: a badge's detail is drawn inline here, as the Windows app draws
// it, so that what it carries can be read without a portal.
vi.mock("../lib/native-bridge.js", async (importOriginal) => ({
  ...(await importOriginal()),
  isNativeWindowsApp: () => true,
}));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../lib/cloud-sync-prefs", () => ({ getCloudSyncEnabled: () => prefs.cloudSyncOn }));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));
// This fork: the share image's dialog is stood in for, so that what opens it,
// and what it is given, are what is read.
vi.mock("../ui/achievements/share/AchievementsShareDialog.jsx", () => ({
  default: ({ open, data }) => {
    if (!open) return null;
    return <div data-testid="share-dialog">{data.name}|{data.site ? "site" : "nosite"}|{data.badges.length}</div>;
  },
}));
vi.mock("../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));
// The annual badges are stood in for too, so that which ones the page hands
// over — this device's or the account's — is what is read.
vi.mock("../hooks/use-wrapped-report", () => ({
  useWrappedSource: () => ({
    scope: annual.scope, owner: annual.scope, localHost: annual.scope === "local", auth: null,
  }),
  useWrappedReport: () => ({ status: annual.status, annualAwards: annual.awards, annualCatalog: annual.catalog }),
}));
vi.mock("../ui/achievements/AnnualAwards.jsx", () => ({
  AnnualAwards: function AnnualStandIn({ scope, awards, catalog }) {
    if (!awards.length) return null;
    const earned = awards.map(function (award) { return award.year; }).join(",");
    return <section data-testid="annual">{scope}|{earned}|{catalog.length}</section>;
  },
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
// What the page says when the account could not be asked, and why.
const note = (reason) => `achievements.sync.unavailable:${JSON.stringify({ reason: LABELS[`achievements.sync.reason.${reason}`] })}`;
const tryAgain = () => screen.getByRole("button", { name: LABELS["achievements.sync.retry"] });
// Under fake time nothing is waited for: what is on the page is asked of it.
const atOnce = (name, tier) => screen.getByRole("button", { name: `achievements.badge.aria:${JSON.stringify({ name, tier })}` });
// Let fake time pass, and with it everything that was waiting on it.
const pass = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
// Longer than the page's wait and every retry together. On a page the first
// ask goes out at the end of a pass, so a small pass comes before this one.
const EVERY_ASK = ACCOUNT_BADGES_WAIT_MS + ACCOUNT_BADGES_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0) + 1000;
const saidNothing = () => {
  for (const spy of quiet) expect(spy).not.toHaveBeenCalled();
};
// This fork: the page keeps one record in this browser — which tiers of which
// badges were seen, for the notice when one is earned — and nothing else.
const keptBesides = () => Object.keys(window.localStorage).filter((key) => key !== SEEN_KEY);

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
  annual.scope = "local";
  annual.status = "loading";
  annual.awards = [];
  annual.catalog = [];
  quiet = [vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
});
afterEach(() => {
  for (const spy of quiet) spy.mockRestore();
  vi.useRealTimers();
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

  it("on the web dashboard, which has no local server, asks the account and shows the badges its devices reported, whatever the cloud sync switch is", async () => {
    for (const cloudSyncOn of [true, false]) {
      prefs.cloudSyncOn = cloudSyncOn;
      auth.user = { id: "user-1" };
      getLocalAchievements.mockRejectedValue(NO_LOCAL_SERVER);
      getUserBadges.mockResolvedValue({ badges: CLOUD, badges_include_unearned: true });
      getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
      const { container, unmount } = renderPage();
      // What the devices reported, at the tier the best of them reached — not a wall of locked faces.
      await shown("Night Owl", "Gold");
      await shown("Project Devotion", "Silver");
      await shown("Project Hopper", "Bronze");
      await shown("Model Devotion", "Locked");
      await shown("Token Titan", "Silver");
      // This fork adds the share image's button to the head; the wall's own are the sixteen badges.
    expect(screen.getAllByRole("button", { name: /^achievements\.badge\.aria:/ })).toHaveLength(16);
      expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
      expect(markers(container, "Local")).toHaveLength(0);
      expect(screen.getByText(ACCOUNT_LABEL)).toBeInTheDocument();
      expect(screen.queryByText(LOCAL_NOTE)).toBeNull();
      expect(screen.getByText("4")).toBeInTheDocument();
      // One read, with the caller's token. Nothing is reported from the web:
      // there is nothing computed here, and the switch is a device's.
      expect(getAccountDeviceBadges).toHaveBeenCalledTimes(1);
      expect(getAccountDeviceBadges).toHaveBeenCalledWith({ accessToken: TOKEN });
      expect(pushAccountDeviceBadges).not.toHaveBeenCalled();
      expect(lastReportedBadges("user-1")).toBeNull();
      expect(screen.queryByText(note("missing"))).toBeNull();
      unmount();
      vi.clearAllMocks();
    }
  });

  it("on the web dashboard with no device having reported anything, the badges are the account's: the cloud's, and none besides", async () => {
    auth.user = { id: "user-1" };
    getLocalAchievements.mockRejectedValue(NO_LOCAL_SERVER);
    getUserBadges.mockResolvedValue({ badges: CLOUD, badges_include_unearned: true });
    getAccountDeviceBadges.mockResolvedValue({ achievements: [] });
    const { container } = renderPage();
    await screen.findByText(ACCOUNT_LABEL);
    await shown("Night Owl", "Locked");
    await shown("Token Titan", "Silver");
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
    expect(screen.getByText("1")).toBeInTheDocument();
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
    expect(keptBesides()).toEqual([]);
    // What is kept names the tiers seen, and nothing of the usage.
    expect(Object.keys(JSON.parse(window.localStorage.getItem(SEEN_KEY))).sort()).toEqual(["account:user-1", "device"]);

    // The cloud's badges are as the cloud sent them, untouched by any of it.
    expect(getUserBadges).toHaveBeenCalledWith({ accessToken: TOKEN, userId: "user-1" });
    await shown("Token Titan", "Silver");
    // This fork adds the share image's button to the head; the wall's own are the sixteen badges.
    expect(screen.getAllByRole("button", { name: /^achievements\.badge\.aria:/ })).toHaveLength(16);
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
    expect(keptBesides()).toEqual([]);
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

  it("signed in on an instance without the function, shows the device's own badges and says why the account's are missing, with the way to ask again", async () => {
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
      // The device's badges as signed out — its marker, its own note, its own
      // count — and, above the wall, what became of the account's.
      expect(markers(container, "Local")).toHaveLength(4);
      expect(markers(container, ACCOUNT_LABEL)).toHaveLength(0);
      expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
      expect(screen.getByText("1")).toBeInTheDocument();
      expect(screen.getByText(note("missing"))).toBeInTheDocument();
      // One request found out that there is no such function; none followed it
      // on its own.
      expect(getUserBadges).toHaveBeenCalledTimes(1);
      expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 1 : 0);
      expect(getAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 0 : 1);
      expect(lastReportedBadges("user-1")).toBeNull();
      saidNothing();
      // Asked again from the page: once more, and the word stays.
      await act(async () => { tryAgain().click(); });
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 2 : 0);
      expect(getAccountDeviceBadges).toHaveBeenCalledTimes(cloudSyncOn ? 0 : 2);
      expect(screen.getByText(note("missing"))).toBeInTheDocument();
      unmount();
      vi.clearAllMocks();
    }
  });

  it("signed in when nothing answers, asks again a second and four seconds on; shows the device's own badges meanwhile, then says the account could not be reached, and asks once more when the network is back", async () => {
    vi.useFakeTimers();
    auth.user = { id: "user-1" };
    getUserBadges.mockRejectedValue(new Error("Request failed with HTTP 500"));
    // Two asks fail; the third is out and not answered yet.
    let answer;
    pushAccountDeviceBadges.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockReturnValue(new Promise((resolve, reject) => { answer = reject; }));
    const { container } = renderPage();
    // Nothing is shown for as long as the account may be waited for.
    await pass(500);
    expect(screen.queryByRole("button")).toBeNull();
    // The wait is over, the account is still being asked: the device's own
    // badges now, and no word yet.
    await pass(EVERY_ASK);
    await pass(0);
    atOnce("Project Hopper", "Bronze");
    atOnce("Night Owl", "Locked");
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    expect(screen.queryByText(note("network"))).toBeNull();
    expect(markers(container, "Local")).toHaveLength(4);
    expect(screen.getByText(LOCAL_NOTE)).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    // The last ask failed too: the page says what became of it, and nothing else is asked.
    await act(async () => { answer(new TypeError("Failed to fetch")); });
    await pass(0);
    expect(screen.getByText(note("network"))).toBeInTheDocument();
    expect(getAccountDeviceBadges).not.toHaveBeenCalled();
    saidNothing();
    // The network is back: asked once more, and the note and the wall stay while it waits.
    let last;
    pushAccountDeviceBadges.mockReturnValue(new Promise((resolve) => { last = resolve; }));
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await pass(0);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(4);
    expect(screen.getByText(note("network"))).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    // Answered: the account's badges, and no word left.
    await act(async () => { last({ achievements: HELD }); });
    await pass(0);
    atOnce("Night Owl", "Gold");
    expect(screen.queryByText(note("network"))).toBeNull();
    expect(screen.queryByText(LOCAL_NOTE)).toBeNull();
    expect(screen.getByText(ACCOUNT_LABEL)).toBeInTheDocument();
    expect(markers(container, ACCOUNT_LABEL)).toHaveLength(4);
  });

  it("signed in, the page's own button asks the account again", async () => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
    pushAccountDeviceBadges.mockRejectedValue(new TypeError("Failed to fetch"));
    vi.useFakeTimers();
    renderPage();
    await pass(500);
    await pass(EVERY_ASK);
    await pass(0);
    expect(screen.getByText(note("network"))).toBeInTheDocument();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(3);
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    await act(async () => { tryAgain().click(); });
    await pass(0);
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(note("network"))).toBeNull();
    expect(screen.queryByText(LOCAL_NOTE)).toBeNull();
    expect(screen.getByText(ACCOUNT_LABEL)).toBeInTheDocument();
  });

  it("signed in when the sign-in is no longer accepted, says so at once, and asks nothing more", async () => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: [], badges_include_unearned: true });
    pushAccountDeviceBadges.mockRejectedValue(Object.assign(new Error("Request failed with HTTP 401"), { status: 401, reason: "Unauthorized" }));
    const { container } = renderPage();
    await shown("Project Hopper", "Bronze");
    await shown("Night Owl", "Locked");
    expect(screen.getByText(note("session"))).toBeInTheDocument();
    expect(pushAccountDeviceBadges).toHaveBeenCalledTimes(1);
    expect(markers(container, "Local")).toHaveLength(4);
    expect(lastReportedBadges("user-1")).toBeNull();
    saidNothing();
  });
});

// This fork: the badge nearest its next tier, said over the wall.
describe("the next goal (this fork)", () => {
  it("is the badge with the most of the way to its next tier behind it, with how much is left", async () => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: CLOUD });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    renderPage();
    await shown("Token Titan", "Silver");
    const goal = document.querySelector("[data-next-goal]");
    expect(goal).not.toBeNull();
    expect(goal.textContent).toContain("achievements.goal.title");
    expect(goal.textContent).toContain("Token Titan");
    expect(goal.textContent).toContain("Gold");
    expect(goal.textContent).toContain('achievements.goal.remaining:{"amount":"50 achievements.unit.tokens"}');
    expect(screen.queryByText("achievements.goal.done")).toBeNull();
  });

  it("is not spoken of where nothing can be measured yet", async () => {
    getLocalAchievements.mockResolvedValue({
      generated_at: "2026-12-01T00:00:00Z",
      achievements: OWN.map((badge) => ({ ...badge, tier: 0, metric_value: 0 })),
    });
    getUserBadges.mockResolvedValue({ badges: [] });
    renderPage();
    await shown("Project Hopper", "Locked");
    expect(document.querySelector("[data-next-goal]")).toBeNull();
  });
});

// This fork: the title and the showcase an account wears on an instance.
describe("the title and the showcase (this fork)", () => {
  // The account signed in, its badges brought, and the switch answering.
  const signedIn = (answer) => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: CLOUD });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    getPublicVisibility.mockResolvedValue(answer);
  };
  // An instance that keeps titles: it answers with the two. Of a save it says back what it kept.
  const instance = (badge_title = { id: "token_titan", tier: 2 }, showcase = []) => ({
    enabled: true, anonymous: false, share_token: null, updated_at: "2026-12-19T00:00:00.000Z",
    badge_title: typeof badge_title === "string" ? { id: badge_title, tier: 2 } : badge_title,
    showcase: showcase.map((id) => ({ id, tier: 2 })),
  });

  it("is offered once the instance says it keeps them: said under the title, marked on the wall, switched in a badge's detail", async () => {
    signedIn(instance());
    setPublicVisibility.mockImplementation(async ({ badge_title, showcase }) => instance(badge_title, showcase));
    renderPage();
    await shown("Token Titan", "Silver");
    expect(await screen.findByText("achievements.profile.hint")).toBeInTheDocument();
    expect(getPublicVisibility).toHaveBeenCalledWith({ accessToken: TOKEN });
    // The title, marked on its coin — once, on the badge it is.
    const marks = document.querySelectorAll('span[aria-label="achievements.title.name"]');
    expect(marks).toHaveLength(1);
    expect(marks[0].closest("button").getAttribute("aria-label")).toContain("Token Titan");
    expect(document.querySelectorAll('span[aria-label="achievements.showcase.name"]')).toHaveLength(0);
    // In the detail: each switch says what is worn, and turns it.
    fireEvent.click(await shown("Token Titan", "Silver"));
    expect(await screen.findByRole("button", { name: "achievements.title.clear" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "achievements.showcase.add" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "achievements.showcase.add" }));
    await waitFor(() => expect(setPublicVisibility).toHaveBeenCalledWith({ accessToken: TOKEN, badge_title: "token_titan", showcase: ["token_titan"] }));
    await waitFor(() => expect(screen.getByRole("button", { name: "achievements.showcase.remove" })).toHaveAttribute("aria-pressed", "true"));
    // Off again, and off the title.
    fireEvent.click(screen.getByRole("button", { name: "achievements.title.clear" }));
    await waitFor(() => expect(setPublicVisibility).toHaveBeenLastCalledWith({ accessToken: TOKEN, badge_title: null, showcase: ["token_titan"] }));
    await waitFor(() => expect(screen.getByRole("button", { name: "achievements.title.set" })).toHaveAttribute("aria-pressed", "false"));
    saidNothing();
  });

  it("is not offered where the answer does not say the instance keeps them, as the official cloud's does not", async () => {
    signedIn({ enabled: true, anonymous: false, share_token: null, updated_at: null, display_name: "Dana", github_url: null, show_github_url: false });
    renderPage();
    await shown("Token Titan", "Silver");
    await waitFor(() => expect(getPublicVisibility).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(screen.queryByText("achievements.profile.hint")).toBeNull();
    expect(document.querySelector('span[aria-label="achievements.title.name"]')).toBeNull();
    fireEvent.click(atOnce("Token Titan", "Silver"));
    await waitFor(() => expect(document.querySelector(".fixed.inset-0")).not.toBeNull());
    expect(document.querySelector("[data-badge-profile-actions]")).toBeNull();
    saidNothing();
  });

  it("is not asked for while nobody is signed in", async () => {
    getUserBadges.mockResolvedValue({ badges: [] });
    renderPage();
    await shown("Project Hopper", "Bronze");
    await act(async () => {});
    expect(getPublicVisibility).not.toHaveBeenCalled();
    expect(screen.queryByText("achievements.profile.hint")).toBeNull();
  });
});

// This fork: a badge the instance withholds while its board is too small for it.
describe("a badge the instance withholds (this fork)", () => {
  // The account signed in, its badges brought, and the switch answering as the official cloud's does.
  const signedIn = (withheld) => {
    auth.user = { id: "user-1" };
    getUserBadges.mockResolvedValue({ badges: CLOUD, badges_include_unearned: true, withheld });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    getPublicVisibility.mockResolvedValue({ enabled: true, anonymous: false, share_token: null, updated_at: null, display_name: "Dana", github_url: null, show_github_url: false });
  };

  it("is marked on the wall, and its detail says what the board has to hold instead of the way to a tier", async () => {
    signedIn([{ id: "podium", minimum_users: 100 }]);
    renderPage();
    await shown("Token Titan", "Silver");
    const mark = document.querySelector("[data-badge-withheld]");
    expect(mark).not.toBeNull();
    expect(mark.getAttribute("aria-label")).toBe("achievements.withheld.mark:" + JSON.stringify({ count: 100 }));
    expect(mark.closest("button").getAttribute("aria-label")).toContain("achievements.badge.podium.name");
    expect(document.querySelectorAll("[data-badge-withheld]")).toHaveLength(1);
    fireEvent.click(atOnce("achievements.badge.podium.name", "Locked"));
    expect(await screen.findByText("achievements.withheld.sentence:" + JSON.stringify({ count: 100 }))).toBeInTheDocument();
    expect(screen.queryByText(/achievements\.modal\.progress_to_next/)).toBeNull();
  });

  it("is not spoken of where the instance says nothing, as the official cloud's does not", async () => {
    signedIn(undefined);
    renderPage();
    await shown("Token Titan", "Silver");
    await act(async () => {});
    expect(document.querySelector("[data-badge-withheld]")).toBeNull();
  });
});

describe("the share image (this fork)", () => {
  // The account signed in and named, its badges brought.
  const signedIn = () => {
    auth.user = { id: "user-1" };
    auth.displayName = "Dana";
    getUserBadges.mockResolvedValue({ badges: CLOUD });
    getAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    pushAccountDeviceBadges.mockResolvedValue({ achievements: HELD });
    getPublicVisibility.mockResolvedValue({ enabled: true, anonymous: false, share_token: null, updated_at: null, display_name: "Dana", github_url: null, show_github_url: false });
  };
  const button = () => document.querySelector("[data-achievements-share]");

  beforeEach(() => {
    auth.displayName = "";
  });

  it("is offered once a badge is held, and opens on the badges held under the account's name", async () => {
    signedIn();
    renderPage();
    await shown("Token Titan", "Silver");
    await act(async () => {});
    expect(button().disabled).toBe(false);
    expect(button().textContent).toBe("Make a share image");
    fireEvent.click(button());
    // the cloud's badge, and three of the account's
    expect((await screen.findByTestId("share-dialog")).textContent).toBe("Dana|site|4");
  });

  it("is not offered while nothing is held, and says why", async () => {
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN.map((entry) => ({ ...entry, tier: 0 })) });
    renderPage();
    await screen.findByText(LOCAL_NOTE);
    await act(async () => {});
    expect(button().disabled).toBe(true);
    expect(button().title).toBe("Earn a badge first");
    fireEvent.click(button());
    await act(async () => {});
    expect(screen.queryByTestId("share-dialog")).toBeNull();
  });

  it("is made for nobody's wall when nobody is signed in, whatever badges this device holds", async () => {
    renderPage();
    await shown("Project Hopper", "Bronze");
    fireEvent.click(button());
    // In the app with no account on any instance there is no site to name: the
    // server would name the original project's, which holds nothing of this user's.
    expect((await screen.findByTestId("share-dialog")).textContent).toBe("|nosite|1");
  });
});

// The annual badges (upstream v1.5.60): one a year, from the year in review,
// shown over the wall. This device's own where a local server answers; the
// account's on the site and wherever the account is in use.
describe("the annual badges", () => {
  const DESIGNS = [
    { id: "device", title_en: "Device badge", emblem: { path: "device" } },
    { id: "night", title_en: "Night badge", emblem: { path: "night" } },
    { id: "flow", title_en: "Flow badge", emblem: { path: "flow" } },
  ];
  const section = () => document.querySelector("[data-testid='annual']");

  it("are this device's own, from the same answer as the wall, where a local server answers", async () => {
    const awards = [{ year: 2025, persona: { id: "device" } }, { year: 2024, persona: { id: "night" } }];
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN, annual_awards: awards, annual_catalog: DESIGNS });
    renderPage();
    await shown("Project Hopper", "Bronze");
    await act(async () => {});
    expect(section().textContent).toBe("local|2025,2024|3");
  });

  // On the site and wherever the account is in use, the page looks to the
  // account for them — and not to what this device computed, even where it
  // computed some: the badges of one account are the same on all its devices.
  it("are the account's wherever the account is in use, and not this device's own", async () => {
    annual.scope = "account";
    annual.status = "ready";
    annual.awards = [{ year: 2025, persona: { id: "flow" } }];
    annual.catalog = DESIGNS;
    const own = [{ year: 2025, persona: { id: "device" } }, { year: 2024, persona: { id: "night" } }];
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN, annual_awards: own, annual_catalog: DESIGNS });
    renderPage();
    await shown("Project Hopper", "Bronze");
    await act(async () => {});
    expect(section().textContent).toBe("account|2025|3");
  });

  it("are not spoken of where none was earned, and the wall is shown all the same", async () => {
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN, annual_awards: [], annual_catalog: DESIGNS });
    renderPage();
    await shown("Project Hopper", "Bronze");
    await act(async () => {});
    expect(section()).toBeNull();
    expect(screen.queryByText("Your annual badges could not be read.")).toBeNull();
  });

  it("when the account's cannot be read, say so with the way to the recap; this device's own are not put in their place, and the wall is shown all the same", async () => {
    annual.scope = "account";
    annual.status = "error";
    getLocalAchievements.mockResolvedValue({ generated_at: "2026-12-01T00:00:00Z", achievements: OWN, annual_awards: [{ year: 2025, persona: { id: "device" } }], annual_catalog: DESIGNS });
    renderPage();
    await shown("Project Hopper", "Bronze");
    await act(async () => {});
    expect(section()).toBeNull();
    expect(screen.getByText("Your annual badges could not be read.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Year in review" })).toHaveAttribute("href", "/wrapped?from=achievements");
  });
});
