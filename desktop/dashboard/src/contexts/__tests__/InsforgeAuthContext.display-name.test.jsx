import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// What the account is called at the bottom of the sidebar. Upstream asks the
// official cloud alone, since it is the only server upstream has; an instance
// of this fork keeps a public name too, in the page of settings its
// leaderboard reads, and the account is named there all the same.
const state = vi.hoisted(() => ({ user: { id: "fixture-user", user_metadata: { full_name: "Ada Lovelace" } }, official: false, visibility: async () => ({}) }));
const client = vi.hoisted(() => ({ tokenManager: { getAccessToken: () => "fixture-access-token" }, auth: {
  signOut: vi.fn(async () => {}),
  refreshSession: vi.fn(async () => ({ data: {} })),
  getCurrentUser: vi.fn(async () => ({ data: { user: state.user } })),
} }));
vi.mock("../../lib/insforge-config", () => ({
  getOrCreateInsforgeClient: () => client,
  isCloudInsforgeConfigured: () => true,
  getInsforgeConfigurationError: () => null,
  getInsforgeConnectionHost: () => null,
  getInsforgeRemoteUrl: () => "https://cloud.example",
  isOfficialInsforgeInstance: () => state.official,
  isCurrentInsforgeClient: (value) => value === client,
  shouldRestoreInsforgeSession: () => true,
  allowInsforgeSessionRestore: vi.fn(),
  INSFORGE_INSTANCE_CHANGED_EVENT: "tt.insforgeInstanceChanged",
}));
vi.mock("../../lib/insforge-session-recovery.mjs", () => ({
  restoreInsforgeUser: () => client.auth.getCurrentUser(),
}));
vi.mock("../../lib/api", () => ({
  invalidateAccountResponseCache: vi.fn(),
  getPublicVisibility: () => state.visibility(),
}));
vi.mock("../../lib/local-api-auth", () => ({
  clearLocalApiAuthToken: vi.fn(),
  getLocalApiAuthHeaders: async () => ({}),
}));

import { InsforgeAuthProvider, useInsforgeAuth } from "../InsforgeAuthContext.jsx";

function mount() {
  const wrapper = ({ children }) => <InsforgeAuthProvider>{children}</InsforgeAuthProvider>;
  return renderHook(() => useInsforgeAuth(), { wrapper });
}

describe("the account's name", () => {
  beforeEach(() => {
    localStorage.clear();
    state.official = false;
    state.visibility = async () => ({});
    vi.clearAllMocks();
  });

  it("is the one the account made public, on an instance of this fork", async () => {
    state.visibility = async () => ({ display_name: "LceAn" });
    const { result } = mount();

    await waitFor(() => expect(result.current.signedIn).toBe(true));
    await waitFor(() => expect(result.current.displayName).toBe("LceAn"));
  });

  it("is the account's own name where the instance keeps no public one, and where it has no page of public settings at all", async () => {
    const blank = mount();
    await waitFor(() => expect(blank.result.current.displayName).toBe("Ada Lovelace"));
    blank.unmount();

    state.visibility = async () => { throw new Error("Function not found"); };
    const missing = mount();
    await waitFor(() => expect(missing.result.current.displayName).toBe("Ada Lovelace"));
  });

  it("is not shown before the server has answered, so that one name is not flashed for another", async () => {
    let answer;
    state.visibility = () => new Promise((resolve) => { answer = resolve; });
    const { result } = mount();

    await waitFor(() => expect(result.current.signedIn).toBe(true));
    expect(result.current.displayName).toBe("");

    await act(async () => { answer({ display_name: "LceAn" }); });
    expect(result.current.displayName).toBe("LceAn");
  });

  it("follows the name the account chooses afterwards", async () => {
    state.visibility = async () => ({ display_name: "Before" });
    const { result } = mount();
    await waitFor(() => expect(result.current.displayName).toBe("Before"));

    state.visibility = async () => ({ display_name: "After" });
    await act(async () => { await result.current.refreshDisplayName(); });
    expect(result.current.displayName).toBe("After");
  });
});
