import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getProjectUsageDetail,
  getProjectUsageSummary,
  getUsageDaily,
  getUsageModelBreakdown,
  getUsageSummary,
} from "./api";

vi.mock("./mock-data", () => ({
  isMockEnabled: () => false,
}));

function lastFetchUrl() {
  const calls = (globalThis.fetch as any).mock.calls;
  return new URL(calls[calls.length - 1][0]);
}

const day = { from: "2026-07-17", to: "2026-07-17", timeZone: "UTC" };
const requests = {
  getUsageSummary,
  getUsageDaily,
  getUsageModelBreakdown,
  getProjectUsageSummary,
  getProjectUsageDetail: (args: any) => getProjectUsageDetail({ projectKey: "owner/repo", ...args }),
};

describe("time of day on usage requests", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })) as any;
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(Object.entries(requests))("%s sends from_time and to_time when times are given", async (_name, request) => {
    await (request as any)({ ...day, fromTime: "09:00", toTime: "17:30" });
    expect(lastFetchUrl().searchParams.get("from_time")).toBe("09:00");
    expect(lastFetchUrl().searchParams.get("to_time")).toBe("17:30");
  });

  it.each(Object.entries(requests))("%s sends neither without them", async (_name, request) => {
    await (request as any)(day);
    const params = lastFetchUrl().searchParams;
    expect(params.has("from_time")).toBe(false);
    expect(params.has("to_time")).toBe(false);
    expect(params.get("from")).toBe("2026-07-17");
    expect(params.get("to")).toBe("2026-07-17");
    expect(params.get("tz")).toBe("UTC");
  });

  it("leaves out a time that is not a clock time, and sends a start alone", async () => {
    await getUsageSummary({ ...day, fromTime: "9am", toTime: "" });
    expect(lastFetchUrl().searchParams.has("from_time")).toBe(false);
    expect(lastFetchUrl().searchParams.has("to_time")).toBe(false);

    await getUsageDaily({ ...day, fromTime: " 9:00 " });
    expect(lastFetchUrl().searchParams.get("from_time")).toBe("09:00");
    expect(lastFetchUrl().searchParams.has("to_time")).toBe(false);
  });
});
