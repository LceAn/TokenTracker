import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeWriteClipboardImage } from "../../../lib/safe-browser";
import { blobToPngDataUrl, downloadBlobAsFile } from "../../share/capture-share-card";
import { copyShareImageToClipboard, saveShareImageToDownloads } from "../../share/native-save";
import { renderAchievementsPoster } from "./achievements-poster";
import AchievementsShareDialog from "./AchievementsShareDialog";

const native = vi.hoisted(() => ({ embed: false, windows: false }));

const LABELS = vi.hoisted(() => ({
  "achievements.share.title": "Achievements share image",
  "achievements.share.note": "The image carries your name and this site's address.",
  "achievements.share.note_anon": "The image carries this site's address.",
  "achievements.share.note_plain": "The image carries the badges only: no name and no address.",
  "achievements.share.working": "Making the image…",
  "achievements.share.failed": "The image could not be made.",
  "achievements.share.retry": "Try again",
  "achievements.share.download": "Download image",
  "achievements.share.copy": "Copy image",
  "achievements.modal.close": "Close",
  "share.toast.copied": "Image copied to clipboard",
  "share.toast.downloaded": "Image saved",
  "share.toast.failed": "Couldn't generate image",
}));

vi.mock("../../../lib/copy", () => ({ copy: (key) => LABELS[key] || key }));
vi.mock("../../../lib/native-bridge.js", () => ({
  isNativeEmbed: () => native.embed,
  isNativeWindowsApp: () => native.windows,
}));
vi.mock("../../../lib/safe-browser", () => ({ safeWriteClipboardImage: vi.fn(async () => true) }));
vi.mock("../../share/capture-share-card", () => ({
  downloadBlobAsFile: vi.fn(() => true),
  blobToPngDataUrl: vi.fn(async () => "data:image/png;base64,AAAA"),
}));
vi.mock("../../share/native-save", () => ({
  copyShareImageToClipboard: vi.fn(async () => ({ ok: true })),
  saveShareImageToDownloads: vi.fn(async () => ({ ok: true })),
}));
vi.mock("./achievements-poster", () => ({ renderAchievementsPoster: vi.fn() }));

const DATA = {
  name: "Ada",
  site: "board.example",
  badges: [{ id: "streak", tier: 2 }],
  total: 16,
  // The dialog does not read the colours; the picture is drawn before it shows one.
  colours: {},
  date: "Dec 20, 2026",
};

// What making the picture gives back: the file, once it is drawn.
let blob;
function made() {
  blob = new Blob(["png"], { type: "image/png" });
  return Promise.resolve(blob);
}

// In a browser the dialog is portaled to the body; in the Windows app it stays
// in the page. Both are looked for in the document.
function open(props = {}) {
  const onClose = vi.fn();
  const view = render(<AchievementsShareDialog open data={DATA} onClose={onClose} {...props} />);
  return { view, onClose };
}

const copyButton = () => screen.getByText("Copy image").closest("button");
const downloadButton = () => screen.getByText("Download image").closest("button");
const frame = () => document.querySelector("[data-achievements-share-view]");
// The page's own canvas, which the picture is drawn on.
const shown = () => frame()?.querySelector("canvas") ?? null;
const isShown = () => Boolean(shown()) && !shown().classList.contains("hidden");
const said = () => document.querySelector("[data-achievements-share-said]");

async function opened(props) {
  const rendered = open(props);
  await waitFor(() => expect(frame()?.dataset.picture).toBe("ready"));
  return rendered;
}

describe("AchievementsShareDialog (this fork)", () => {
  beforeEach(() => {
    native.embed = false;
    native.windows = false;
    vi.mocked(renderAchievementsPoster).mockReset();
    vi.mocked(safeWriteClipboardImage).mockReset();
    vi.mocked(safeWriteClipboardImage).mockResolvedValue(true);
    vi.mocked(downloadBlobAsFile).mockClear();
    vi.mocked(blobToPngDataUrl).mockClear();
    vi.mocked(copyShareImageToClipboard).mockClear();
    vi.mocked(saveShareImageToDownloads).mockClear();
  });

  afterEach(() => vi.useRealTimers());

  it("says it is working, with nothing to press and nothing shown, until the picture is made", async () => {
    let finish;
    vi.mocked(renderAchievementsPoster).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    open();
    expect(screen.getByText("Making the image…")).toBeTruthy();
    expect(copyButton().disabled).toBe(true);
    expect(downloadButton().disabled).toBe(true);
    expect(isShown()).toBe(false);
    await act(async () => { finish(new Blob(["png"])); });
    await waitFor(() => expect(copyButton().disabled).toBe(false));
    expect(screen.queryByText("Making the image…")).toBeNull();
    expect(isShown()).toBe(true);
  });

  it("shows the picture that was made, under a note of what it carries", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    expect(frame().dataset.picture).toBe("ready");
    expect(shown().getAttribute("role")).toBe("img");
    expect(shown().getAttribute("aria-label")).toBe("Achievements share image");
    expect(downloadButton().disabled).toBe(false);
    // drawn on the canvas the page shows, from what the page made of the badges
    const [canvas, data] = vi.mocked(renderAchievementsPoster).mock.calls[0];
    expect(canvas).toBe(shown());
    expect(data).toBe(DATA);
  });

  it("notes only the site when the picture carries no name", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened({ data: { ...DATA, name: "" } });
    expect(screen.getByText("The image carries this site's address.")).toBeTruthy();
    expect(screen.queryByText("The image carries your name and this site's address.")).toBeNull();
  });

  it("says the picture carries neither when it names no site", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened({ data: { ...DATA, site: "" } });
    expect(screen.getByText("The image carries the badges only: no name and no address.")).toBeTruthy();
  });

  it("copies the picture through the browser's clipboard, and says so", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    fireEvent.click(copyButton());
    await waitFor(() => expect(said().textContent).toBe("Image copied to clipboard"));
    expect(vi.mocked(safeWriteClipboardImage).mock.calls[0][0]).toBe(blob);
    expect(copyShareImageToClipboard).not.toHaveBeenCalled();
    expect(said().dataset.achievementsShareSaid).toBe("success");
  });

  it("says when the clipboard refused it", async () => {
    vi.mocked(safeWriteClipboardImage).mockResolvedValue(false);
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    fireEvent.click(copyButton());
    await waitFor(() => expect(said().textContent).toBe("Couldn't generate image"));
    expect(said().dataset.achievementsShareSaid).toBe("error");
  });

  it("saves the picture as a file through the browser, and says so", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    fireEvent.click(downloadButton());
    await waitFor(() => expect(said().textContent).toBe("Image saved"));
    expect(downloadBlobAsFile).toHaveBeenCalledWith(blob, expect.stringMatching(/^tokentracker-achievements-\d+\.png$/));
    expect(saveShareImageToDownloads).not.toHaveBeenCalled();
  });

  it("hands the picture to the app on macOS, where a blob address would leave the dashboard", async () => {
    native.embed = true;
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    fireEvent.click(copyButton());
    await waitFor(() => expect(said().textContent).toBe("Image copied to clipboard"));
    expect(blobToPngDataUrl).toHaveBeenCalledWith(blob);
    expect(copyShareImageToClipboard).toHaveBeenCalledWith("data:image/png;base64,AAAA");
    expect(safeWriteClipboardImage).not.toHaveBeenCalled();

    await waitFor(() => expect(downloadButton().disabled).toBe(false));
    fireEvent.click(downloadButton());
    await waitFor(() => expect(said().textContent).toBe("Image saved"));
    expect(saveShareImageToDownloads).toHaveBeenCalledWith("data:image/png;base64,AAAA", expect.stringMatching(/\.png$/));
    expect(downloadBlobAsFile).not.toHaveBeenCalled();
  });

  it("keeps both buttons to one press at a time", async () => {
    let finishCopy;
    vi.mocked(safeWriteClipboardImage).mockReturnValue(new Promise((resolve) => { finishCopy = resolve; }));
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    fireEvent.click(copyButton());
    expect(copyButton().disabled).toBe(true);
    expect(downloadButton().disabled).toBe(true);
    fireEvent.click(downloadButton());
    expect(downloadBlobAsFile).not.toHaveBeenCalled();
    await act(async () => { finishCopy(true); });
    await waitFor(() => expect(downloadButton().disabled).toBe(false));
  });

  it("says the picture could not be made, and makes it again when asked", async () => {
    vi.mocked(renderAchievementsPoster).mockRejectedValueOnce(new Error("no canvas"));
    open();
    await waitFor(() => expect(screen.getByText("The image could not be made.")).toBeTruthy());
    expect(isShown()).toBe(false);
    expect(copyButton().disabled).toBe(true);
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(isShown()).toBe(true));
    expect(renderAchievementsPoster).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("The image could not be made.")).toBeNull();
  });

  it("takes back what it said of a save after a moment", async () => {
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    await opened();
    vi.useFakeTimers();
    fireEvent.click(downloadButton());
    expect(said()?.textContent).toBe("Image saved");
    await act(async () => { vi.advanceTimersByTime(2800); });
    // Nothing is said any more, and the line that said it carries no mark.
    expect(said()).toBeNull();
  });

  it("is drawn inline in the Windows app, where Escape closes it", async () => {
    native.windows = true;
    vi.mocked(renderAchievementsPoster).mockImplementation(() => made());
    const { view, onClose } = await opened();
    expect(view.container.contains(shown())).toBe(true);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is not there while closed", () => {
    const { container } = render(<AchievementsShareDialog open={false} data={DATA} onClose={vi.fn()} />);
    expect(container.querySelector("[data-achievements-share-view]")).toBeNull();
    expect(renderAchievementsPoster).not.toHaveBeenCalled();
  });
});
