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
  text: async () => JSON.stringify(body),
  json: async () => body,
});
// What the two badge functions answer: an SVG and nothing else.
const image = (status: number) => async () => ({
  ok: status < 400,
  status,
  headers: { get: () => "image/svg+xml; charset=utf-8" },
  text: async () => { throw new SyntaxError("Unexpected token <"); },
  json: async () => { throw new SyntaxError("Unexpected token <"); },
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

  it("is true when the function answers an image, which read as JSON fails: the badge is the function's own word", async () => {
    const fetchMock = vi.fn(image(200));
    vi.stubGlobal("fetch", fetchMock);
    await expect(probeInstanceFunction("tokentracker-badge-svg", { user_id: "u1" })).resolves.toBe(true);
    // And it is kept, as an answer in JSON would be.
    await expect(probeInstanceFunction("tokentracker-badge-svg", { user_id: "u1" })).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is not known when the function fails on its own account, or when it answers something that is neither read nor an image", async () => {
    // A 404 of the function's own is not the gateway's.
    vi.stubGlobal("fetch", vi.fn(answer(404, { error: "Not found" })));
    await expect(probeInstanceFunction("a")).resolves.toBeNull();
    // A page served for a path nothing answers is not a function's word, though it came back well.
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true, status: 200, headers: { get: () => "text/html; charset=utf-8" }, json: async () => { throw new SyntaxError("Unexpected token <"); },
    })));
    await expect(probeInstanceFunction("b")).resolves.toBeNull();
    // An answer with nothing said of what it is.
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected end of JSON input"); } })));
    await expect(probeInstanceFunction("c")).resolves.toBeNull();
    // The badge's own refusal — a profile that is off the board has no image to put in a README.
    vi.stubGlobal("fetch", vi.fn(image(403)));
    await expect(probeInstanceFunction("d")).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(probeInstanceFunction("e")).resolves.toBeNull();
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
