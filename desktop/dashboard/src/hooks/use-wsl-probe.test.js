import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWslProbe } from "./use-wsl-probe.js";

vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: () => true }));
vi.mock("../lib/local-api-auth", () => ({ getLocalApiAuthHeaders: async () => ({ "x-tokentracker-local-auth": "local-token" }) }));

const PATH = "/functions/tokentracker-wsl-probe";
const SAVED = {
  supported: true,
  enabled: true,
  mode: null,
  intervalHours: 24,
  probedAt: "2026-12-09T04:00:00.000Z",
  refreshing: false,
  error: null,
  distros: [{ name: "Ubuntu", version: 2, isDefault: true, state: "running", user: "alice", skipped: false }],
};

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

describe("useWslProbe", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("reads the state once, shaped for the page", async () => {
    serve({ reads: [json(SAVED)] });
    const { result } = renderHook(() => useWslProbe());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual({
      enabled: true,
      mode: null,
      intervalHours: 24,
      probedAt: SAVED.probedAt,
      refreshing: false,
      error: null,
      distros: [{ name: "Ubuntu", isDefault: true, state: "running", user: "alice", skipped: false }],
    });
    expect(result.current.error).toBe("");
  });

  it("keeps unknown values out of the page", async () => {
    serve({ reads: [json({ ...SAVED, intervalHours: 3, distros: [{ name: "Ubuntu", state: "paused" }, null, { version: 2 }] })] });
    const { result } = renderHook(() => useWslProbe());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.state.intervalHours).toBe(24);
    expect(result.current.state.distros).toEqual([
      { name: "Ubuntu", isDefault: false, state: null, user: "", skipped: false },
    ]);
  });

  it("has nothing to show on a machine without WSL, or when the server cannot be read", async () => {
    const calls = serve({ reads: [json({ supported: false }), { ok: false, status: 500, json: async () => ({}) }] });
    const first = renderHook(() => useWslProbe());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.state).toBeNull();

    const second = renderHook(() => useWslProbe());
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.state).toBeNull();
    expect(calls.every((call) => call.method === "GET")).toBe(true);
  });

  it("the button asks for a check with local-auth and shows what came back", async () => {
    const checked = { ...SAVED, probedAt: "2026-12-09T05:00:00.000Z" };
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ok: true, ...checked })] });
    const { result } = renderHook(() => useWslProbe());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.refresh(); });

    expect(calls[1]).toMatchObject({
      url: PATH, method: "POST", body: { action: "refresh" }, headers: { "x-tokentracker-local-auth": "local-token" },
    });
    expect(result.current.state.probedAt).toBe(checked.probedAt);
    expect(result.current.busy).toBe(false);
  });

  it("saves the switch and the interval", async () => {
    const off = { ...SAVED, enabled: false, intervalHours: -1 };
    const calls = serve({ reads: [json(SAVED)], writes: [json({ ok: true, ...off })] });
    const { result } = renderHook(() => useWslProbe());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.configure({ enabled: false, probeIntervalHours: -1 }); });

    expect(calls[1].body).toEqual({ action: "configure", enabled: false, probeIntervalHours: -1 });
    expect(result.current.state).toMatchObject({ enabled: false, intervalHours: -1 });
  });

  it("a refused request keeps what was on screen and says why", async () => {
    serve({
      reads: [json(SAVED)],
      writes: [{ ok: false, status: 400, statusText: "Bad Request", json: async () => ({ ok: false, error: "probeIntervalHours must be one of -1, 0, 6, 24, 168" }) }],
    });
    const { result } = renderHook(() => useWslProbe());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.configure({ probeIntervalHours: 3 }); });

    expect(result.current.state.probedAt).toBe(SAVED.probedAt);
    expect(result.current.error).toBe("probeIntervalHours must be one of -1, 0, 6, 24, 168");
  });

  it("follows a check that is running until it is done", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const calls = serve({ reads: [
      json({ ...SAVED, refreshing: true }),
      json({ ...SAVED, refreshing: true }),
      json({ ...SAVED, refreshing: false, probedAt: "2026-12-09T05:00:00.000Z" }),
    ] });
    const { result } = renderHook(() => useWslProbe());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.state.refreshing).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(result.current.state.refreshing).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });

    expect(result.current.state.refreshing).toBe(false);
    expect(result.current.state.probedAt).toBe("2026-12-09T05:00:00.000Z");
    const reads = calls.filter((call) => call.method === "GET").length;
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(calls.filter((call) => call.method === "GET").length).toBe(reads);
  });
});
