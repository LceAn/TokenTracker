import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchCloudUsageDaily,
  fetchCloudUsageModelBreakdown,
  fetchCloudUsageSummary,
  getProjectUsageDetail,
  getUsageDaily,
  getUsageModelBreakdown,
  getUsageSummary,
} from "../lib/api";
import { readLocalUsageDevices } from "../lib/local-usage-transfer";
import { useAccountDevices } from "./use-account-devices";
import { useProjectUsageDetail } from "./use-project-usage-detail";
import { useTrendData } from "./use-trend-data";
import { useUsageData } from "./use-usage-data";
import { useUsageModelBreakdown } from "./use-usage-model-breakdown";

vi.mock("../lib/api", () => ({
  fetchCloudUsageDaily: vi.fn(),
  fetchCloudUsageHourly: vi.fn(),
  fetchCloudUsageModelBreakdown: vi.fn(),
  fetchCloudUsageMonthly: vi.fn(),
  fetchCloudUsageSummary: vi.fn(),
  getProjectUsageDetail: vi.fn(),
  getUsageDaily: vi.fn(),
  getUsageHourly: vi.fn(),
  getUsageModelBreakdown: vi.fn(),
  getUsageMonthly: vi.fn(),
  getUsageSummary: vi.fn(),
}));
vi.mock("../lib/auth-token", () => ({
  isAccessTokenReady: () => true,
  resolveAuthAccessToken: async (token: any) => token || "test-token",
}));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));
vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: () => true }));
vi.mock("../lib/local-usage-transfer", () => ({
  readLocalUsageDevices: vi.fn(),
  LOCAL_USAGE_CHANGED_EVENT: "local-usage-changed",
}));

// How a time of day reaches the local usage requests, and how it stays out of
// the cloud ones and of every cache key that existed before it.
const range = { baseUrl: "http://localhost:7680", from: "2026-07-01", to: "2026-07-31", timeZone: "UTC" };
const window_ = { fromTime: "09:00", toTime: "17:00" };
const cloud = { accountView: true, accountAccessToken: "jwt-token" };
const cacheKeys = () => Object.keys(window.localStorage).sort();

function answer(fetcher: any, value: any = {}) {
  vi.mocked(fetcher).mockResolvedValue(value);
}

describe("a time of day on the usage hooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    answer(getUsageDaily, { from: range.from, to: range.to, data: [] });
    answer(getUsageSummary, { totals: { total_tokens: 1 }, rolling: null });
    answer(getUsageModelBreakdown, { sources: [] });
    answer(fetchCloudUsageDaily, { from: range.from, to: range.to, data: [] });
    answer(fetchCloudUsageSummary, { totals: { total_tokens: 1 }, rolling: null });
    answer(fetchCloudUsageModelBreakdown, { sources: [] });
    answer(getProjectUsageDetail, { totals: { total_tokens: 1 } });
    answer(readLocalUsageDevices, { revision: 0, devices: [], account_sources: [] });
  });

  it("passes the times to the local summary and daily requests and keeps their cache entry apart", async () => {
    renderHook(() => useUsageData({ ...range, ...window_, cacheKey: "u1" }));
    await waitFor(() => expect(getUsageSummary).toHaveBeenCalledTimes(1));
    expect(vi.mocked(getUsageDaily).mock.calls[0][0]).toMatchObject({ ...range, ...window_, device: null });
    expect(vi.mocked(getUsageSummary).mock.calls[0][0]).toMatchObject({ ...range, ...window_, rolling: true });
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.usage-cache-index",
      "tokentracker.usage.u1.local.localhost:7680.2026-07-01.2026-07-31.t0900-1700.daily-summary.tz:UTC.all",
    ]));
  });

  it("leaves the request and the cache key of whole days exactly as they were", async () => {
    renderHook(() => useUsageData({ ...range, cacheKey: "u1" }));
    await waitFor(() => expect(getUsageSummary).toHaveBeenCalledTimes(1));
    const dailyArgs = vi.mocked(getUsageDaily).mock.calls[0][0]!;
    expect(dailyArgs).toMatchObject({ from: range.from, to: range.to });
    expect(dailyArgs.fromTime || "").toBe("");
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.usage-cache-index",
      "tokentracker.usage.u1.local.localhost:7680.2026-07-01.2026-07-31.daily-summary.tz:UTC.all",
    ]));
  });

  it("keeps the times away from the cloud requests and the cloud cache keys", async () => {
    renderHook(() => useUsageData({ ...range, ...window_, cacheKey: "u1", ...cloud }));
    await waitFor(() => expect(fetchCloudUsageSummary).toHaveBeenCalledTimes(1));
    expect(vi.mocked(fetchCloudUsageDaily).mock.calls[0][0]).not.toHaveProperty("fromTime");
    expect(vi.mocked(fetchCloudUsageSummary).mock.calls[0][0]).not.toHaveProperty("fromTime");
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.usage-cache-index",
      "tokentracker.usage.u1.cloud.localhost:7680.2026-07-01.2026-07-31.daily-summary.tz:UTC.all",
    ]));
  });

  it("fetches again when only the times change and drops the previous range's late answer", async () => {
    let resolveWhole: (value: any) => void = () => {};
    vi.mocked(getUsageSummary).mockImplementation(({ fromTime }: any) =>
      fromTime ? Promise.resolve({ totals: { total_tokens: 200 }, rolling: null })
        : new Promise((resolve) => { resolveWhole = resolve; }));
    const { result, rerender } = renderHook(
      ({ fromTime }: any) => useUsageData({ ...range, fromTime, cacheKey: "u1", includeDaily: false }),
      { initialProps: { fromTime: "" } },
    );
    await waitFor(() => expect(getUsageSummary).toHaveBeenCalledTimes(1));
    rerender({ fromTime: "09:00" });
    await waitFor(() => expect(result.current.summary?.total_tokens).toBe(200));
    resolveWhole({ totals: { total_tokens: 9_999 }, rolling: null });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result.current.summary?.total_tokens).toBe(200);
  });

  it("does the same for the model breakdown", async () => {
    renderHook(() => useUsageModelBreakdown({ ...range, ...window_, cacheKey: "u1" }));
    await waitFor(() => expect(getUsageModelBreakdown).toHaveBeenCalledTimes(1));
    expect(vi.mocked(getUsageModelBreakdown).mock.calls[0][0]).toMatchObject(window_);
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.modelBreakdown.u1.local.localhost:7680.2026-07-01.2026-07-31.t0900-1700.tz:UTC.all",
    ]));

    vi.clearAllMocks();
    window.localStorage.clear();
    renderHook(() => useUsageModelBreakdown({ ...range, ...window_, cacheKey: "u1", ...cloud }));
    await waitFor(() => expect(fetchCloudUsageModelBreakdown).toHaveBeenCalledTimes(1));
    expect(vi.mocked(fetchCloudUsageModelBreakdown).mock.calls[0][0]).not.toHaveProperty("fromTime");
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.modelBreakdown.u1.cloud.localhost:7680.2026-07-01.2026-07-31.tz:UTC.all",
    ]));
  });

  it("narrows the daily trend of a custom range", async () => {
    renderHook(() => useTrendData({ ...range, ...window_, cacheKey: "u1", period: "custom" }));
    await waitFor(() => expect(getUsageDaily).toHaveBeenCalledTimes(1));
    expect(vi.mocked(getUsageDaily).mock.calls[0][0]).toMatchObject(window_);
    await waitFor(() => expect(cacheKeys()).toEqual([
      "tokentracker.trend-cache-index",
      "tokentracker.trend.u1.local.localhost:7680.daily.2026-07-01.2026-07-31.t0900-1700.tz:UTC.all",
    ]));
  });

  it("passes the times to a project's detail request", async () => {
    renderHook(() => useProjectUsageDetail({ projectKey: "owner/repo", ...range, ...window_ }));
    await waitFor(() => expect(getProjectUsageDetail).toHaveBeenCalledTimes(1));
    expect(vi.mocked(getProjectUsageDetail).mock.calls[0][0]).toMatchObject(window_);
  });

  it("reads local device totals for the same window and does not report them ready under another one", async () => {
    const { result, rerender } = renderHook(
      ({ fromTime }: any) => useAccountDevices({ ...range, fromTime, localView: true }),
      { initialProps: { fromTime: "09:00" } },
    );
    await waitFor(() => expect(result.current.localReady).toBe(true));
    expect(vi.mocked(readLocalUsageDevices).mock.calls[0][0]).toMatchObject({ from: range.from, fromTime: "09:00" });

    vi.mocked(readLocalUsageDevices).mockImplementation(() => new Promise(() => {}));
    rerender({ fromTime: "10:00" });
    await waitFor(() => expect(readLocalUsageDevices).toHaveBeenCalledTimes(2));
    expect(result.current.localReady).toBe(false);
    expect(result.current.devices).toEqual([]);
  });
});
