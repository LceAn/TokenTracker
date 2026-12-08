import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NativeAppFooter } from "./MenuBarSection.jsx";

// The footer under every Settings page: which version this is, a way to the
// project, and a check for updates — the dialog, which asks GitHub again
// first, in a browser build; the app's own page in an app.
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

function renderFooter() {
  return render(
    <MemoryRouter>
      <NativeAppFooter />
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

describe("NativeAppFooter", () => {
  it("opens the dialog and asks GitHub again first in a browser build", async () => {
    renderFooter();

    expect(screen.getByText('settings.menubar.updates.footerCore:{"version":"2.0.0"}')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "GitHub" })).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: CHECK }));

    expect(updatesMock.openUpdates).toHaveBeenCalledWith({ refresh: true });
  });

  it("leaves updates to the app where there is one", async () => {
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = { platform: "windows", version: "2.0.0" };
    renderFooter();

    expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
    expect(screen.queryByText("updates.open")).toBeNull();

    await userEvent.setup().click(screen.getByRole("button", { name: "GitHub" }));

    expect(nativeSettingsMock.runAction).toHaveBeenCalledWith("openAbout");
    expect(updatesMock.openUpdates).not.toHaveBeenCalled();
  });

  it("shows the fork's own version in the footer", () => {
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = { platform: "windows", version: "2.0.0" };
    renderFooter();

    expect(
      screen.getByText('settings.menubar.updates.footerCore:{"version":"2.0.0"}'),
    ).toBeInTheDocument();
  });

  it("names both parts where the menu bar app and the dashboard are separate", () => {
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = { platform: "macos", version: "1.4.0" };
    renderFooter();

    expect(
      screen.getByText('settings.menubar.updates.footerCombined:{"barVersion":"1.4.0","coreVersion":"2.0.0"}'),
    ).toBeInTheDocument();
  });
});
