import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bindOfficialAccount, getOfficialLink, unbindOfficialAccount } from "./official-link";

// A private instance, as the runtime configuration names it after a server
// switch. Without it the client is on the official cloud.
const PRIVATE = { baseUrl: "https://token-api.example.com/", anonKey: `anon_${"a".repeat(40)}` };
const ENDPOINT = "https://token-api.example.com/functions/tokentracker-official-link";
const part = (value) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const SESSION = `${part({ alg: "HS256" })}.${part({ sub: "user-1" })}.session-signature`;

function stubFetch(status, body) {
  const fetchMock = vi.fn(async () => ({ ok: status < 400, status, json: async () => body }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => { window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE }; });
afterEach(() => {
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  vi.unstubAllGlobals();
});

it("reads the binding with the user's own session", async () => {
  const ada = { id: "official-ada", email: "ada@example.com", display_name: "Ada", linked_at: "2026-11-20T10:00:00.000Z" };
  const fetchMock = stubFetch(200, { linked: true, official: ada });
  expect(await getOfficialLink(SESSION)).toEqual({ linked: true, official: ada });

  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toBe(ENDPOINT);
  expect(init.method).toBe("GET");
  expect(init.headers).toEqual({
    Accept: "application/json", "Content-Type": "application/json",
    Authorization: `Bearer ${SESSION}`, apikey: PRIVATE.anonKey,
  });
  expect(init.cache).toBe("no-store");
  expect(init.body).toBeUndefined();
});

it("binds with the official cloud's token, and unbinds with the session alone", async () => {
  const fetchMock = stubFetch(200, { linked: true, official: { id: "official-ada" } });
  await bindOfficialAccount(SESSION, "official-access-token");
  expect(String(fetchMock.mock.calls[0][0])).toBe(ENDPOINT);
  expect(fetchMock.mock.calls[0][1].method).toBe("POST");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: "official-access-token" });

  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ linked: false, official: null }) });
  expect(await unbindOfficialAccount(SESSION)).toEqual({ linked: false, official: null });
  expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  expect(fetchMock.mock.calls[1][1].body).toBeUndefined();
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${SESSION}`);
});

it("carries the function's reason code on a refusal", async () => {
  for (const [status, error] of [
    [401, "official_token_rejected"], [409, "official_account_taken"], [429, "too_many_attempts"], [502, "official_unreachable"],
  ]) {
    stubFetch(status, { error });
    await expect(bindOfficialAccount(SESSION, "token")).rejects.toMatchObject({ message: error, status });
  }
});

it("falls back to the status when there is nothing to read in the answer", async () => {
  stubFetch(500, null);
  await expect(getOfficialLink(SESSION)).rejects.toMatchObject({ message: "HTTP 500", status: 500 });
});

it("will not ask without a session that is shaped like one", async () => {
  const fetchMock = stubFetch(200, {});
  await expect(getOfficialLink("not-a-jwt")).rejects.toMatchObject({ message: "sign_in_required", status: 401 });
  await expect(getOfficialLink("")).rejects.toMatchObject({ message: "sign_in_required" });
  expect(fetchMock).not.toHaveBeenCalled();
});
