import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MenuBarSection, NativeAppFooter } from "./MenuBarSection.jsx";

// The three ways into the What's new dialog that live in App & Updates: a row
// of the settings, and the footer's check for updates, which differs between
// the apps and a plain browser build.
const updatesMock = vi.hoisted(() => ({ openUpdates: vi.fn(), update: null }));

vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => updatesMock,
}));

const nativeSettingsMock = vi.hoisted(() => ({
  available: false,
  settings: {},
  runAction: vi.fn(),
}));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => ({
    available: nativeSettingsMock.available,
    settings: nativeSettingsMock.settings,
    setSetting: vi.fn(),
    runAction: nativeSettingsMock.runAction,
  }),
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

const CHECK = "settings.menubar.checkUpdates";

function renderSection() {
  return render(
    <MemoryRouter>
      <MenuBarSection />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  updatesMock.openUpdates.mockReset();
  updatesMock.update = null;
  nativeSettingsMock.available = false;
  nativeSettingsMock.settings = {};
  nativeSettingsMock.runAction.mockReset();
  vi.stubEnv("VITE_APP_VERSION", "2.0.0");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("MenuBarSection What's new", () => {
  beforeEach(() => {
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = { platform: "windows", isSyncing: false };
  });

  it("offers the release notes beside the app's own update check", async () => {
    renderSection();

    expect(screen.getByText("updates.title")).toBeInTheDocument();
    expect(screen.getByText("updates.settings.hint")).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.open" }));

    // The stored answer is shown at once; only the footer asks GitHub first.
    expect(updatesMock.openUpdates.mock.calls).toEqual([[]]);
  });

  it("names a newer release in the row's hint", () => {
    updatesMock.update = { tag: "v2.1.0" };

    renderSection();

    expect(screen.getByText('updates.available:{"version":"v2.1.0"}')).toBeInTheDocument();
    expect(screen.queryByText("updates.settings.hint")).toBeNull();
  });

  it("leaves the app's own check where it was", async () => {
    renderSection();

    await userEvent.setup().click(screen.getByRole("button", { name: CHECK }));

    expect(nativeSettingsMock.runAction).toHaveBeenCalledWith("checkForUpdates");
    expect(updatesMock.openUpdates).not.toHaveBeenCalled();
  });
});

describe("NativeAppFooter check for updates", () => {
  it("opens the dialog and asks GitHub again first in a browser build", async () => {
    render(
      <MemoryRouter>
        <NativeAppFooter />
      </MemoryRouter>,
    );

    expect(screen.getByText('settings.menubar.updates.footerCore:{"version":"2.0.0"}')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "GitHub" })).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: CHECK }));

    expect(updatesMock.openUpdates).toHaveBeenCalledWith({ refresh: true });
  });

  it("leaves updates to the app where there is one", async () => {
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = { platform: "windows", version: "2.0.0" };
    render(
      <MemoryRouter>
        <NativeAppFooter />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
    expect(screen.queryByText("updates.open")).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: "GitHub" }));

    expect(nativeSettingsMock.runAction).toHaveBeenCalledWith("openAbout");
    expect(updatesMock.openUpdates).not.toHaveBeenCalled();
  });
});
