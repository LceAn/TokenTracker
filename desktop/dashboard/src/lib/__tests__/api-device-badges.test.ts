import { beforeEach, describe, expect, it, vi } from "vitest";

const { getInsforgeAnonKeyMock, getInsforgeRemoteUrlMock } = vi.hoisted(() => ({
  getInsforgeAnonKeyMock: vi.fn(() => "anon-key"),
  getInsforgeRemoteUrlMock: vi.fn(() => "https://example.insforge.app"),
}));

vi.mock("../insforge-config", () => ({
  getInsforgeAnonKey: getInsforgeAnonKeyMock,
  getInsforgeRemoteUrl: getInsforgeRemoteUrlMock,
}));

import { getAccountDeviceBadges, pushAccountDeviceBadges } from "../api";
import { isFunctionMissingError } from "../function-errors";

function makeJwt(payload: Record<string, unknown>) {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url").replace(/=/g, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

// What a server answers with: a status and a JSON body.
function answer(status: number, body: unknown) {
  const text = JSON.stringify(body);
  const fetchMock = vi.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => text,
    json: async () => JSON.parse(text),
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const failure = (promise: Promise<unknown>) => promise.catch((error) => error);

const REPORT = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { bronze: "2026-11-01T10:00:00Z", silver: null, gold: null, diamond: null } },
];
const ROWS = [
  { id: "project_hopper", tier: 1, metric_value: 4, achieved: { bronze: "2026-11-01T10:00:00.000Z", silver: null, gold: null, diamond: null }, updated_at: "2026-12-01T00:00:00.000Z" },
];

describe("device badges API", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    getInsforgeAnonKeyMock.mockClear();
    getInsforgeRemoteUrlMock.mockReset();
    getInsforgeRemoteUrlMock.mockReturnValue("https://example.insforge.app");
  });

  it("reads the account's badges through the device badges function, with the caller's token", async () => {
    const fetchMock = answer(200, { achievements: ROWS });
    const accessToken = makeJwt({ sub: "user-123" });

    await expect(getAccountDeviceBadges({ accessToken })).resolves.toEqual({ achievements: ROWS });

    const [requestUrl, requestInit] = fetchMock.mock.calls[0];
    expect(String(requestUrl)).toBe("https://example.insforge.app/functions/tokentracker-device-badges");
    expect(requestInit).toEqual(expect.objectContaining({
      method: "GET",
      // Another device's report may have arrived since the last visit: never an answer the browser kept.
      cache: "no-store",
      headers: expect.objectContaining({
        Accept: "application/json",
        apikey: "anon-key",
        Authorization: `Bearer ${accessToken}`,
      }),
    }));
    expect(requestInit.body).toBeUndefined();
  });

  it("reports the device's badges as they are, and nothing else", async () => {
    const fetchMock = answer(200, { achievements: ROWS });
    const accessToken = makeJwt({ sub: "writer-1" });

    await expect(pushAccountDeviceBadges({ accessToken, achievements: REPORT })).resolves.toEqual({ achievements: ROWS });

    const [requestUrl, requestInit] = fetchMock.mock.calls[0];
    expect(String(requestUrl)).toBe("https://example.insforge.app/functions/tokentracker-device-badges");
    expect(JSON.parse(requestInit.body)).toEqual({ achievements: REPORT });
    expect(requestInit).toEqual(expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        "Content-Type": "application/json",
        apikey: "anon-key",
        Authorization: `Bearer ${accessToken}`,
      }),
    }));
  });

  it("sends an empty report rather than one it cannot read", async () => {
    const fetchMock = answer(200, { achievements: [] });
    await pushAccountDeviceBadges({ accessToken: makeJwt({ sub: "user-123" }), achievements: "project_hopper" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ achievements: [] });
  });

  it("keeps the server's words, so an instance without the function can be told from one that failed", async () => {
    const accessToken = makeJwt({ sub: "user-123" });
    // An instance deployed from a bundle that did not carry the function yet.
    answer(404, { error: "Function not found or not active" });
    const missing = await failure(getAccountDeviceBadges({ accessToken }));
    expect(missing).toMatchObject({ status: 404, reason: "Function not found or not active" });
    expect(isFunctionMissingError(missing)).toBe(true);

    // The function's own failure: it is there, and could not answer.
    answer(500, { error: "Failed to save achievements" });
    const failed = await failure(pushAccountDeviceBadges({ accessToken, achievements: REPORT }));
    expect(failed).toMatchObject({ status: 500, reason: "Failed to save achievements" });
    expect(isFunctionMissingError(failed)).toBe(false);

    // Down altogether.
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(pushAccountDeviceBadges({ accessToken, achievements: REPORT })).rejects.toThrow("Failed to fetch");
  });

  it("does not send a malformed token to the InsForge gateway", async () => {
    const fetchMock = answer(401, { error: "Unauthorized" });
    // Without a token the function refuses, which is the error the caller sees.
    expect(await failure(getAccountDeviceBadges({ accessToken: "opaque-token" }))).toMatchObject({ status: 401, reason: "Unauthorized" });
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(headers.apikey).toBe("anon-key");
  });

  it("throws clearly when the InsForge backend URL is not configured", async () => {
    getInsforgeRemoteUrlMock.mockReturnValue("");
    await expect(getAccountDeviceBadges({ accessToken: makeJwt({ sub: "user-123" }) })).rejects.toThrow("InsForge base URL not configured");
    await expect(pushAccountDeviceBadges({ accessToken: makeJwt({ sub: "user-123" }), achievements: REPORT })).rejects.toThrow("InsForge base URL not configured");
  });
});
