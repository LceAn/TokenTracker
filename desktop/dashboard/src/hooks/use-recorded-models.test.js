import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordedModelsFromBreakdown, useRecordedModels } from "./use-recorded-models.js";
import { isLocalDashboardHost } from "../lib/host-mode";
import { useInsforgeAuth } from "../contexts/InsforgeAuthContext.jsx";
import { fetchCloudUsageModelBreakdown, getUsageModelBreakdown } from "../lib/api";

vi.mock("../lib/host-mode", () => ({ isLocalDashboardHost: vi.fn(() => true) }));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: vi.fn(() => null) }));
vi.mock("../lib/api", () => ({
  getUsageModelBreakdown: vi.fn(),
  fetchCloudUsageModelBreakdown: vi.fn(),
}));

const BREAKDOWN = {
  sources: [
    {
      source: "claude",
      models: [
        { model: "claude-sonnet-4-20250514", totals: { total_tokens: 100, conversation_count: 2 } },
        { model: "claude-opus-4", totals: { total_tokens: 50, conversation_count: 1 } },
        { model: "free-model", totals: {} },
      ],
    },
    {
      source: "codex",
      models: [
        // The same spelling recorded by another tool folds into one entry.
        { model: "Claude-Sonnet-4-20250514", totals: { total_tokens: 30, conversation_count: 1 } },
        { model: "gpt-5.6", totals: { billable_total_tokens: 80 } },
      ],
    },
  ],
};

function signedOut() {
  vi.mocked(useInsforgeAuth).mockReturnValue({ enabled: false, loading: false, signedIn: false, user: null, getAccessToken: async () => null });
}

describe("recordedModelsFromBreakdown", () => {
  it("sums each spelling across tools, most tokens first, and drops empty ones", () => {
    const models = recordedModelsFromBreakdown(BREAKDOWN);
    expect(models.map((m) => m.name)).toEqual(["claude-sonnet-4-20250514", "gpt-5.6", "claude-opus-4"]);
    expect(models[0].tokens).toBe(130);
    expect(models[0].requests).toBe(3);
    expect(models[0].sources).toEqual(["claude", "codex"]);
    expect(models[1].tokens).toBe(80);
  });

  it("answers an empty list for a payload that is not a breakdown", () => {
    expect(recordedModelsFromBreakdown(null)).toEqual([]);
    expect(recordedModelsFromBreakdown({ sources: [{ models: [{ model: "  " }] }] })).toEqual([]);
  });
});

describe("useRecordedModels", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(isLocalDashboardHost).mockReturnValue(true);
    signedOut();
  });

  it("reads the local breakdown over a year when signed out", async () => {
    signedOut();
    vi.mocked(getUsageModelBreakdown).mockResolvedValue(BREAKDOWN);
    const { result } = renderHook(() => useRecordedModels());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.models).toHaveLength(3);
    expect(result.current.source).toBe("local");
    expect(getUsageModelBreakdown).toHaveBeenCalledTimes(1);
    const { from, to } = getUsageModelBreakdown.mock.calls[0][0];
    expect(to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(from < to).toBe(true);
    expect(fetchCloudUsageModelBreakdown).not.toHaveBeenCalled();
  });

  it("signed in, reads the account's breakdown and keeps models only this device recorded", async () => {
    vi.mocked(useInsforgeAuth).mockReturnValue({
      enabled: true, loading: false, signedIn: true, user: { id: "user-1" }, getAccessToken: async () => "token-abc",
    });
    vi.mocked(fetchCloudUsageModelBreakdown).mockResolvedValue(BREAKDOWN);
    vi.mocked(getUsageModelBreakdown).mockResolvedValue({
      sources: [{ source: "claude", models: [{ model: "local-only", totals: { total_tokens: 10 } }] }],
    });
    const { result } = renderHook(() => useRecordedModels());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.source).toBe("cloud");
    expect(result.current.models.map((m) => m.name)).toContain("local-only");
    expect(result.current.models).toHaveLength(4);
    expect(fetchCloudUsageModelBreakdown.mock.calls[0][0].accessToken).toBe("token-abc");
  });

  it("reads nothing while the page is inactive, and nothing on a hosted page signed out", async () => {
    signedOut();
    const { result, rerender } = renderHook(({ active }) => useRecordedModels({ active }), { initialProps: { active: false } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getUsageModelBreakdown).not.toHaveBeenCalled();
    rerender({ active: true });
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.mocked(isLocalDashboardHost).mockReturnValue(false);
    const hosted = renderHook(() => useRecordedModels());
    await waitFor(() => expect(hosted.result.current.loading).toBe(false));
    expect(hosted.result.current.models).toBeNull();
  });
});
