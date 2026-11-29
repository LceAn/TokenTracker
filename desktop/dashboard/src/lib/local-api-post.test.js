import { afterEach, beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ headers: vi.fn(), cleared: vi.fn() }));
vi.mock("./local-api-auth", () => ({
  getLocalApiAuthHeaders: auth.headers,
  clearLocalApiAuthToken: auth.cleared,
}));

const { postWithAuthRefresh } = await import("./local-api-post");

const respond = (status) => ({ ok: status < 400, status });

beforeEach(() => {
  auth.headers.mockReset().mockResolvedValue({ "x-tokentracker-local-auth": "token-one" });
  auth.cleared.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it("posts JSON with the local-auth token and does not retry a call that is accepted", async () => {
  const fetchMock = vi.fn(async () => respond(200));
  vi.stubGlobal("fetch", fetchMock);
  const res = await postWithAuthRefresh("/functions/tokentracker-example", { a: 1 });
  expect(res.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [path, init] = fetchMock.mock.calls[0];
  expect(path).toBe("/functions/tokentracker-example");
  expect(init).toEqual({
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "x-tokentracker-local-auth": "token-one" },
    cache: "no-store",
    body: JSON.stringify({ a: 1 }),
  });
  expect(auth.cleared).not.toHaveBeenCalled();
});

it("fetches the token again once when the server no longer accepts the one held", async () => {
  auth.headers.mockResolvedValueOnce({ "x-tokentracker-local-auth": "token-old" })
    .mockResolvedValueOnce({ "x-tokentracker-local-auth": "token-fresh" });
  const fetchMock = vi.fn().mockResolvedValueOnce(respond(401)).mockResolvedValueOnce(respond(200));
  vi.stubGlobal("fetch", fetchMock);
  const res = await postWithAuthRefresh("/functions/tokentracker-example", {});
  expect(res.status).toBe(200);
  expect(auth.cleared).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls.map(([, init]) => init.headers["x-tokentracker-local-auth"])).toEqual(["token-old", "token-fresh"]);
});

it("reports a second refusal as it is, without a third try", async () => {
  const fetchMock = vi.fn(async () => respond(401));
  vi.stubGlobal("fetch", fetchMock);
  const res = await postWithAuthRefresh("/functions/tokentracker-example", {});
  expect(res.status).toBe(401);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
