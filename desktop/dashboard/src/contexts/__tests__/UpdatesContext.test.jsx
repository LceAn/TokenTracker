import React from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";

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
// What GitHub answers in these tests. The build also carries a changelog,
// which grows with every release; the two are merged, so assertions name
// what was listed and the ends of the merged list, not its whole length.
const LISTED = ["v2.1.0", "v2.0.0"];

// Shows the address the router is on.
function Probe() {
  const location = useLocation();
  return <output data-testid="address">{`${location.pathname}${location.search}`}</output>;
}

let fetchMock;
// Where the dashboard of each test starts: the native app opens one with its
// request in the address.
let address = "/";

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
  address = "/";
  fetchMock = vi.fn().mockResolvedValue(ok(LISTED.map(release)));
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
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result, rerender } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);
    expect(result.current.currentVersion).toBe("3.0.0");
    expect(result.current.update).toBeNull();

    // …until the app inside it says it is two versions back.
    native.available = true;
    native.settings = { version: "2.0.0" };
    rerender();

    expect(result.current.currentVersion).toBe("2.0.0");
    // The newest release the build knows of, from its changelog or from
    // GitHub's answer; never the version it finds itself on.
    expect(result.current.update?.tag).toBe(result.current.releases[0]?.tag);
    expect(result.current.update?.tag).not.toBe("v2.0.0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks the repository the build comes from", async () => {
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/LceAn/TokenTracker/releases?per_page=10",
      expect.anything(),
    );
  });

  it("asks the fork's repository when the build says so", async () => {
    vi.stubEnv("VITE_RELEASE_REPO", "LceAn/TokenTracker");
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/LceAn/TokenTracker/releases?per_page=10",
      expect.anything(),
    );
    // GitHub's answer, over the changelog the build carries: the fork's first
    // release is in the build even though the answer did not list it, and
    // nothing stands twice or out of order.
    const tags = result.current.releases.map((entry) => entry.tag);
    for (const tag of LISTED) expect(tags).toContain(tag);
    expect(tags.slice(-2)).toEqual(["v2.0.0", "v1.5.29-fork.1"]);
    expect(new Set(tags).size).toBe(tags.length);
    // The build of this test is numbered 1.2.3, older than all of them.
    expect(result.current.since.map((entry) => entry.tag)).toEqual(tags);
  });

  it("opens when the native app asks, and asks GitHub again first", async () => {
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);
    expect(result.current.open).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => { window.dispatchEvent(new Event("native:openUpdates")); });

    expect(result.current.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await settled(result);
  });

  it("opens when the dashboard was loaded with the request in its address, then drops it from the address", async () => {
    address = "/?app=1&whatsnew=1";
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
        <Probe />
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(result.current.open).toBe(true);
    expect(screen.getByTestId("address")).toHaveTextContent("/?app=1");
  });

  it("shows a new version's notes once, on the first start that runs it", async () => {
    // Inside an app: a shell opens its page with `?app=1` the first time, and
    // the mark stays with the profile. This shell reports no number of its
    // own, so the build's is read.
    window.localStorage.setItem("tokentracker_native_app", "1");
    window.localStorage.setItem("tokentracker_whatsnew_seen", "1.2.2");
    // The build is 1.2.3. The changelog of this test's build does not know
    // it, so the page waits for GitHub's answer that does.
    fetchMock.mockResolvedValue(ok([release("v1.2.3"), release("v1.2.2")]));
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    expect(result.current.open).toBe(false);
    await settled(result);

    expect(result.current.open).toBe(true);
    expect(result.current.fresh).toMatchObject({ from: "1.2.2", release: { tag: "v1.2.3" } });
    expect(window.localStorage.getItem("tokentracker_whatsnew_seen")).toBe("1.2.3");

    act(() => result.current.closeUpdates());
    expect(result.current.open).toBe(false);
    expect(result.current.fresh).toBeNull();
  });

  it("opens nothing in a browser, though the page's own number changed, and remembers nothing there", async () => {
    // A browser has no update: the site was built again. The sheet is for an
    // app's reader after the app updated, so here it stays closed.
    window.localStorage.setItem("tokentracker_whatsnew_seen", "1.2.2");
    fetchMock.mockResolvedValue(ok([release("v1.2.3"), release("v1.2.2")]));
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(result.current.open).toBe(false);
    expect(result.current.fresh).toBeNull();
    expect(window.localStorage.getItem("tokentracker_whatsnew_seen")).toBe("1.2.2");
  });

  it("opens nothing on the first run ever, but remembers the version it ran", async () => {
    window.localStorage.setItem("tokentracker_native_app", "1");
    fetchMock.mockResolvedValue(ok([release("v1.2.3")]));
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(result.current.open).toBe(false);
    expect(result.current.fresh).toBeNull();
    expect(window.localStorage.getItem("tokentracker_whatsnew_seen")).toBe("1.2.3");
  });

  it("opens nothing for the version it already ran", async () => {
    window.localStorage.setItem("tokentracker_native_app", "1");
    window.localStorage.setItem("tokentracker_whatsnew_seen", "1.2.3");
    fetchMock.mockResolvedValue(ok([release("v1.2.3")]));
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
    await settled(result);

    expect(result.current.open).toBe(false);
    expect(result.current.fresh).toBeNull();
  });

  it("opens the dialog, and asks GitHub again first when told to", async () => {
    const { UpdatesProvider, useUpdates } = await loadFresh();
    // The provider reads its request from the address, so it lives in a router.
    const Wrapper = ({ children }) => (
      <MemoryRouter initialEntries={[address]}>
        <UpdatesProvider>{children}</UpdatesProvider>
      </MemoryRouter>
    );
    const { result } = renderHook(() => useUpdates(), { wrapper: Wrapper });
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
