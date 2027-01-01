import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdatesSettings } from "./UpdatesSettings.jsx";

// What the build is and what it was told: the app's own updater and its
// settings through the native bridge, and the dashboard's check against
// GitHub through the updates context.
const state = vi.hoisted(() => ({
  windows: false,
  native: { available: false, settings: {}, setSetting: vi.fn(), runAction: vi.fn() },
  updates: {},
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeWindowsApp: () => state.windows,
}));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => state.native,
}));

vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => state.updates,
}));

// What the Windows app pushes for a community-fork build.
const FORK_SETTINGS = {
  platform: "windows",
  autoUpdateEnabled: true,
  launchAtLogin: false,
  launchAtLoginSupported: false,
  updateChannelSupported: true,
  updateChannel: "fork",
  updateBusy: false,
  isSyncing: false,
  version: "2.0.0",
};

const CHANNEL_LABEL = "settings.menubar.updateChannel";
const CHECK = "settings.menubar.checkUpdates";

const release = (tag, body = `Notes of ${tag}`) => ({
  tag,
  name: tag,
  body,
  publishedAt: "2026-11-20T00:00:00Z",
  htmlUrl: `https://github.com/LceAn/TokenTracker/releases/tag/${tag}`,
  prerelease: false,
  draft: false,
});

// The context's answer when nothing newer exists.
const answers = (extra = {}) => ({
  loading: false,
  failed: false,
  checkedAt: Date.parse("2026-11-21T08:30:00Z"),
  releases: [],
  update: null,
  since: [],
  currentVersion: "2.0.0",
  refresh: vi.fn(),
  ...extra,
});

// An app whose tray reports these settings.
const setNative = (settings) => {
  state.native = { available: true, settings: { ...settings }, setSetting: vi.fn(), runAction: vi.fn() };
};
const setBrowser = () => {
  state.native = { available: false, settings: {}, setSetting: vi.fn(), runAction: vi.fn() };
};

function renderPage() {
  return render(<UpdatesSettings />);
}

const clickOn = async (name) => {
  const user = userEvent.setup();
  await act(async () => {
    await user.click(screen.getByRole("button", { name }));
  });
};

async function choose(label, option) {
  const user = userEvent.setup();
  await act(async () => {
    await user.click(screen.getByRole("combobox", { name: label }));
  });
  const listbox = await screen.findByRole("listbox", { name: label });
  await act(async () => {
    await user.click(within(listbox).getByRole("option", { name: option }));
  });
}

beforeEach(() => {
  window.localStorage.clear();
  state.windows = false;
  setNative({ ...FORK_SETTINGS });
  state.updates = answers();
});

afterEach(cleanup);

describe("UpdatesSettings in the app", () => {
  it("has the app's own settings: automatic updates, the channel and the check", () => {
    renderPage();

    expect(screen.getByRole("switch", { name: "settings.update.enabled.label" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "settings.update.auto.label" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("combobox", { name: "settings.update.interval.label" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "settings.update.source.label" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CHECK })).toBeInTheDocument();
  });

  it("toggles automatic updates independently of manual checks", async () => {
    renderPage();

    const autoUpdateSwitch = screen.getByRole("switch", { name: "settings.update.auto.label" });
    await act(async () => {
      await userEvent.setup().click(autoUpdateSwitch);
    });

    expect(state.native.setSetting).toHaveBeenCalledWith("autoUpdateEnabled", false);
    // Manual check stays available: the button is untouched by the toggle.
    expect(screen.getByRole("button", { name: CHECK })).toBeEnabled();
  });

  // The app brings the dashboard to the front after installing an update
  // only when asked (upstream v1.5.57), and only an app that can says so.
  it("offers opening the dashboard after an update where the app can, off until asked", async () => {
    setNative({ ...FORK_SETTINGS, openAfterUpdateSupported: true, openAfterUpdate: false });
    renderPage();

    const openSwitch = screen.getByRole("switch", { name: "settings.menubar.openAfterUpdate" });
    expect(openSwitch).toHaveAttribute("aria-checked", "false");

    await act(async () => {
      await userEvent.setup().click(openSwitch);
    });

    expect(state.native.setSetting).toHaveBeenCalledWith("openAfterUpdate", true);
  });

  it("says nothing of opening the dashboard after an update where the app cannot", () => {
    renderPage();

    expect(screen.queryByRole("switch", { name: "settings.menubar.openAfterUpdate" })).toBeNull();
  });

  it("hands enabled, track, source and interval to the app as well", async () => {
    renderPage();
    const user = userEvent.setup();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "settings.update.channel.beta" }));
    });
    expect(state.native.setSetting).toHaveBeenCalledWith("updateTrack", "beta");

    await choose("settings.update.source.label", "settings.update.source.gitee");
    expect(state.native.setSetting).toHaveBeenCalledWith("updateSource", "gitee");

    await choose("settings.update.interval.label", "settings.update.interval.12h");
    expect(state.native.setSetting).toHaveBeenCalledWith("updateIntervalHours", 12);

    await act(async () => {
      await user.click(screen.getByRole("switch", { name: "settings.update.enabled.label" }));
    });
    expect(state.native.setSetting).toHaveBeenCalledWith("updateEnabled", false);
  });

  it("leaves the check with the app's own updater", async () => {
    renderPage();

    await clickOn(CHECK);

    expect(state.native.runAction).toHaveBeenCalledWith("checkForUpdates");
    expect(state.updates.refresh).not.toHaveBeenCalled();
  });

  it("keeps the check busy while the updater is running, and says what it is doing", () => {
    setNative({ ...FORK_SETTINGS, updateBusy: true, updateStatus: "Downloading 42%" });

    renderPage();

    expect(screen.getByRole("button", { name: CHECK })).toBeDisabled();
    expect(screen.getByText("Downloading 42%")).toBeInTheDocument();
  });
});

describe("UpdatesSettings in a browser", () => {
  it("offers the check against GitHub, which asks again when pressed", async () => {
    setBrowser();

    renderPage();

    // No app updater to talk to, so no release-repository choice; the
    // dashboard's own preferences are still there.
    expect(screen.queryByRole("combobox", { name: CHANNEL_LABEL })).toBeNull();
    expect(screen.getByRole("combobox", { name: "settings.update.interval.label" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "settings.update.source.label" })).toBeInTheDocument();
    await clickOn("updates.checkAgain");

    expect(state.updates.refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the channel, the source and the interval on this machine", async () => {
    setBrowser();
    renderPage();

    await act(async () => {
      await userEvent.setup().click(screen.getByRole("button", { name: "settings.update.channel.beta" }));
    });
    expect(window.localStorage.getItem("tt.update.channel")).toBe("beta");

    await choose("settings.update.source.label", "settings.update.source.gitee");
    expect(window.localStorage.getItem("tt.update.source")).toBe("gitee");

    await choose("settings.update.interval.label", "settings.update.interval.24h");
    expect(window.localStorage.getItem("tt.update.interval")).toBe("24");
  });

  it("turns the whole check off, and greys what depends on it", async () => {
    setBrowser();
    renderPage();

    const enabled = screen.getByRole("switch", { name: "settings.update.enabled.label" });
    await act(async () => {
      await userEvent.setup().click(enabled);
    });

    expect(window.localStorage.getItem("tt.update.enabled")).toBe("0");
    expect(screen.getByRole("combobox", { name: "settings.update.interval.label" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "settings.update.source.label" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "updates.checkAgain" })).toBeDisabled();
  });

  it("offers the download of a newer release", () => {
    setBrowser();
    state.updates = answers({ update: release("v2.1.0"), since: [release("v2.1.0")] });

    renderPage();

    expect(screen.getByText('updates.available:{"version":"v2.1.0"}')).toBeInTheDocument();
    const download = screen.getByRole("link", { name: "updates.download" });
    expect(download).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/releases/tag/v2.1.0");
  });
});

describe("UpdatesSettings acting on a newer release", () => {
  it("restarts into the installer once the Windows app has it ready", async () => {
    state.windows = true;
    setNative({ ...FORK_SETTINGS, updateStage: "ready" });
    state.updates = answers({ update: release("v2.1.0"), since: [release("v2.1.0")] });

    renderPage();

    await clickOn("updates.restartToUpdate");

    expect(state.native.runAction).toHaveBeenCalledWith("installUpdate");
  });

  it("keeps a ready dashboard update actionable when release history is unavailable", async () => {
    state.windows = true;
    setNative({ ...FORK_SETTINGS, updateStage: "ready", updateHot: true, updateVersion: "2.1.1" });
    state.updates = answers({ failed: true });
    renderPage();
    expect(screen.getByText("settings.update.interface")).toHaveTextContent("2.1.1");
    expect(screen.getByText("settings.update.notes_unavailable")).toBeVisible();
    expect(screen.queryByText("updates.restartToUpdate")).toBeNull();
    expect(state.native.runAction).not.toHaveBeenCalled();
    await clickOn("updates.refreshToUpdate");
    expect(state.native.runAction).toHaveBeenCalledTimes(1);
    expect(state.native.runAction).toHaveBeenCalledWith("installUpdate");
  });

  it("does not contradict the tray with cached or still-loading release metadata", () => {
    state.windows = true;
    setNative({ ...FORK_SETTINGS, updateStage: "available", updateVersion: "2.1.1", updateStatus: "channel change" });
    state.updates = answers({ releases: [release("v2.0.0")] });
    const page = renderPage();
    expect(screen.queryByText("updates.upToDate")).toBeNull();
    expect(screen.getByText("settings.update.application")).toHaveTextContent("2.1.1");
    expect(screen.getByText("channel change")).toBeVisible();
    state.native.settings.updateStage = "downloading";
    state.native.settings.updateProgress = 62;
    state.updates = answers({ loading: true });
    page.rerender(<UpdatesSettings />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "62");
    expect(screen.queryByText("updates.checking")).toBeNull();
    expect(state.native.runAction).not.toHaveBeenCalled();
  });

  it("shows the download the tray reports, in progress", () => {
    state.windows = true;
    setNative({ ...FORK_SETTINGS, updateStage: "downloading", updateProgress: 37 });
    state.updates = answers({ update: release("v2.1.0"), since: [release("v2.1.0")] });

    renderPage();

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "37");
    expect(screen.getByText('updates.downloadingPercent:{"percent":37}')).toBeInTheDocument();
  });
});

describe("UpdatesSettings release notes", () => {
  it("lists the latest releases when there is nothing to install", () => {
    state.updates = answers({ releases: [release("v2.1.0"), release("v2.0.0"), release("v1.9.0")] });

    const { container } = renderPage();

    const listed = () => [...container.querySelectorAll("[data-release]")].map((entry) => entry.getAttribute("data-release"));
    expect(listed()).toEqual(["v2.1.0", "v2.0.0", "v1.9.0"]);
    expect(screen.getByText("updates.recent")).toBeInTheDocument();
    expect(screen.getByText("updates.upToDate")).toBeInTheDocument();
    expect(screen.getByText('updates.current:{"version":"2.0.0"}')).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "updates.allReleases" })).toHaveAttribute(
      "href",
      "https://github.com/LceAn/TokenTracker/releases",
    );
  });

  it("lists each version that would be crossed when there is", () => {
    const between = [release("v2.1.0"), release("v2.0.2"), release("v2.0.1")];
    state.updates = answers({
      update: between[0],
      since: between,
      releases: [...between, release("v2.0.0")],
    });

    const { container } = renderPage();

    const listed = [...container.querySelectorAll("[data-release]")].map((entry) => entry.getAttribute("data-release"));
    expect(listed).toEqual(["v2.1.0", "v2.0.2", "v2.0.1"]);
    expect(screen.getByText('updates.changesSince:{"from":"2.0.0","to":"v2.1.0"}')).toBeInTheDocument();
  });

  it("says when the check failed and nothing is known", () => {
    state.updates = answers({ failed: true });

    renderPage();

    expect(screen.getByText("updates.failed")).toBeInTheDocument();
    expect(screen.queryByText("updates.upToDate")).toBeNull();
  });
});

describe("UpdatesSettings update channel", () => {
  it("offers the channel choice on a fork build and follows the fork by default", () => {
    renderPage();

    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toHaveTextContent(
      "settings.menubar.updateChannel.fork",
    );
    expect(screen.getByText("settings.menubar.updateChannelHint.fork")).toBeInTheDocument();
  });

  it("hides the channel choice where the build cannot pick one", () => {
    setNative({ ...FORK_SETTINGS, updateChannelSupported: false, updateChannel: undefined });

    renderPage();

    expect(screen.queryByRole("combobox", { name: CHANNEL_LABEL })).toBeNull();
    expect(screen.queryByText(/settings\.menubar\.updateChannelHint/)).toBeNull();
  });

  it("sends the chosen channel to the native app", async () => {
    renderPage();

    await choose(CHANNEL_LABEL, "settings.menubar.updateChannel.official");

    expect(state.native.setSetting).toHaveBeenCalledWith("updateChannel", "official");
  });

  it("explains what following the official releases means once it is selected", () => {
    setNative({ ...FORK_SETTINGS, updateChannel: "official" });

    renderPage();

    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toHaveTextContent(
      "settings.menubar.updateChannel.official",
    );
    expect(screen.getByText("settings.menubar.updateChannelHint.official")).toBeInTheDocument();
  });

  it("keeps the channel selector locked while an update is running", () => {
    setNative({ ...FORK_SETTINGS, updateBusy: true });

    renderPage();

    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toHaveAttribute("disabled");
  });
});

describe("UpdatesSettings custom update channel", () => {
  const CUSTOM = "settings.menubar.updateChannel.custom";
  const REPO_FIELD = `${CUSTOM}.repo`;
  const APPLY = `${CUSTOM}.apply`;
  const typed = (settings) => ({ ...FORK_SETTINGS, updateChannel: "custom", updateChannelRepo: "someone/TokenTracker-Build", ...settings });

  const form = () => screen.queryByRole("textbox", { name: REPO_FIELD });
  const typeInto = async (field, text) => {
    const user = userEvent.setup();
    await act(async () => {
      await user.type(field, text);
    });
  };

  it("is the third choice, and opens a form rather than switching at once", async () => {
    renderPage();

    await choose(CHANNEL_LABEL, CUSTOM);

    // Nothing is followed yet: the channel has no repository to name.
    expect(state.native.setSetting).not.toHaveBeenCalled();
    expect(form()).toHaveValue("");
    expect(screen.getByText(`${CUSTOM}.warning`)).toBeInTheDocument();
    expect(screen.getByText(`${CUSTOM}.manual`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: APPLY })).toBeDisabled();
    expect(screen.queryByText(/settings\.menubar\.updateChannelHint/)).toHaveTextContent("settings.menubar.updateChannelHint.fork");
  });

  it("follows the repository once one is named, sending its name before the channel", async () => {
    renderPage();
    await choose(CHANNEL_LABEL, CUSTOM);

    await typeInto(form(), "https://github.com/someone/TokenTracker-Build");
    await clickOn(APPLY);

    expect(state.native.setSetting.mock.calls).toEqual([
      ["updateChannelRepo", "someone/TokenTracker-Build"],
      ["updateChannel", "custom"],
    ]);
  });

  it.each([
    ["someone", "error.shape"],
    ["someone/", "error.shape"],
    ["gitlab.com/someone/TokenTracker-Build", "error.shape"],
    ["https://gitlab.com/someone/TokenTracker-Build", "error.not_github"],
    ["ftp://github.com/someone/TokenTracker-Build", "error.not_github"],
    ["LceAn/TokenTracker", "error.builtin"],
    ["https://github.com/xiufengsun/TokenTracker", "error.builtin"],
  ])("refuses %s and says why", async (value, reason) => {
    renderPage();
    await choose(CHANNEL_LABEL, CUSTOM);

    await typeInto(form(), value);
    await clickOn(APPLY);

    expect(screen.getByRole("alert")).toHaveTextContent(`${CUSTOM}.${reason}`);
    expect(form()).toHaveAttribute("aria-invalid", "true");
    expect(state.native.setSetting).not.toHaveBeenCalled();
  });

  it("shows the repository being followed, with what following it means", async () => {
    setNative(typed());
    renderPage();

    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toHaveTextContent(CUSTOM);
    expect(screen.getByText("settings.menubar.updateChannelHint.custom")).toBeInTheDocument();
    expect(form()).toHaveValue("someone/TokenTracker-Build");

    // Naming another repository follows that one instead.
    fireEvent.change(form(), { target: { value: "other/Builds" } });
    await clickOn(APPLY);
    expect(state.native.setSetting.mock.calls).toEqual([
      ["updateChannelRepo", "other/Builds"],
      ["updateChannel", "custom"],
    ]);
  });

  it("closes the form without following anything when cancelled", async () => {
    renderPage();
    await choose(CHANNEL_LABEL, CUSTOM);

    await clickOn("shared.action.cancel");

    expect(form()).toBeNull();
    expect(state.native.setSetting).not.toHaveBeenCalled();
  });

  it("still switches straight to the fork or the official release", async () => {
    setNative(typed({ updateChannel: "official" }));
    renderPage();

    expect(form()).toBeNull();
    expect(screen.getByText("settings.menubar.updateChannelHint.official")).toBeInTheDocument();
    await choose(CHANNEL_LABEL, "settings.menubar.updateChannel.fork");
    expect(state.native.setSetting.mock.calls).toEqual([["updateChannel", "fork"]]);
  });

  it("shows the fork for a channel it has not heard of", () => {
    setNative({ ...FORK_SETTINGS, updateChannel: "bogus" });
    renderPage();

    expect(screen.getByRole("combobox", { name: CHANNEL_LABEL })).toHaveTextContent("settings.menubar.updateChannel.fork");
  });
});
