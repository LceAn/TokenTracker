import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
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
  currentVersion: "2.0.0",
  closeUpdates: vi.fn(),
  refresh: vi.fn(),
  ...extra,
});

function renderDialog(extra) {
  return render(<UpdatesDialog updates={answers(extra)} />);
}

const dialog = () => screen.getByRole("dialog");
const names = (elements) => elements.map((element) => element.textContent);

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

  it("names the version running and the release that is newer", () => {
    renderDialog();
    expect(dialog()).toHaveTextContent("updates.current:{\"version\":\"2.0.0\"}");
    expect(dialog()).toHaveTextContent("updates.available:{\"version\":\"v2.1.0\"}");
    expect(dialog()).toHaveTextContent("updates.availableHint");
  });

  it("says so when the version running is the latest", () => {
    renderDialog({ update: null });
    expect(dialog()).toHaveTextContent("updates.upToDate");
    expect(dialog()).not.toHaveTextContent("updates.available:");
  });

  it("says when the build's repository has no releases, and when the version is unknown", () => {
    renderDialog({ update: null, releases: [], currentVersion: "" });
    expect(dialog()).toHaveTextContent("updates.current:{\"version\":\"updates.unknownVersion\"}");
    expect(dialog()).toHaveTextContent("updates.noReleases");
    expect(dialog()).not.toHaveTextContent("updates.recent");
  });

  it("leads a reader without the native updater to the release page", () => {
    renderDialog();
    const download = screen.getByRole("link", { name: "updates.download" });
    expect(download).toHaveAttribute("href", "https://github.com/LceAn/TokenTracker/releases/tag/v2.1.0");
    expect(screen.queryByRole("button", { name: "updates.updateInApp" })).toBeNull();
  });

  it("hands a reader with the native updater over to the app's own update flow", async () => {
    state.native = { available: true, runAction: vi.fn() };
    const closeUpdates = vi.fn();
    renderDialog({ closeUpdates });

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.updateInApp" }));

    expect(state.native.runAction).toHaveBeenCalledWith("checkForUpdates");
    expect(closeUpdates).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link", { name: "updates.download" })).toBeNull();
  });

  it("closes from its close button", async () => {
    const closeUpdates = vi.fn();
    renderDialog({ closeUpdates });

    await userEvent.setup().click(screen.getByRole("button", { name: "shared.dialog.close" }));

    expect(closeUpdates).toHaveBeenCalledTimes(1);
  });

  it("shows the notes of the five latest releases, the newest open", () => {
    const releases = ["v2.4.0", "v2.3.0", "v2.2.0", "v2.1.0", "v2.0.0", "v1.9.0"].map((tag) => release(tag));
    renderDialog({ releases, update: releases[0] });
    // Each release is one entry; the full-notes block inside it is another
    // disclosure, so the entries are found by the attribute they carry.
    const entries = [...dialog().querySelectorAll("[data-release]")];
    expect(names(entries)).toEqual(["v2.4.0", "v2.3.0", "v2.2.0", "v2.1.0", "v2.0.0"].map((tag) => expect.stringContaining(tag)));
    expect(entries[0]).toHaveAttribute("open");
    expect(entries.slice(1).some((entry) => entry.hasAttribute("open"))).toBe(false);
    expect(dialog()).not.toHaveTextContent("v1.9.0");
  });

  it("says when a release has no notes", () => {
    renderDialog({ releases: [release("v2.0.0", "")], update: null });
    expect(dialog()).toHaveTextContent("updates.noNotes");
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

  it("shows the state of the check as it happens", () => {
    const { unmount } = renderDialog({ loading: true });
    expect(dialog()).toHaveTextContent("updates.checking");
    expect(screen.getByRole("button", { name: "updates.checkAgain" })).toBeDisabled();
    unmount();

    renderDialog({ failed: true, releases: [], update: null });
    expect(dialog()).toHaveTextContent("updates.failed");
    expect(dialog()).not.toHaveTextContent("updates.failedCached");
  });

  it("keeps the last answer on view when a check fails, and says that is what it is", () => {
    renderDialog({ failed: true, update: null });
    expect(dialog()).toHaveTextContent("updates.failedCached");
    expect(dialog()).toHaveTextContent("updates.recent");
    expect(dialog()).not.toHaveTextContent("updates.upToDate");
  });

  it("says when it last checked, and checks again on request", async () => {
    const checkedAt = new Date(2026, 10, 29, 14, 5).getTime();
    const refresh = vi.fn();
    renderDialog({ checkedAt, update: null, refresh });

    expect(dialog()).toHaveTextContent('updates.lastChecked:{"time":"2:05 PM"}');

    await userEvent.setup().click(screen.getByRole("button", { name: "updates.checkAgain" }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("has no time to give before the first check", () => {
    renderDialog({ update: null });
    expect(dialog()).toHaveTextContent("updates.neverChecked");
    expect(dialog()).not.toHaveTextContent("updates.lastChecked");
  });

  it("links to every release of the build's repository", () => {
    renderDialog();
    const all = screen.getByRole("link", { name: "updates.allReleases" });
    expect(all).toHaveAttribute("href", expect.stringMatching(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases$/));
    expect(all).toHaveAttribute("target", "_blank");
  });
});

describe("UpdatesDialog in the Windows app", () => {
  beforeEach(() => {
    state.windows = true;
  });

  it("closes from its close button and from the backdrop", async () => {
    const user = userEvent.setup();
    const closeUpdates = vi.fn();
    const { unmount } = renderDialog({ closeUpdates });

    await user.click(screen.getByRole("button", { name: "shared.dialog.close" }));
    expect(closeUpdates).toHaveBeenCalledTimes(1);
    unmount();

    const closeAgain = vi.fn();
    renderDialog({ closeUpdates: closeAgain });
    dialog().previousElementSibling.click();
    expect(closeAgain).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape, before the page behind it hears the key", async () => {
    const closeUpdates = vi.fn();
    const { container } = renderDialog({ closeUpdates });
    const heard = vi.fn();
    container.ownerDocument.addEventListener("keydown", heard);

    await userEvent.setup().keyboard("{Escape}");

    expect(closeUpdates).toHaveBeenCalledTimes(1);
    expect(heard).not.toHaveBeenCalled();
  });
});
