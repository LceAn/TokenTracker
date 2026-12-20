import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The switch is stood in for: what the hook does is read off what it asked and what it was told.
const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), mock: false }));
vi.mock("../lib/api", () => ({
  getPublicVisibility: (...args) => api.read(...args),
  setPublicVisibility: (...args) => api.save(...args),
}));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => api.mock }));

import { useBadgeProfile } from "./use-badge-profile.js";

// What an instance that keeps titles answers with, around what the switch always said.
const WORN = (titleId = null, showcase = []) => ({
  enabled: true, anonymous: false, share_token: null, updated_at: "2026-12-19T00:00:00.000Z",
  display_name: "Dana", github_url: null, show_github_url: false,
  badge_title: titleId ? { id: titleId, tier: 2 } : null,
  showcase: showcase.map((id) => ({ id, tier: 1 })),
});
// What the official cloud answers: the same, without the two.
const CLOUD = { enabled: true, anonymous: false, share_token: null, updated_at: null, display_name: "Dana", github_url: null, show_github_url: false };

const OPTIONS = { signedIn: true, userId: "user-1", getAccessToken: async () => "token-1" };

describe("what the account wears of its badges", () => {
  beforeEach(() => {
    api.read.mockReset();
    api.save.mockReset();
    api.mock = false;
    api.read.mockResolvedValue(WORN());
    api.save.mockImplementation(async ({ badge_title, showcase }) => WORN(badge_title, showcase));
  });

  it("asks the switch for it, with the account's token", async () => {
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(api.read).toHaveBeenCalledWith({ accessToken: "token-1" });
    expect(result.current).toMatchObject({ supported: true, titleId: null, showcase: [], saving: false });
  });

  it("asks nothing while it is not enabled, nobody is signed in, or the page is a mock's", () => {
    renderHook(() => useBadgeProfile({ ...OPTIONS, enabled: false }));
    renderHook(() => useBadgeProfile({ ...OPTIONS, signedIn: false }));
    renderHook(() => useBadgeProfile({ ...OPTIONS, userId: null }));
    api.mock = true;
    renderHook(() => useBadgeProfile(OPTIONS));
    expect(api.read).not.toHaveBeenCalled();
  });

  it("asks once enabled, and again for another account", async () => {
    const { rerender } = renderHook(({ enabled, userId }) => useBadgeProfile({ ...OPTIONS, enabled, userId }), {
      initialProps: { enabled: false, userId: "user-1" },
    });
    expect(api.read).not.toHaveBeenCalled();
    rerender({ enabled: true, userId: "user-1" });
    await waitFor(() => expect(api.read).toHaveBeenCalledTimes(1));
    rerender({ enabled: true, userId: "user-2" });
    await waitFor(() => expect(api.read).toHaveBeenCalledTimes(2));
  });

  it("says an instance keeps none where the answer does not: the official cloud's, a failed ask, or a mock's answer", async () => {
    api.read.mockResolvedValue(CLOUD);
    const cloud = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(cloud.result.current.status).toBe("unsupported"));
    expect(cloud.result.current.supported).toBe(false);

    api.read.mockRejectedValue(Object.assign(new Error("Request failed with HTTP 500"), { status: 500 }));
    const failed = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(failed.result.current.status).toBe("error"));
    expect(failed.result.current.supported).toBe(false);
  });

  it("shows what the answer says is worn", async () => {
    api.read.mockResolvedValue(WORN("streak", ["multitool", "streak", "multitool"]));
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.titleId).toBe("streak");
    // Each once, in the order chosen; one that is not held is not there.
    expect(result.current.showcase).toEqual(["multitool", "streak"]);
  });

  it("wears a title at once, and saves it with the showcase as it is", async () => {
    api.read.mockResolvedValue(WORN(null, ["multitool"]));
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    let saved;
    await act(async () => { saved = await result.current.wearTitle("streak"); });
    expect(saved).toEqual({ ok: true });
    expect(api.save).toHaveBeenCalledWith({ accessToken: "token-1", badge_title: "streak", showcase: ["multitool"] });
    expect(result.current).toMatchObject({ titleId: "streak", showcase: ["multitool"], saving: false });
    // Taken off again: null is sent, and nothing is left on.
    await act(async () => { await result.current.wearTitle(null); });
    expect(api.save).toHaveBeenLastCalledWith({ accessToken: "token-1", badge_title: null, showcase: ["multitool"] });
    expect(result.current.titleId).toBeNull();
  });

  it("puts a badge in the showcase and takes it out, with the title as it is", async () => {
    api.read.mockResolvedValue(WORN("streak", ["multitool"]));
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => { await result.current.showFirst("big_day", true); });
    expect(api.save).toHaveBeenLastCalledWith({ accessToken: "token-1", badge_title: "streak", showcase: ["multitool", "big_day"] });
    expect(result.current.showcase).toEqual(["multitool", "big_day"]);
    await act(async () => { await result.current.showFirst("multitool", false); });
    expect(api.save).toHaveBeenLastCalledWith({ accessToken: "token-1", badge_title: "streak", showcase: ["big_day"] });
    expect(result.current).toMatchObject({ titleId: "streak", showcase: ["big_day"] });
  });

  it("keeps what the instance kept, over what was asked for", async () => {
    // The instance leaves out a badge that is not held, whatever was asked.
    api.save.mockResolvedValue(WORN("streak", ["multitool"]));
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => { await result.current.wearTitle("streak"); });
    expect(result.current.showcase).toEqual(["multitool"]);
  });

  it("puts back what was worn when the save is refused, and says it with the status", async () => {
    api.read.mockResolvedValue(WORN("streak", ["multitool"]));
    api.save.mockRejectedValue(Object.assign(new Error("Request failed with HTTP 400"), { status: 400 }));
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    let saved;
    await act(async () => { saved = await result.current.showFirst("big_day", true); });
    expect(saved).toEqual({ ok: false, status: 400 });
    expect(result.current).toMatchObject({ status: "ready", supported: true, titleId: "streak", showcase: ["multitool"], saving: false });
  });

  it("offers nothing to change while it is unsupported", async () => {
    api.read.mockResolvedValue(CLOUD);
    const { result } = renderHook(() => useBadgeProfile(OPTIONS));
    await waitFor(() => expect(result.current.status).toBe("unsupported"));
    expect(result.current.supported).toBe(false);
    expect(api.save).not.toHaveBeenCalled();
  });
});
