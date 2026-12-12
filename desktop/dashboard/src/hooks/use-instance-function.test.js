import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The answers come from plain functions: a promise a mock rejects is reported
// by the runner as an error of its own.
const probe = vi.hoisted(() => ({ answer: null, calls: [] }));
vi.mock("../lib/api", () => ({
  probeInstanceFunction: (...args) => { probe.calls.push(args); return probe.answer(...args); },
}));

import { useInstanceFunction } from "./use-instance-function.js";

describe("whether the instance in use has a function", () => {
  beforeEach(() => { probe.answer = null; probe.calls = []; });

  it("is not known yet while the instance is being asked, and then what it said", async () => {
    probe.answer = async () => false;
    const { result } = renderHook(() => useInstanceFunction("tokentracker-embed-svg", { params: { user_id: "u1" } }));
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBe(false));
    expect(probe.calls).toEqual([["tokentracker-embed-svg", { user_id: "u1" }]]);
  });

  it("asks nothing while it is not enabled, or for no function", () => {
    probe.answer = async () => true;
    const { result } = renderHook(() => useInstanceFunction("a", { enabled: false }));
    expect(result.current).toBeUndefined();
    const none = renderHook(() => useInstanceFunction(null));
    expect(none.result.current).toBeUndefined();
    expect(probe.calls).toEqual([]);
  });

  it("reads an answer that is not known as just that, for the page to decide on", async () => {
    probe.answer = async () => null;
    const { result } = renderHook(() => useInstanceFunction("a"));
    await waitFor(() => expect(result.current).toBeNull());
    probe.answer = async () => { throw new Error("offline"); };
    const failed = renderHook(() => useInstanceFunction("b"));
    await waitFor(() => expect(failed.result.current).toBeNull());
  });

  it("asks again for another function, and does not answer the old one's word for it", async () => {
    probe.answer = async () => true;
    const { result, rerender } = renderHook(({ slug }) => useInstanceFunction(slug), { initialProps: { slug: "a" } });
    await waitFor(() => expect(result.current).toBe(true));
    rerender({ slug: "b" });
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBe(true));
    expect(probe.calls.map(([slug]) => slug)).toEqual(["a", "b"]);
  });
});
