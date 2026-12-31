import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useModelGroups } from "./use-model-groups.js";
import { isLocalDashboardHost } from "../lib/host-mode";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { fetchCloudModelGroups, hasModelGroupsFunction, saveCloudModelGroups } from "../lib/api";

vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: vi.fn(() => null) }));
vi.mock("../lib/api", () => ({
  fetchCloudModelGroups: vi.fn(),
  hasModelGroupsFunction: vi.fn(),
  saveCloudModelGroups: vi.fn(),
}));

function signedInAs(id = "user-1") {
  vi.mocked(useInsforgeAuth).mockReturnValue({
    enabled: true,
    loading: false,
    signedIn: true,
    user: { id },
    getAccessToken: async () => "token-abc",
  });
}

function signedOut() {
  vi.mocked(useInsforgeAuth).mockReturnValue({ enabled: false, loading: false, signedIn: false, user: null, getAccessToken: async () => null });
}

const PATH = "/functions/tokentracker-model-groups";
const GROUP = { name: "claude-sonnet-4", members: ["claude-sonnet-4-20250514", "anthropic/claude-sonnet-4-20250514"] };
const OTHER = { name: "gpt-5.6", members: ["openai/gpt-5.6"] };
const SAVED = { ok: true, groups: [GROUP, OTHER], error: null, errorIndex: null };

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// The local server answers the groups route; its POST replaces the saved list
// unless `refuse` is given. Cloud helpers are mocked separately.
function serve({ local = [], writes = [] } = {}) {
  const calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
    if ((init.method || "GET") === "GET") return local.length > 1 ? local.shift() : local[0];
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
    vi.clearAllMocks();
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
    signedOut();
  });

  it("reads the local groups once when signed out, shaped for the page", async () => {
    signedOut();
    const calls = serve({ local: [json(SAVED)] });
    const result = await settled();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(PATH);
    expect(result.current.loaded).toEqual({ groups: [GROUP, OTHER], fileError: null, fileErrorIndex: null });
    expect(result.current.where).toBe("local");
    expect(result.current.signedIn).toBe(false);
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeNull();
    expect(fetchCloudModelGroups).not.toHaveBeenCalled();
  });

  it("replaces the full group list in one write for a merge between groups", async () => {
    signedOut();
    const combined = { name: GROUP.name, members: [...GROUP.members, OTHER.name, ...OTHER.members] };
    const groups = [combined];
    const calls = serve({ local: [json(SAVED)], writes: [json({ ok: true, groups })] });
    const result = await settled();
    await act(async () => { expect(await result.current.replace(groups)).toBe(true); });
    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0].body).toEqual({ groups });
    expect(result.current.loaded.groups).toEqual(groups);
  });

  it("asks nothing where there is no local server and nobody is signed in", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    signedOut();
    const calls = serve();
    const result = await settled();
    expect(calls).toHaveLength(0);
    expect(result.current.loaded).toBeNull();
    expect(result.current.where).toBeNull();
  });

  it("has nothing to show when the server does not know the route, or answers something else", async () => {
    signedOut();
    serve({ local: [json({ error: "Not Found" }, 404)] });
    expect((await settled()).current.loaded).toBeNull();
    vi.unstubAllGlobals();
    serve({ local: [json({ ok: false, error: "nope" })] });
    expect((await settled()).current.loaded).toBeNull();
  });

  it("add sends the whole list, and keeps what comes back", async () => {
    signedOut();
    const calls = serve({ local: [json({ ok: true, groups: [GROUP], error: null, errorIndex: null })], writes: [json(SAVED)] });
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
    signedOut();
    const writes = [
      json({ ok: true, groups: [OTHER], error: null, errorIndex: null }),
      json({ ok: true, groups: [{ name: OTHER.name, members: [] }], error: null, errorIndex: null }),
    ];
    const calls = serve({ local: [json(SAVED)], writes });
    const result = await settled();
    await act(async () => { await result.current.remove(GROUP); });
    expect(posts(calls)[0].body).toEqual({ groups: [OTHER] });

    // Another spelling off a group: the group stays with the rest.
    vi.unstubAllGlobals();
    const calls2 = serve({ local: [json(SAVED)], writes: [json({ ok: true, groups: [OTHER], error: null, errorIndex: null })] });
    const result2 = await settled();
    await act(async () => { await result2.current.removeMember(GROUP, "claude-sonnet-4-20250514"); });
    expect(posts(calls2)[0].body).toEqual({ groups: [{ name: GROUP.name, members: ["anthropic/claude-sonnet-4-20250514"] }, OTHER] });
  });

  it("a refused save says why, and the list stays as it was", async () => {
    signedOut();
    serve({ local: [json(SAVED)], writes: [json({ ok: false, error: "duplicate_model" }, 400)] });
    const result = await settled();
    let ok;
    await act(async () => { ok = await result.current.add({ name: "x", members: ["y"] }); });
    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "duplicate_model", model: null });
    expect(result.current.saved).toBe(false);
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
  });

  it("a save that did not reach the server is an error with no code", async () => {
    signedOut();
    const calls = serve({ local: [json(SAVED)] });
    const result = await settled();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    let ok;
    await act(async () => { ok = await result.current.add({ name: "x", members: ["y"] }); });
    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "", model: null });
    expect(calls.length).toBe(1);
  });

  it("signed in, the account's list is the one shown and saved, and the local copy is written too", async () => {
    signedInAs();
    vi.mocked(hasModelGroupsFunction).mockResolvedValue(true);
    vi.mocked(fetchCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP] });
    vi.mocked(saveCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP, OTHER] });
    const calls = serve({ local: [json({ ok: true, groups: [OTHER] })], writes: [json(SAVED)] });
    const result = await settled();
    expect(result.current.loaded.groups).toEqual([GROUP]);
    expect(result.current.where).toBe("account");
    expect(result.current.signedIn).toBe(true);
    expect(fetchCloudModelGroups).toHaveBeenCalledWith("token-abc");

    let ok;
    await act(async () => { ok = await result.current.add(OTHER); });
    expect(ok).toBe(true);
    expect(saveCloudModelGroups).toHaveBeenCalledWith([GROUP, OTHER], "token-abc");
    const localPost = posts(calls)[0];
    expect(localPost.url).toBe(PATH);
    expect(localPost.body).toEqual({ groups: [GROUP, OTHER] });
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
    expect(result.current.error).toBeNull();
  });

  it("signed in without the cloud function, it works off the local list", async () => {
    signedInAs();
    vi.mocked(hasModelGroupsFunction).mockResolvedValue(false);
    vi.mocked(fetchCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP] });
    serve({ local: [json(SAVED)] });
    const result = await settled();
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
    expect(result.current.where).toBe("local");
    expect(result.current.signedIn).toBe(false);
    expect(fetchCloudModelGroups).not.toHaveBeenCalled();
  });

  it("when the cloud refuses the save it says why and writes nothing locally", async () => {
    signedInAs();
    vi.mocked(hasModelGroupsFunction).mockResolvedValue(true);
    vi.mocked(fetchCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP] });
    const refused = Object.assign(new Error("duplicate"), { status: 400, reason: "duplicate_model", model: "gpt-5.6" });
    vi.mocked(saveCloudModelGroups).mockRejectedValue(refused);
    const calls = serve({ local: [json({ ok: true, groups: [GROUP] })] });
    const result = await settled();
    let ok;
    await act(async () => { ok = await result.current.add(OTHER); });
    expect(ok).toBe(false);
    expect(posts(calls)).toHaveLength(0);
    expect(result.current.error.code).toBe("duplicate_model");
    expect(result.current.error.model).toBe("gpt-5.6");
    expect(result.current.loaded.groups).toEqual([GROUP]);
  });

  it("when the local copy refuses after the account took it, the page shows the account's list", async () => {
    signedInAs();
    vi.mocked(hasModelGroupsFunction).mockResolvedValue(true);
    vi.mocked(fetchCloudModelGroups)
      .mockResolvedValueOnce({ ok: true, groups: [GROUP] })
      .mockResolvedValueOnce({ ok: true, groups: [GROUP, OTHER] });
    vi.mocked(saveCloudModelGroups).mockResolvedValue({ ok: true, groups: [GROUP, OTHER] });
    serve({ local: [json({ ok: true, groups: [GROUP] })], writes: [json({ ok: false, error: "nope" }, 500)] });
    const result = await settled();
    let ok;
    await act(async () => { ok = await result.current.add(OTHER); });
    expect(ok).toBe(false);
    expect(fetchCloudModelGroups).toHaveBeenCalledTimes(2);
    expect(result.current.loaded.groups).toEqual([GROUP, OTHER]);
    expect(result.current.error).toEqual({ code: "", model: null });
  });
});
