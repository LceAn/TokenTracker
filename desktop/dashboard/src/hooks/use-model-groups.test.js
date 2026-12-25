import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useModelGroups } from "./use-model-groups.js";
import { isLocalDashboardHost } from "../lib/host-mode";

vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));

const PATH = "/functions/tokentracker-model-groups";
const GROUP = { name: "claude-sonnet-4", members: ["claude-sonnet-4-20250514", "anthropic/claude-sonnet-4-20250514"] };
const OTHER = { name: "gpt-5.6", members: ["openai/gpt-5.6"] };
const SAVED = { ok: true, groups: [GROUP, OTHER], error: null, errorIndex: null };

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Answers in order: GETs from `reads`, writes from `writes` (the last one repeats).
function serve({ reads = [], writes = [] } = {}) {
  const calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    if ((init.method || "GET") === "GET") return reads.length > 1 ? reads.shift() : reads[0];
    return writes.length > 1 ? writes.shift() : writes[0];
  }));
  return calls;
}

const posts = (calls) => calls.filter((call) => call.method === "POST");

async function settled() {
  const { result } = renderHook(() => useModelGroups());
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

describe("useModelGroups", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
  });

  it("reads the groups once, shaped for the page", async () => {
    const calls = serve({ reads: [json(SAVED)] });
    const result = await settled();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(PATH);
    expect(result.current.loaded).toEqual({ groups: [GROUP, OTHER], fileError: null, fileErrorIndex: null });
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("asks nothing where there is no local server", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const calls = serve();
    const result = await settled();
    expect(calls).toHaveLength(0);
    expect(result.current.loaded).toBeNull();
  });

  it("has nothing to show when the server does not know the route, or answers something else", async () => {
    serve({ reads: [json({ error: "Not Found" }, 404)] });
    expect((await settled()).current.loaded).toBeNull();
    vi.unstubAllGlobals();
    serve({ reads: [json({ ok: false, error: "nope" })] });
    expect((await settled()).current.loaded).toBeNull();
  });

  it("add sends the whole list, and keeps what comes back", async () => {
    const calls = serve({ reads: [json({ ok: true, groups: [GROUP], error: null, errorIndex: null })], writes: [json(SAVED)] });
    const result = await settled();
    let ok;
    await act(async () => { ok = await result.current.add(OTHER); });
    expect(ok).toBe(true);
    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0].url).toBe(PATH);
    expect(posts(calls)[0].body).toEqual({ groups: [GROUP, OTHER] });
    expect(posts(calls)[0].headers["x-tokentracker-local-auth"]).toBe("local-token");
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
    expect(result.current.saved).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it("remove sends the list without the group; removeMember folds it the same way", async () => {
    const writes = [
      json({ ok: true, groups: [OTHER], error: null, errorIndex: null }),
      json({ ok: true, groups: [{ name: OTHER.name, members: [] }], error: null, errorIndex: null }),
    ];
    const calls = serve({ reads: [json(SAVED)], writes });
    const result = await settled();
    await act(async () => { await result.current.remove(GROUP); });
    expect(posts(calls)[0].body).toEqual({ groups: [OTHER] });

    // Another spelling off a group: the group stays with the rest.
    vi.unstubAllGlobals();
    const calls2 = serve({ reads: [json(SAVED)], writes: [json({ ok: true, groups: [OTHER], error: null, errorIndex: null })] });
    const result2 = await settled();
    await act(async () => { await result2.current.removeMember(GROUP, "claude-sonnet-4-20250514"); });
    expect(posts(calls2)[0].body).toEqual({ groups: [{ name: GROUP.name, members: ["anthropic/claude-sonnet-4-20250514"] }, OTHER] });
  });

  it("a refused save says why, and the list stays as it was", async () => {
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ok: false, error: "duplicate_model" }, 400)] });
    const result = await settled();
    let ok;
    await act(async () => { ok = await result.current.add({ name: "x", members: ["y"] }); });
    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "duplicate_model", model: null });
    expect(result.current.saved).toBe(false);
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
  });

  it("a save that did not reach the server is an error with no code", async () => {
    const calls = serve({ reads: [json(SAVED)] });
    const result = await settled();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    let ok;
    await act(async () => { ok = await result.current.add({ name: "x", members: ["y"] }); });
    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "", model: null });
    expect(calls.length).toBe(1);
  });
});
