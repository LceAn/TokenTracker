import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const parts = vi.hoisted(() => ({
  device: { status: "ready", achievements: [] },
  cloud: { status: "ready", achievements: [], userId: null, settled: true },
  looked: [],
  local: true,
  mock: false,
}));
vi.mock("./use-achievements.js", () => ({ useAchievements: (options) => { parts.deviceOptions = options; return parts.device; } }));
vi.mock("./use-cloud-badges.js", () => ({ useCloudBadges: (options) => { parts.cloudOptions = options; return parts.cloud; } }));
vi.mock("./use-badge-notices.js", () => ({ useBadgeNotices: (badges, options) => { parts.looked.push({ badges, options }); } }));
vi.mock("../lib/host-mode.mjs", () => ({ isLocalDashboardHost: () => parts.local }));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => parts.mock }));

import { useBadgeGoal } from "./use-badge-goal.js";

const badge = (id, tier, value, next) => ({ id, tier, metric_value: value, next_threshold: next });

describe("the badges as one wall, with the next goal picked out", () => {
  beforeEach(() => {
    parts.device = { status: "ready", achievements: [] };
    parts.cloud = { status: "ready", achievements: [], userId: null, settled: true };
    parts.looked = [];
    parts.local = true;
    parts.mock = false;
  });

  it("lays what the instance works out over what the device computes, and picks the badge nearest its next tier", () => {
    parts.cloud = { status: "ready", achievements: [badge("streak", 1, 5, 7)], userId: "user-1", settled: true };
    parts.device = { status: "ready", achievements: [badge("night_owl", 0, 1, 5)] };
    const { result } = renderHook(() => useBadgeGoal());
    expect(result.current.badges.map((one) => one.id)).toEqual(["streak", "night_owl"]);
    expect(result.current.goal.badge.id).toBe("streak");
    expect(result.current.earned).toBe(1);
    expect(result.current.total).toBe(16);
    expect(result.current.atTop).toBe(false);
    expect(result.current.settled).toBe(true);
  });

  it("looks at each list for news under the place it comes from", () => {
    parts.cloud = { status: "ready", achievements: [badge("streak", 1, 5, 7)], userId: "user-1", settled: true };
    parts.device = { status: "ready", achievements: [badge("night_owl", 0, 1, 5)] };
    renderHook(() => useBadgeGoal());
    expect(parts.looked.map((look) => look.options.key)).toEqual(["device", "account:user-1"]);
    expect(parts.looked.every((look) => look.options.ready)).toBe(true);
  });

  it("does not look while the badges are still being brought, nor at figures made up for a picture", () => {
    parts.device = { status: "loading", achievements: [] };
    parts.cloud = { status: "loading", achievements: [], userId: null, settled: false };
    const { result } = renderHook(() => useBadgeGoal());
    expect(result.current.settled).toBe(false);
    expect(parts.looked.every((look) => !look.options.ready)).toBe(true);
    parts.mock = true;
    renderHook(() => useBadgeGoal());
    expect(parts.looked.slice(-2).every((look) => look.options.enabled === false)).toBe(true);
    expect(parts.deviceOptions.enabled).toBe(false);
  });

  it("asks no device where there is none to compute them, as on the web", () => {
    parts.local = false;
    renderHook(() => useBadgeGoal());
    expect(parts.deviceOptions.enabled).toBe(false);
    expect(parts.cloudOptions.refreshOn).toBe("tt.cloudUsageSynced");
  });
});
