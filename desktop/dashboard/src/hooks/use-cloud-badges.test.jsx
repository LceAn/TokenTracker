import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ enabled: true, loading: false, user: { id: "user-1" }, getAccessToken: vi.fn(async () => "a.token.sig") }));
const asks = vi.hoisted(() => ({ calls: [], answer: null }));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => auth }));
vi.mock("../lib/api", () => ({
  getUserBadges: (...args) => {
    asks.calls.push(args);
    return asks.answer(...args);
  },
}));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));

import { cloudBadgesSettled, useCloudBadges } from "./use-cloud-badges.js";

const badgesOf = (...ids) => ({ badges: ids.map((id) => ({ id, tier: 1 })) });

describe("the badges an instance works out for the account", () => {
  beforeEach(() => {
    asks.calls = [];
    asks.answer = async () => badgesOf("streak");
    auth.enabled = true;
    auth.loading = false;
    auth.user = { id: "user-1" };
  });

  it("are asked for once the account is known, with its token and its id", async () => {
    const { result } = renderHook(() => useCloudBadges());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.achievements).toEqual(badgesOf("streak").badges);
    expect(result.current.userId).toBe("user-1");
    expect(result.current.settled).toBe(true);
    expect(asks.calls).toHaveLength(1);
  });

  it("are asked for again when the event comes, with what was brought staying on show meanwhile", async () => {
    let finishAgain;
    asks.answer = async () => badgesOf("streak");
    const { result } = renderHook(() => useCloudBadges({ refreshOn: "tt.usageMoved" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    asks.answer = () => new Promise((resolve) => { finishAgain = resolve; });
    act(() => { window.dispatchEvent(new Event("tt.usageMoved")); });
    // The token is fetched before the question is put.
    await waitFor(() => expect(asks.calls).toHaveLength(2));
    expect(result.current.status).toBe("ready");
    expect(result.current.achievements).toEqual(badgesOf("streak").badges);
    await act(async () => { finishAgain(badgesOf("streak", "podium")); });
    expect(result.current.achievements.map((badge) => badge.id)).toEqual(["streak", "podium"]);
    expect(asks.calls).toHaveLength(2);
  });

  it("stay as they were when an asking again fails", async () => {
    const { result } = renderHook(() => useCloudBadges({ refreshOn: "tt.usageMoved" }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    asks.answer = async () => { throw new Error("offline"); };
    await act(async () => { window.dispatchEvent(new Event("tt.usageMoved")); });
    expect(result.current.status).toBe("ready");
    expect(result.current.achievements).toEqual(badgesOf("streak").badges);
  });

  it("are not asked for while not enabled, nor signed out, nor while the sign-in is still being restored", () => {
    const off = renderHook(() => useCloudBadges({ enabled: false }));
    expect(off.result.current).toMatchObject({ status: "disabled", achievements: [], settled: true });
    auth.user = null;
    const out = renderHook(() => useCloudBadges());
    expect(out.result.current).toMatchObject({ status: "signed-out", settled: true });
    auth.loading = true;
    const waiting = renderHook(() => useCloudBadges());
    expect(waiting.result.current.settled).toBe(false);
    expect(asks.calls).toEqual([]);
  });

  it("bring what the instance withholds while its board is too small for it, and nothing where it says nothing", async () => {
    asks.answer = async () => ({ badges: [{ id: "streak", tier: 1 }], withheld: [{ id: "podium", minimum_users: "100.0" }, { id: "no_such_badge" }] });
    const first = renderHook(() => useCloudBadges());
    await waitFor(() => expect(first.result.current.status).toBe("ready"));
    expect(first.result.current.withheld).toEqual([{ id: "podium", minimum_users: 100 }]);
    first.unmount();
    asks.answer = async () => badgesOf("streak");
    const second = renderHook(() => useCloudBadges());
    await waitFor(() => expect(second.result.current.status).toBe("ready"));
    expect(second.result.current.withheld).toEqual([]);
  });

  it("are said as failed when the asking fails the first time", async () => {
    asks.answer = async () => { throw new Error("offline"); };
    const { result } = renderHook(() => useCloudBadges());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.settled).toBe(true);
  });

  it("settle only for the account asked about", () => {
    const state = { status: "ready", userId: "user-1" };
    expect(cloudBadgesSettled({ authLoading: false, signedIn: true, userId: "user-1", state })).toBe(true);
    expect(cloudBadgesSettled({ authLoading: false, signedIn: true, userId: "user-2", state })).toBe(false);
    expect(cloudBadgesSettled({ authLoading: false, signedIn: true, userId: "user-1", state: { status: "loading" } })).toBe(false);
    expect(cloudBadgesSettled({ authLoading: true, signedIn: true, userId: "user-1", state })).toBe(false);
  });
});
