import React from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ available: false, settings: {} }));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => native,
}));

const release = (tag) => ({
  tag_name: tag,
  body: `Notes of ${tag}`,
  html_url: `https://github.com/LceAn/TokenTracker/releases/tag/${tag}`,
});
const ok = (releases) => ({ ok: true, json: async () => releases });

let fetchMock;

// Loads the provider and the hook afresh, so the build's environment — the
// repository, the version — is read again.
async function loadFresh() {
  vi.resetModules();
  return import("../UpdatesContext.jsx");
}

async function settled(result) {
  await waitFor(() => expect(result.current.loading).toBe(false));
}

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(ok([release("v2.1.0"), release("v2.0.0")]));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VITE_APP_VERSION", "1.2.3");
  window.localStorage.clear();
  native.available = false;
  native.settings = {};
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("UpdatesProvider", () => {
  it("shows the build's version until the native shell reports its own", async () => {
    // A build numbered above every release has nothing to offer…
    vi.stubEnv("VITE_APP_VERSION", "3.0.0");
    const { UpdatesProvider, useUpdates } = await loadFresh();
    const { result, rerender } = renderHook(() => useUpdates(), { wrapper: UpdatesProvider });
    await settled(result);
    expect(result.current.currentVersion).toBe("3.0.0");
    expect(result.current.update).toBeNull();

    // …until the app inside it says it is two versions back.
    native.available = true;
    native.settings = { version: "2.0.0" };
    rerender();

    expect(result.current.currentVersion).toBe("2.0.0");
    expect(result.current.update?.tag).toBe("v2.1.0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks the repository the build comes from", async () => {
    const { UpdatesProvider, useUpdates } = await loadFresh();
    const { result } = renderHook(() => useUpdates(), { wrapper: UpdatesProvider });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/xiufengsun/TokenTracker/releases?per_page=10",
      expect.anything(),
    );
  });

  it("asks the fork's repository when the build says so", async () => {
    vi.stubEnv("VITE_RELEASE_REPO", "LceAn/TokenTracker");
    const { UpdatesProvider, useUpdates } = await loadFresh();
    const { result } = renderHook(() => useUpdates(), { wrapper: UpdatesProvider });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/LceAn/TokenTracker/releases?per_page=10",
      expect.anything(),
    );
    expect(result.current.releases.map((entry) => entry.tag)).toEqual(["v2.1.0", "v2.0.0"]);
  });

  it("opens the dialog, and asks GitHub again first when told to", async () => {
    const { UpdatesProvider, useUpdates } = await loadFresh();
    const { result } = renderHook(() => useUpdates(), { wrapper: UpdatesProvider });
    await settled(result);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.open).toBe(false);

    act(() => result.current.openUpdates());
    expect(result.current.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => { result.current.openUpdates({ refresh: true }); });
    expect(result.current.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await settled(result);

    act(() => result.current.closeUpdates());
    expect(result.current.open).toBe(false);
  });

  it("is quiet away from a provider", async () => {
    const { useUpdates } = await loadFresh();
    function Probe() {
      const updates = useUpdates();
      return (
        <button type="button" onClick={() => { updates.openUpdates(); updates.refresh(); }}>
          {JSON.stringify({ open: updates.open, releases: updates.releases.length, update: updates.update, version: updates.currentVersion })}
        </button>
      );
    }
    render(<Probe />);
    const button = screen.getByRole("button");
    expect(button).toHaveTextContent('{"open":false,"releases":0,"update":null,"version":""}');

    act(() => button.click());

    expect(button).toHaveTextContent('{"open":false,"releases":0,"update":null,"version":""}');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
