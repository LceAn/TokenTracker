import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MenuBarSection } from "./MenuBarSection.jsx";

const nativeSettingsMock = vi.hoisted(() => ({
  windows: false,
  available: true,
  settings: {
    toastOnReset: true,
    confettiOnReset: true,
    launchAtLogin: false,
    launchAtLoginSupported: true,
    launchSilently: true,
    launchSilentlySupported: true,
    autoUpdateEnabled: true,
    updateChannelSupported: true,
    isSyncing: false,
  },
  setSetting: vi.fn(),
  runAction: vi.fn(),
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeWindowsApp: () => nativeSettingsMock.windows,
}));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => ({
    available: nativeSettingsMock.available,
    settings: nativeSettingsMock.settings,
    setSetting: nativeSettingsMock.setSetting,
    runAction: nativeSettingsMock.runAction,
  }),
}));

vi.mock("../../lib/copy", () => ({
  copy: (key) => key,
}));

function renderSection() {
  return render(
    <MemoryRouter>
      <MenuBarSection />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  nativeSettingsMock.windows = false;
  nativeSettingsMock.available = true;
  nativeSettingsMock.settings = {
    ...nativeSettingsMock.settings,
    launchAtLoginSupported: true,
    launchSilentlySupported: true,
    quitOnCloseSupported: false,
    quitOnClose: false,
  };
  nativeSettingsMock.setSetting.mockReset();
});

afterEach(cleanup);

describe("MenuBarSection", () => {
  it("is only about how the app starts: launch at login, and silently", () => {
    renderSection();

    expect(screen.getByRole("switch", { name: "settings.menubar.launchAtLogin" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "settings.menubar.silentStart" })).toBeInTheDocument();
  });

  it("toggles silent start from the panel", async () => {
    const user = userEvent.setup();
    renderSection();

    const silentSwitch = screen.getByRole("switch", {
      name: "settings.menubar.silentStart",
    });
    expect(silentSwitch).toHaveAttribute("aria-checked", "true");

    await act(async () => {
      await user.click(silentSwitch);
    });

    expect(nativeSettingsMock.setSetting).toHaveBeenCalledWith("launchSilently", false);
  });

  it("hides silent start when the platform does not support it", () => {
    nativeSettingsMock.settings = { ...nativeSettingsMock.settings, launchSilentlySupported: false };

    renderSection();

    expect(
      screen.queryByRole("switch", { name: "settings.menubar.silentStart" }),
    ).toBeNull();
    // The launch-at-login gate is independent and stays visible.
    expect(
      screen.getByRole("switch", { name: "settings.menubar.launchAtLogin" }),
    ).toBeInTheDocument();
  });

  it("leads to the Widgets page for the look of the menu bar outside Windows", () => {
    const { unmount } = renderSection();

    expect(screen.getByRole("link", { name: "settings.menubar.appearanceLink" })).toHaveAttribute(
      "href",
      "/widgets",
    );

    unmount();
    nativeSettingsMock.windows = true;
    renderSection();

    expect(screen.queryByRole("link", { name: "settings.menubar.appearanceLink" })).toBeNull();
  });

  it("exposes the tray close policy only when the host supports it", async () => {
    const user = userEvent.setup();
    nativeSettingsMock.windows = true;
    nativeSettingsMock.settings.launchAtLoginSupported = false;
    const first = renderSection();
    expect(screen.queryByRole("switch", { name: "settings.menubar.quitOnClose" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "settings.menubar.launchAtLogin" })).toBeNull();
    expect(screen.getByText("settings.menubar.silentStartWindows")).toBeVisible();
    first.unmount();
    nativeSettingsMock.settings.quitOnCloseSupported = true;
    renderSection();
    const quit = screen.getByRole("switch", { name: "settings.menubar.quitOnClose" });
    expect(quit).toHaveAttribute("aria-checked", "false");
    await user.click(quit);
    expect(nativeSettingsMock.setSetting).toHaveBeenCalledWith("quitOnClose", true);
    expect(nativeSettingsMock.runAction).not.toHaveBeenCalled();
  });

  it("only navigates to update preferences when opening the shortcut", async () => {
    const onOpenUpdates = vi.fn();
    const user = userEvent.setup();
    render(<MemoryRouter><MenuBarSection onOpenUpdates={onOpenUpdates} /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "settings.menubar.updateSettings" }));
    expect(onOpenUpdates).toHaveBeenCalledTimes(1);
    expect(nativeSettingsMock.setSetting).not.toHaveBeenCalled();
    expect(nativeSettingsMock.runAction).not.toHaveBeenCalled();
  });

  it("leaves updates, the refresh of usage and the reset effects to their own pages", () => {
    // The app pushes these settings to every page; none of them is set here.
    renderSection();

    expect(screen.queryByRole("switch", { name: "settings.menubar.autoUpdate" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "settings.menubar.toastOnReset" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "settings.menubar.confettiOnReset" })).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button", { name: /settings\.menubar\.(syncNow|checkUpdates)/ })).toBeNull();
    expect(screen.queryByText("updates.title")).toBeNull();
  });

  it("shows nothing where there is no app to start", () => {
    nativeSettingsMock.available = false;

    const { container } = renderSection();

    expect(container).toBeEmptyDOMElement();
  });
});
