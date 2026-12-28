import { beforeEach, describe, expect, it, vi } from "vitest";

const { getInsforgeAnonKeyMock, getInsforgeRemoteUrlMock } = vi.hoisted(() => ({
  getInsforgeAnonKeyMock: vi.fn(() => "anon-key"),
  getInsforgeRemoteUrlMock: vi.fn(() => "https://example.insforge.app"),
}));

vi.mock("../insforge-config", () => ({
  getInsforgeAnonKey: getInsforgeAnonKeyMock,
  getInsforgeRemoteUrl: getInsforgeRemoteUrlMock,
}));

import { getLeaderboard, getLeaderboardProfile } from "../api";
import { isFunctionMissingError } from "../function-errors";

// What a server answers a failed call with: a status and, unless `json` is
// false, a JSON body.
function answer(status: number, body: unknown, json = true) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => text,
    json: async () => {
      if (!json) throw new SyntaxError("Unexpected token < in JSON");
      return JSON.parse(text);
    },
  })));
}

const failure = (promise: Promise<unknown>) => promise.catch((error) => error);

describe("what the server said when a call failed", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    getInsforgeAnonKeyMock.mockClear();
    getInsforgeRemoteUrlMock.mockReset();
    getInsforgeRemoteUrlMock.mockReturnValue("https://example.insforge.app");
  });

  it("keeps the server's words, so that a server without the function is told from a profile that is not public", async () => {
    answer(404, { error: "Function not found or not active" });
    const missing = await failure(getLeaderboardProfile({ userId: "user-1" }));
    expect(missing).toBeInstanceOf(Error);
    expect(missing.message).toBe("Request failed with HTTP 404");
    expect(missing).toMatchObject({ status: 404, reason: "Function not found or not active" });
    expect(isFunctionMissingError(missing)).toBe(true);

    // The function's own 404: the account is not on the board, or is unknown.
    answer(404, { error: "Not found" });
    const closed = await failure(getLeaderboardProfile({ userId: "user-1" }));
    expect(closed).toMatchObject({ status: 404, reason: "Not found" });
    expect(isFunctionMissingError(closed)).toBe(false);

    // The board's function is asked the same way.
    answer(404, { error: "Function not found or not active" });
    const board = await failure(getLeaderboard({ period: "week", limit: 20, offset: 0 }));
    expect(isFunctionMissingError(board)).toBe(true);
  });

  it("reads the words from message as well, and keeps nothing when the answer is not JSON or says nothing", async () => {
    answer(429, { message: "Too many requests" });
    expect(await failure(getLeaderboard({ period: "week" }))).toMatchObject({ status: 429, reason: "Too many requests" });

    answer(502, "<html>Bad gateway</html>", false);
    expect(await failure(getLeaderboard({ period: "week" }))).toMatchObject({ status: 502, reason: null });

    answer(500, { error: { code: "internal" } });
    expect(await failure(getLeaderboard({ period: "week" }))).toMatchObject({ status: 500, reason: null });
  });

  it("keeps the first words of a long answer and does not fail a call for them", async () => {
    answer(500, { error: "x".repeat(5000) });
    const failed = await failure(getLeaderboard({ period: "week" }));
    expect(failed.reason).toHaveLength(200);
  });
});

describe("isFunctionMissingError", () => {
  it("is not fooled by the status alone", () => {
    expect(isFunctionMissingError({ status: 404 })).toBe(false);
    expect(isFunctionMissingError({ status: 404, reason: "Not found" })).toBe(false);
    expect(isFunctionMissingError({ status: 404, reason: { error: "Function not found or not active" } })).toBe(false);
    expect(isFunctionMissingError({ status: 500, reason: "Function not found or not active" })).toBe(false);
    expect(isFunctionMissingError(null)).toBe(false);
    expect(isFunctionMissingError("Request failed with HTTP 404")).toBe(false);
    expect(isFunctionMissingError(new Error("Request failed with HTTP 404"))).toBe(false);
  });

  it("reads the gateway's words whatever their case", () => {
    expect(isFunctionMissingError({ status: 404, reason: "function not found or not active" })).toBe(true);
  });
});
