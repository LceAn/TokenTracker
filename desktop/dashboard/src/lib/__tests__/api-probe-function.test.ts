import { beforeEach, describe, expect, it, vi } from "vitest";

const { getInsforgeAnonKeyMock, getInsforgeRemoteUrlMock } = vi.hoisted(() => ({
  getInsforgeAnonKeyMock: vi.fn(() => "anon-key"),
  getInsforgeRemoteUrlMock: vi.fn(() => "https://example.insforge.app"),
}));

vi.mock("../insforge-config", () => ({
  getInsforgeAnonKey: getInsforgeAnonKeyMock,
  getInsforgeRemoteUrl: getInsforgeRemoteUrlMock,
}));

import { probeInstanceFunction } from "../api";

const answer = (status: number, body: unknown) => async () => ({
  ok: status < 400,
  status,
  json: async () => body,
});

describe("whether an instance has a function", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    getInsforgeRemoteUrlMock.mockReset();
    getInsforgeRemoteUrlMock.mockReturnValue("https://example.insforge.app");
  });

  it("is false only on the gateway's own word that there is no such function", async () => {
    const fetchMock = vi.fn(answer(404, { error: "Function not found or not active" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(probeInstanceFunction("tokentracker-embed-svg", { user_id: "u1" })).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.insforge.app/functions/tokentracker-embed-svg?user_id=u1",
      expect.objectContaining({ method: "GET", cache: "no-store" }),
    );
  });

  it("is true when the function answers", async () => {
    vi.stubGlobal("fetch", vi.fn(answer(200, { count: 3, liked: false })));
    await expect(probeInstanceFunction("tokentracker-profile-likes")).resolves.toBe(true);
  });

  it("is not known when the function fails on its own account, or when it answers something that is not read", async () => {
    // A 404 of the function's own is not the gateway's.
    vi.stubGlobal("fetch", vi.fn(answer(404, { error: "Not found" })));
    await expect(probeInstanceFunction("a")).resolves.toBeNull();
    // An image is an answer, and not JSON.
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token <"); } })));
    await expect(probeInstanceFunction("b")).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(probeInstanceFunction("d")).resolves.toBeNull();
  });

  it("asks once per remote for an answer that is kept, and again for one that is not known", async () => {
    const fetchMock = vi.fn(answer(404, { error: "Function not found or not active" }));
    vi.stubGlobal("fetch", fetchMock);
    const [first, second] = await Promise.all([probeInstanceFunction("a"), probeInstanceFunction("a")]);
    expect([first, second]).toEqual([false, false]);
    await expect(probeInstanceFunction("a")).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Another remote is another question.
    getInsforgeRemoteUrlMock.mockReturnValue("https://other.insforge.app");
    await expect(probeInstanceFunction("a")).resolves.toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith("https://other.insforge.app/functions/a", expect.anything());
  });

  it("asks again next time when nothing could be known", async () => {
    const failing = vi.fn(async () => { throw new TypeError("offline"); });
    vi.stubGlobal("fetch", failing);
    // A name no earlier question has answered.
    await expect(probeInstanceFunction("e")).resolves.toBeNull();
    await expect(probeInstanceFunction("e")).resolves.toBeNull();
    expect(failing).toHaveBeenCalledTimes(2);
  });
});
