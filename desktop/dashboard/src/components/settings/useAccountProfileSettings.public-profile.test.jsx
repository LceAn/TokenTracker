import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { publishCloudPromptBilling } from "../../lib/cloud-prompt-policy.js";
import { probePublicProfileSupport, useAccountProfileSettings } from "./useAccountProfileSettings.js";

const profile = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
const server = vi.hoisted(() => ({ url: "" }));
// The context keeps one such function from one render to the next, as the
// real one does: the profile is read again whenever it changes.
const auth = vi.hoisted(() => ({ getAccessToken: async () => "session-token" }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => ({
  enabled: true, signedIn: true, user: { id: "private-user", email: "" }, getAccessToken: auth.getAccessToken,
}) }));
vi.mock("../../lib/insforge-config", () => ({ getInsforgeRemoteUrl: () => server.url }));
vi.mock("../../lib/api", () => ({ getPublicVisibility: profile.get, setPublicVisibility: profile.set }));
vi.mock("../../lib/cloud-sync", () => ({ runCloudUsageSyncNow: vi.fn() }));

// What a server answers to a guest asking whether it keeps public profiles.
const hasNone = () => Object.assign(new Error("Request failed with HTTP 404"), { status: 404 });
const wantsSignIn = () => Object.assign(new Error("Request failed with HTTP 401"), { status: 401 });
const unreachable = () => new TypeError("Failed to fetch");

beforeEach(() => {
  profile.get.mockReset();
  profile.set.mockReset().mockResolvedValue({});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("asks the server itself, once per server, and leaves a server that could not be asked open", async () => {
  server.url = "https://probe.example";
  profile.get.mockRejectedValue(wantsSignIn());
  await expect(probePublicProfileSupport(server.url)).resolves.toBe(true);
  await expect(probePublicProfileSupport(server.url)).resolves.toBe(true);
  expect(profile.get.mock.calls).toEqual([[]]);

  // Each answer is kept by the server it came from.
  server.url = "https://probe-none.example";
  profile.get.mockRejectedValue(hasNone());
  await expect(probePublicProfileSupport(server.url)).resolves.toBe(false);
  await expect(probePublicProfileSupport(server.url)).resolves.toBe(false);
  expect(profile.get).toHaveBeenCalledTimes(2);

  server.url = "https://probe-down.example";
  profile.get.mockRejectedValue(unreachable());
  await expect(probePublicProfileSupport(server.url)).resolves.toBeNull();
  await expect(probePublicProfileSupport(server.url)).resolves.toBeNull();
  expect(profile.get).toHaveBeenCalledTimes(4);
});

it("takes a server that has no public profiles from its answer, and keeps the profile unasked", async () => {
  server.url = "https://without.example";
  profile.get.mockRejectedValue(hasNone());
  const { result } = renderHook(useAccountProfileSettings);
  // Asked first, before anything is shown as on or off.
  expect(result.current.publicProfileAvailable).toBeUndefined();
  expect(result.current.profileLoading).toBe(true);
  expect(result.current.publicProfileOn).toBe(false);
  await waitFor(() => expect(result.current.publicProfileAvailable).toBe(false));
  // Only the question was put to the server, and it was put without signing in.
  expect(profile.get.mock.calls).toEqual([[]]);
  expect(result.current.profileLoading).toBe(false);
  await act(async () => { await result.current.handlePublicProfileToggle(); });
  expect(profile.set).not.toHaveBeenCalled();
  expect(result.current.publicProfileOn).toBe(false);
});

it("keeps public profiles wherever the server has them, a free self-hosted instance included", async () => {
  // Before, the kind of instance decided: a free self-hosted one had none,
  // and so was taken the instance this fork runs, which has a leaderboard.
  publishCloudPromptBilling("account", { membership: { status: "self_hosted", hosting_mode: "self_hosted", can_read_cloud: true, can_upload_cloud: true } }, "private-user");
  server.url = "https://with.example";
  profile.get
    .mockRejectedValueOnce(wantsSignIn())
    .mockResolvedValueOnce({ enabled: true, anonymous: false, display_name: "Ada", show_github_url: false, github_url: "" });
  const { result } = renderHook(useAccountProfileSettings);
  await waitFor(() => expect(result.current.publicProfileOn).toBe(true));
  expect(profile.get.mock.calls).toEqual([[], [{ accessToken: "session-token" }]]);
  expect(result.current.publicProfileAvailable).toBe(true);
  expect(result.current.profileLoading).toBe(false);
  expect(result.current.name.customDisplayName).toBe("Ada");

  await act(async () => { await result.current.handlePublicProfileToggle(); });
  expect(profile.set).toHaveBeenCalledWith({ accessToken: "session-token", enabled: false });
  expect(result.current.publicProfileOn).toBe(false);
});

it("counts a server that could not be asked as having public profiles, as every server once did", async () => {
  server.url = "https://offline.example";
  profile.get.mockRejectedValue(unreachable());
  const { result } = renderHook(useAccountProfileSettings);
  await waitFor(() => expect(result.current.publicProfileAvailable).toBe(true));
  // The profile is then read as before, and its failure is a warning, not a verdict.
  await waitFor(() => expect(profile.get).toHaveBeenCalledTimes(2));
  expect(profile.get.mock.calls[1]).toEqual([{ accessToken: "session-token" }]);
  await waitFor(() => expect(result.current.profileLoading).toBe(false));
  expect(result.current.publicProfileOn).toBe(false);
  expect(console.warn).toHaveBeenCalledWith("[tokentracker] settings load public profile:", expect.any(TypeError));
});

it("asks a server again in a later visit when it could not be asked, and not when it answered", async () => {
  server.url = "https://again.example";
  profile.get.mockRejectedValue(hasNone());
  const first = renderHook(useAccountProfileSettings);
  await waitFor(() => expect(first.result.current.publicProfileAvailable).toBe(false));
  first.unmount();
  renderHook(useAccountProfileSettings);
  await act(async () => {});
  expect(profile.get).toHaveBeenCalledTimes(1);

  server.url = "https://again-down.example";
  profile.get.mockRejectedValue(unreachable());
  const second = renderHook(useAccountProfileSettings);
  await waitFor(() => expect(second.result.current.publicProfileAvailable).toBe(true));
  await waitFor(() => expect(profile.get).toHaveBeenCalledTimes(3));
  second.unmount();
  const asked = profile.get.mock.calls.length;
  const third = renderHook(useAccountProfileSettings);
  await waitFor(() => expect(profile.get.mock.calls.length).toBe(asked + 2));
  expect(third.result.current.publicProfileAvailable).toBe(true);
});
