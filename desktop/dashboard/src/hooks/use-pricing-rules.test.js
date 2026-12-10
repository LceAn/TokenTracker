import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePricingRules } from "./use-pricing-rules.js";
import { isLocalDashboardHost } from "../lib/host-mode";

vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }),
  clearLocalApiAuthToken: () => {},
}));

const PATH = "/functions/tokentracker-pricing-config";
const ALIAS = { source: "dsh", model: "gpt-6.2-sol-example-gateway", alias: "gpt-6.2-sol" };
const RATES = { source: "*", model: "qwen3.8-max-preview", input: 2, output: 6, cache_read: 0.17, cache_write: 2.5 };
const NO_EFFECT = { source: "dsh", model: "gpt-6.2-astra-pro", alias: "gpt-6.2-astra", note: "gpt-6.2-astra" };
const SAVED = { ok: true, rules: [ALIAS, RATES, NO_EFFECT], sources: ["dsh", "claude"], error: null, errorIndex: null };
// The same rules as the page shapes them: every one says whether it has a note.
const SHAPED = [ALIAS, RATES].map((rule) => ({ ...rule, note: null })).concat([NO_EFFECT]);

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Answers in order: GETs from `reads`, POSTs from `writes` (the last one repeats).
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
// What the server stores: the rule without what it only said about it.
const stored = (rule) => Object.fromEntries(Object.entries(rule).filter(([key]) => key !== "note"));

async function settled() {
  const { result } = renderHook(() => usePricingRules());
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

describe("usePricingRules", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
  });

  it("reads the rules once, shaped for the page", async () => {
    const calls = serve({ reads: [json(SAVED)] });
    const { current } = await settled();

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(PATH);
    expect(calls[0].headers.Accept).toBe("application/json");
    expect(current.loaded).toEqual({
      rules: SHAPED,
      sources: ["dsh", "claude"],
      fileError: null,
      fileErrorIndex: null,
    });
    expect(current.busy).toBe(false);
    expect(current.error).toBeNull();
    expect(current.saved).toBe(false);
  });

  it("keeps unknown values out of the page", async () => {
    serve({
      reads: [json({
        ...SAVED,
        rules: [ALIAS, null, "text", { source: "*", model: "x", input: "two", output: 1, cache_read: 0, cache_write: 0 }],
        sources: ["dsh", 7, ""],
        error: "rate",
        errorIndex: 1,
      })],
    });
    const { current } = await settled();

    expect(current.loaded.rules).toEqual([{ ...ALIAS, note: null }]);
    expect(current.loaded.sources).toEqual(["dsh"]);
    expect(current.loaded.fileError).toBe("rate");
    expect(current.loaded.fileErrorIndex).toBe(1);
  });

  it("asks nothing where there is no local server", async () => {
    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const calls = serve({ reads: [json(SAVED)] });
    const { current } = await settled();

    expect(calls).toHaveLength(0);
    expect(current.loaded).toBeNull();
  });

  it("has nothing to show when the server does not know the route", async () => {
    serve({ reads: [json({ error: "Not Found" }, 404)] });
    const { current } = await settled();

    expect(current.loaded).toBeNull();
  });

  it("has nothing to show when the route answers something else", async () => {
    serve({ reads: [json({ generatedAt: "2026-05-26T11:12:29.761Z", count: 0, models: [] })] });
    const { current } = await settled();

    expect(current.loaded).toBeNull();
  });

  it("shows nothing until the rules are read", async () => {
    let answer = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { answer = resolve; })));
    const { result } = renderHook(() => usePricingRules());

    expect(result.current.loading).toBe(true);
    expect(result.current.loaded).toBeNull();
    await act(async () => {
      answer(json(SAVED));
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.loaded.rules).toEqual(SHAPED);
  });

  it("does not ask again when it is not the page in view", async () => {
    const calls = serve({ reads: [json(SAVED)] });
    const { result } = renderHook(() => usePricingRules({ active: false }));

    expect(result.current.loading).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("add sends the whole list with local-auth, and keeps what comes back", async () => {
    const times = { source: "claude", model: "claude-sonnet-4-5", multiplier: 0.1 };
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ...SAVED, rules: [...SAVED.rules, times] })] });
    const result = await settled();

    let ok = null;
    await act(async () => {
      ok = await result.current.add(times);
    });

    expect(ok).toBe(true);
    const [post] = posts(calls);
    expect(post.url).toBe(PATH);
    expect(post.headers["x-tokentracker-local-auth"]).toBe("local-token");
    // The whole list, each rule as the server stores it: without its note.
    expect(post.body).toEqual({ rules: [ALIAS, RATES, stored(NO_EFFECT), times] });
    expect(result.current.loaded.rules).toEqual([...SHAPED, { ...times, note: null }]);
    expect(result.current.saved).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.busy).toBe(false);
  });

  it("remove sends the list without the rule", async () => {
    const rest = [ALIAS, NO_EFFECT];
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ...SAVED, rules: rest })] });
    const result = await settled();

    await act(async () => {
      await result.current.remove({ ...RATES, note: null });
    });

    expect(posts(calls)[0].body).toEqual({ rules: [ALIAS, stored(NO_EFFECT)] });
    expect(result.current.loaded.rules).toEqual([SHAPED[0], NO_EFFECT]);
  });

  it("a refused save says why, and the list stays as it was", async () => {
    const calls = serve({
      reads: [json(SAVED)],
      writes: [json({ ok: false, error: "no_token_price", source: "lmstudio" }, 400)],
    });
    const result = await settled();
    const before = result.current.loaded;

    let ok = null;
    await act(async () => {
      ok = await result.current.add({ source: "lmstudio", model: "llama-3.1", alias: "llama-3.1-70b" });
    });

    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "no_token_price", source: "lmstudio" });
    expect(result.current.loaded).toBe(before);
    expect(result.current.saved).toBe(false);
    // One attempt: a refusal is not a stale token, so it is not sent twice.
    expect(posts(calls)).toHaveLength(1);
  });

  it("asks for the token again when the server no longer takes the one it had", async () => {
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ok: false, error: "Unauthorized" }, 401), json(SAVED)] });
    const result = await settled();

    let ok = null;
    await act(async () => {
      ok = await result.current.remove({ ...RATES, note: null });
    });

    expect(ok).toBe(true);
    expect(posts(calls)).toHaveLength(2);
    expect(result.current.error).toBeNull();
  });

  it("a save that did not reach the server is an error with no code", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
      if ((init.method || "GET") === "GET") return json(SAVED);
      throw new TypeError("Failed to fetch");
    }));
    const result = await settled();

    let ok = null;
    await act(async () => {
      ok = await result.current.add(ALIAS);
    });

    expect(ok).toBe(false);
    expect(result.current.error).toEqual({ code: "", source: null });
    expect(result.current.busy).toBe(false);
    expect(result.current.loaded.rules).toEqual(SHAPED);
  });
});
