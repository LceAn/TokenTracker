import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIMITS_LAYOUT,
  LIMITS_LAYOUT_STORAGE_KEY,
  normalizeLimitsLayout,
  readLimitsLayout,
  useLimitsLayoutPrefs,
} from "./use-limits-layout-prefs.js";

// This fork: the Limits page's layout, kept in a key of its own.
describe("useLimitsLayoutPrefs", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("starts as a grid, standard, in the saved order, without the ones not connected", () => {
    expect(DEFAULT_LIMITS_LAYOUT).toEqual({
      layout: "grid",
      density: "standard",
      sort: "order",
      hideUnconnected: true,
    });
    expect(readLimitsLayout()).toEqual(DEFAULT_LIMITS_LAYOUT);
  });

  it("puts anything unknown back to its default, and keeps a key of its own", () => {
    expect(normalizeLimitsLayout(null)).toEqual(DEFAULT_LIMITS_LAYOUT);
    expect(normalizeLimitsLayout("grid")).toEqual(DEFAULT_LIMITS_LAYOUT);
    expect(normalizeLimitsLayout({ layout: "masonry", density: "tiny", sort: "random", hideUnconnected: "yes" }))
      .toEqual(DEFAULT_LIMITS_LAYOUT);
    expect(normalizeLimitsLayout({ layout: "list", density: "compact", sort: "name", hideUnconnected: false }))
      .toEqual({ layout: "list", density: "compact", sort: "name", hideUnconnected: false });
    expect(LIMITS_LAYOUT_STORAGE_KEY).toBe("tt.limits.layout.v1");
  });

  it("reads a saved layout, and the defaults when what is saved is not one", () => {
    window.localStorage.setItem(
      LIMITS_LAYOUT_STORAGE_KEY,
      JSON.stringify({ layout: "list", density: "compact", sort: "urgent", hideUnconnected: false }),
    );
    expect(readLimitsLayout()).toEqual({ layout: "list", density: "compact", sort: "urgent", hideUnconnected: false });

    window.localStorage.setItem(LIMITS_LAYOUT_STORAGE_KEY, "{not json");
    expect(readLimitsLayout()).toEqual(DEFAULT_LIMITS_LAYOUT);
  });

  it("saves each choice under its own key and nothing else", () => {
    const { result } = renderHook(() => useLimitsLayoutPrefs());
    const before = Object.keys(window.localStorage);

    act(() => {
      result.current.setLayout("list");
    });
    act(() => {
      result.current.setDensity("compact");
    });
    act(() => {
      result.current.setSort("name");
    });
    act(() => {
      result.current.setHideUnconnected(false);
    });

    expect(result.current).toMatchObject({
      layout: "list",
      density: "compact",
      sort: "name",
      hideUnconnected: false,
    });
    expect(JSON.parse(window.localStorage.getItem(LIMITS_LAYOUT_STORAGE_KEY)))
      .toEqual({ layout: "list", density: "compact", sort: "name", hideUnconnected: false });
    expect(Object.keys(window.localStorage).filter((key) => !before.includes(key)))
      .toEqual([LIMITS_LAYOUT_STORAGE_KEY]);
  });

  it("ignores a value there is no layout, density or order for", () => {
    const { result } = renderHook(() => useLimitsLayoutPrefs());

    act(() => {
      result.current.setLayout("circle");
      result.current.setDensity("huge");
      result.current.setSort("random");
    });

    expect(result.current).toMatchObject({ layout: "grid", density: "standard", sort: "order" });
  });

  it("keeps the choice for the page when nothing can be saved", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("private mode");
    });
    const { result } = renderHook(() => useLimitsLayoutPrefs());

    act(() => {
      result.current.setLayout("list");
    });

    expect(result.current.layout).toBe("list");
  });

  it("follows a change made in another window, and nothing else", () => {
    const { result } = renderHook(() => useLimitsLayoutPrefs());

    act(() => {
      window.localStorage.setItem(LIMITS_LAYOUT_STORAGE_KEY, JSON.stringify({ layout: "list" }));
      window.dispatchEvent(new StorageEvent("storage", { key: LIMITS_LAYOUT_STORAGE_KEY, newValue: "{}" }));
    });
    expect(result.current.layout).toBe("list");

    act(() => {
      window.localStorage.setItem("tt.theme", "dark");
      window.dispatchEvent(new StorageEvent("storage", { key: "tt.theme", newValue: "dark" }));
    });
    expect(result.current.layout).toBe("list");

    act(() => {
      window.localStorage.removeItem(LIMITS_LAYOUT_STORAGE_KEY);
      window.dispatchEvent(new StorageEvent("storage", { key: null, newValue: null }));
    });
    expect(result.current.layout).toBe("grid");
  });
});
