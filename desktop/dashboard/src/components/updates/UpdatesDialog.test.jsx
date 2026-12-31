import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdatesDialog } from "./UpdatesDialog.jsx";

// The dialog is given its answers; where they come from is the context's
// story. `locale` is the copy module's, which the dialog reads to pick the
// language of the release notes.
const state = vi.hoisted(() => ({ locale: "en", windows: false, native: { available: false, runAction: vi.fn() } }));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => state.locale,
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeWindowsApp: () => state.windows,
}));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => state.native,
}));

vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => state.context,
}));

const BILINGUAL = ["> 中文在前 / English below", "", "## 中文标题", "中文内容", "", "---", "", "## English title", "English body"].join("\n");

const release = (tag, body = `Notes of ${tag}`) => ({
  tag,
  name: tag,
  body,
  publishedAt: "2026-11-20T00:00:00Z",
  htmlUrl: `https://github.com/LceAn/TokenTracker/releases/tag/${tag}`,
  prerelease: false,
  draft: false,
});

const answers = (extra = {}) => ({
  open: true,
  loading: false,
  failed: false,
  checkedAt: null,
  releases: [release("v2.1.0", BILINGUAL), release("v2.0.0")],
  update: release("v2.1.0", BILINGUAL),
  since: [release("v2.1.0", BILINGUAL)],
  fresh: null,
  currentVersion: "2.0.0",
  closeUpdates: vi.fn(),
  refresh: vi.fn(),
  ...extra,
});

// An update one version long is the default; the history needs no update.
const history = (extra) => answers({ update: null, since: [], ...extra });

function renderDialog(extra) {
  return render(<UpdatesDialog updates={answers(extra)} />);
}

const dialog = () => screen.getByRole("dialog");
const names = (elements) => elements.map((element) => element.textContent);
const entries = () => [...dialog().querySelectorAll("[data-release]")];

beforeEach(() => {
  state.locale = "en";
  state.windows = false;
  state.native = { available: false, runAction: vi.fn() };
  state.context = { open: false, closeUpdates: vi.fn() };
});

afterEach(cleanup);

describe("UpdatesDialog", () => {
  it("renders nothing while closed", () => {
    render(<UpdatesDialog />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("UpdatesDialog with an update to install", () => {
  it("is a sheet about the update: the version to install over the one running", () => {
    renderDialog();
    expect(dialog()).toHaveTextContent('updates.updateTo:{"version":"v2.1.0"}');
    expect(dialog()).toHaveTextContent('updates.youAreOn:{"version":"2.0.0"}');
    expect(dialog()).not.toHaveTextContent("updates.title");
  });

  it("lists each version between the one running and the newest, newest first", () => {
    const between = ["v2.1.0", "v2.0.2", "v2.0.1"].map((tag) => release(tag, BILINGUAL));
    renderDialog({ since: between, releases: [...between, release("v2.0.0"), release("v1.9.0")] });
    expect(names(entries())).toEqual(between.map((entry) => expect.stringContaining(entry.tag)));
    expect(entries()[0]).toHaveAttribute("open");
    expect(entries().slice(1).some((entry) => entry.hasAttribute("open"))).toBe(false);
    expect(dialog()).toHaveTextContent('updates.changesSince:{"from":"2.0.0","to":"v2.1.0"}');
    expect(dialog()).not.toHaveTextContent("v1.9.0");
  });

  it("needs no label when one version is crossed, and falls back to the newest alone", () => {
    renderDialog();
    expect(dialog()).not.toHaveTextContent("updates.changesSince");
    expect(names(entries())).toEqual([expect.stringContaining("v2.1.0")]);
  });

  it("shows each reader the half of bilingual notes written for them", () => {
    const { unmount } = renderDialog();
    expect(dialog()).toHaveTextContent("English title");
    expect(dialog()).not.toHaveTextContent("中文标题");
    expect(dialog()).not.toHaveTextContent("English below");
    unmount();

    state.locale = "zh";
    renderDialog();
    expect(dialog()).toHaveTextContent("中文标题");
    expect(dialog()).not.toHaveTextContent("English title");
    expect(dialog()).not.toHaveTextContent("中文在前");
  });

  it("leads a reader without the native updater to the release page", () => {
    renderDialog();
    const download = screen.getByRole("link", { name: "updates.download" });
    expect(download).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/releases/tag/v2.1.0");
    expect(screen.queryByRole("button", { name: "updates.updateInApp" })).toBeNull();
  });

  it("hands a reader with another native host over to the app's own update flow", async () => {
    state.native = { available: true, runAction: vi.fn(), settings: { updateStage: "available" } };
    const closeUpdates = vi.fn();
    renderDialog({ closeUpdates });

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.updateInApp" }));

    expect(state.native.runAction).toHaveBeenCalledWith("checkForUpdates");
    expect(closeUpdates).toHaveBeenCalledTimes(1);
  });

  it("keeps the action on view while GitHub is asked again", () => {
    renderDialog({ loading: true });
    expect(screen.getByRole("link", { name: "updates.download" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "updates.checkAgain" })).toBeDisabled();
  });

  it("links to every release of the build's repository", () => {
    renderDialog();
    const all = screen.getByRole("link", { name: "updates.allReleases" });
    expect(all).toHaveAttribute("href", expect.stringMatching(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases$/));
    expect(all).toHaveAttribute("target", "_blank");
  });
});

// A Windows tray that reports its stages: the package is fetched in the
// background and the app restarts into it when the reader says so.
describe("UpdatesDialog with the Windows app's own download", () => {
  beforeEach(() => {
    state.windows = true;
  });

  it("starts the download and stays open to show it", async () => {
    const runAction = vi.fn();
    const closeUpdates = vi.fn();
    state.native = { available: true, runAction, settings: { updateStage: "available" } };
    renderDialog({ closeUpdates });

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.downloadUpdate" }));

    expect(runAction).toHaveBeenCalledWith("downloadUpdate");
    expect(closeUpdates).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "updates.download" })).toBeNull();
  });

  it("shows how far the download is", () => {
    state.native = { available: true, runAction: vi.fn(), settings: { updateStage: "downloading", updateProgress: 37 } };
    renderDialog();

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "37");
    expect(dialog()).toHaveTextContent('updates.downloadingPercent:{"percent":37}');
    expect(screen.queryByRole("button", { name: "updates.downloadUpdate" })).toBeNull();
  });

  it("offers a refresh and the actual size for a verified dashboard package", async () => {
    const runAction = vi.fn();
    state.native = { available: true, runAction, settings: {
      updateStage: "ready", updateHot: true, updateBytes: 5800000, updateFullBytes: 92000000,
    } };
    renderDialog();
    expect(dialog()).toHaveTextContent('updates.smallerPackage:{"size":"5.8","full":"92.0"}');
    expect(screen.queryByRole("button", { name: "updates.restartToUpdate" })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "updates.refreshToUpdate" }));
    expect(runAction).toHaveBeenCalledWith("installUpdate");
  });

  it("offers the restart once the package is verified", async () => {
    const runAction = vi.fn();
    state.native = { available: true, runAction, settings: { updateStage: "ready" } };
    renderDialog();

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.restartToUpdate" }));

    expect(runAction).toHaveBeenCalledWith("installUpdate");
    expect(screen.queryByRole("button", { name: "updates.downloadUpdate" })).toBeNull();
  });

  it("has nothing left to press while it installs", () => {
    state.native = { available: true, runAction: vi.fn(), settings: { updateStage: "installing" } };
    renderDialog();

    expect(dialog()).toHaveTextContent("updates.installingNow");
    expect(screen.queryByRole("button", { name: /updates\.(downloadUpdate|restartToUpdate|updateInApp)/ })).toBeNull();
  });

  it("leaves a tray that reports no stages with the app's own flow", () => {
    state.native = { available: true, runAction: vi.fn(), settings: {} };
    renderDialog();

    expect(screen.getByRole("button", { name: "updates.updateInApp" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "updates.downloadUpdate" })).toBeNull();
  });
});

describe("UpdatesDialog as the history", () => {
  it("says so when the version running is the latest", () => {
    renderDialog(history());
    expect(dialog()).toHaveTextContent("updates.upToDate");
    expect(dialog()).toHaveTextContent("updates.title");
    expect(dialog()).toHaveTextContent('updates.current:{"version":"2.0.0"}');
    expect(dialog()).not.toHaveTextContent("updates.updateTo:");
    expect(dialog()).not.toHaveTextContent("updates.download");
  });

  it("says when the build's repository has no releases, and when the version is unknown", () => {
    renderDialog(history({ releases: [], currentVersion: "" }));
    expect(dialog()).toHaveTextContent('updates.current:{"version":"updates.unknownVersion"}');
    expect(dialog()).toHaveTextContent("updates.noReleases");
    expect(dialog()).not.toHaveTextContent("updates.recent");
  });

  it("shows the notes of the five latest releases, the newest open", () => {
    const releases = ["v2.4.0", "v2.3.0", "v2.2.0", "v2.1.0", "v2.0.0", "v1.9.0"].map((tag) => release(tag));
    renderDialog(history({ releases }));
    // Each release is one entry; the full-notes block inside it is another
    // disclosure, so the entries are found by the attribute they carry.
    expect(names(entries())).toEqual(["v2.4.0", "v2.3.0", "v2.2.0", "v2.1.0", "v2.0.0"].map((tag) => expect.stringContaining(tag)));
    expect(entries()[0]).toHaveAttribute("open");
    expect(entries().slice(1).some((entry) => entry.hasAttribute("open"))).toBe(false);
    expect(dialog()).toHaveTextContent("updates.recent");
    expect(dialog()).not.toHaveTextContent("v1.9.0");
  });

  it("says when a release has no notes", () => {
    renderDialog(history({ releases: [release("v2.0.0", "")] }));
    expect(dialog()).toHaveTextContent("updates.noNotes");
  });

  it("shows the state of the check as it happens", () => {
    const { unmount } = renderDialog(history({ loading: true }));
    expect(dialog()).toHaveTextContent("updates.checking");
    expect(screen.getByRole("button", { name: "updates.checkAgain" })).toBeDisabled();
    unmount();

    renderDialog(history({ failed: true, releases: [] }));
    expect(dialog()).toHaveTextContent("updates.failed");
    expect(dialog()).not.toHaveTextContent("updates.failedCached");
  });

  it("keeps the last answer on view when a check fails, and says that is what it is", () => {
    renderDialog(history({ failed: true }));
    expect(dialog()).toHaveTextContent("updates.failedCached");
    expect(dialog()).toHaveTextContent("updates.recent");
    expect(dialog()).not.toHaveTextContent("updates.upToDate");
  });

  it("closes from its close button", async () => {
    const closeUpdates = vi.fn();
    renderDialog(history({ closeUpdates }));

    await userEvent.setup().click(screen.getByRole("button", { name: "shared.dialog.close" }));

    expect(closeUpdates).toHaveBeenCalledTimes(1);
  });

  it("says when it last checked, and checks again on request", async () => {
    const checkedAt = new Date(2026, 10, 29, 14, 5).getTime();
    const refresh = vi.fn();
    renderDialog(history({ checkedAt, refresh }));

    expect(dialog()).toHaveTextContent('updates.lastChecked:{"time":"2:05 PM"}');

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.checkAgain" }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("has no time to give before the first check", () => {
    renderDialog(history());
    expect(dialog()).toHaveTextContent("updates.neverChecked");
    expect(dialog()).not.toHaveTextContent("updates.lastChecked");
  });
});

// Right after an update: the new version's changes, once.
describe("UpdatesDialog right after an update", () => {
  it("shows the new version over the one before it, its notes alone, and nothing else to do", async () => {
    const closeUpdates = vi.fn();
    const current = release("v2.1.0", BILINGUAL);
    renderDialog(history({ currentVersion: "2.1.0", fresh: { from: "2.0.0", release: current }, closeUpdates }));

    expect(dialog()).toHaveTextContent('updates.updatedTo:{"version":"2.1.0"}');
    expect(dialog()).toHaveTextContent('updates.updatedFrom:{"version":"2.0.0"}');
    expect(names(entries())).toEqual([expect.stringContaining("v2.1.0")]);
    expect(entries()).toHaveLength(1);
    expect(dialog()).not.toHaveTextContent("updates.recent");
    expect(dialog()).not.toHaveTextContent("updates.checkAgain");

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.gotIt" }));

    expect(closeUpdates).toHaveBeenCalledTimes(1);
  });

  it("can be turned off from the sheet itself, and stays off", async () => {
    const closeUpdates = vi.fn();
    const setPreference = vi.fn();
    const current = release("v2.1.0", BILINGUAL);
    renderDialog(history({
      currentVersion: "2.1.0",
      fresh: { from: "2.0.0", release: current },
      closeUpdates,
      preferences: { whatsNew: true, set: setPreference },
    }));

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "updates.fresh.dontShow" }));

    expect(setPreference).toHaveBeenCalledWith("whatsNew", false);
    expect(closeUpdates).toHaveBeenCalledTimes(1);
  });

  it("keeps the two ways out still under the notes, one at each end", () => {
    const current = release("v2.1.0", BILINGUAL);
    renderDialog(history({ currentVersion: "2.1.0", fresh: { from: "2.0.0", release: current }, closeUpdates: vi.fn() }));

    const left = screen.getByRole("button", { name: "updates.fresh.dontShow" });
    const right = screen.getByRole("button", { name: "updates.gotIt" });
    const bar = right.parentElement;
    expect(bar).toHaveClass("justify-between");
    expect(bar.firstElementChild).toBe(left);
    expect(bar.lastElementChild).toBe(right);
    // Under the notes, not above them.
    const notes = entries();
    expect(notes[notes.length - 1].compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialog().querySelector('[role="dialog"], [data-base-ui-dialog-popup], .overflow-y-auto')?.parentElement).toHaveClass("flex-col");
  });

  it("leaves the preference alone when it is only closed", async () => {
    const setPreference = vi.fn();
    const current = release("v2.1.0", BILINGUAL);
    renderDialog(history({
      currentVersion: "2.1.0",
      fresh: { from: "2.0.0", release: current },
      closeUpdates: vi.fn(),
      preferences: { whatsNew: true, set: setPreference },
    }));

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.gotIt" }));

    expect(setPreference).not.toHaveBeenCalled();
  });
});

describe("UpdatesDialog in the Windows app", () => {
  beforeEach(() => {
    state.windows = true;
  });

  it("closes from its close button and from the backdrop", async () => {
    const user = userEvent.setup();
    const closeUpdates = vi.fn();
    const { unmount } = renderDialog(history({ closeUpdates }));

    await user.click(screen.getByRole("button", { name: "shared.dialog.close" }));
    expect(closeUpdates).toHaveBeenCalledTimes(1);
    unmount();

    const closeAgain = vi.fn();
    renderDialog(history({ closeUpdates: closeAgain }));
    dialog().previousElementSibling.click();
    expect(closeAgain).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape, before the page behind it hears the key", async () => {
    const closeUpdates = vi.fn();
    const { container } = renderDialog(history({ closeUpdates }));
    const heard = vi.fn();
    container.ownerDocument.addEventListener("keydown", heard);

    await userEvent.setup().keyboard("{Escape}");

    expect(closeUpdates).toHaveBeenCalledTimes(1);
    expect(heard).not.toHaveBeenCalled();
  });
});
