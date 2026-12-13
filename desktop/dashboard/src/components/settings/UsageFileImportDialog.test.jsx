import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCopyLocale } from "../../lib/copy";
import { OfficialImportError } from "../../lib/official-import";
import { UsageFileImportDialog } from "./UsageFileImportDialog.jsx";

// Reading the file and bringing it over are the library's story, covered by
// its own tests; what is asked of it, and what is then said, is the window's.
const backend = vi.hoisted(() => ({ plan: vi.fn(), bring: vi.fn() }));
vi.mock("../../lib/usage-file-import", () => ({
  USAGE_FILE_MAX_BYTES: 5 * 1024 * 1024, planUsageFileText: backend.plan, importUsageFile: backend.bring,
}));
// The window asks the session accessor directly here; the retry wrapper is
// covered by auth-token's own tests.
vi.mock("../../lib/auth-token", async () => ({
  ...(await vi.importActual("../../lib/auth-token")),
  resolveAuthAccessTokenWithRetry: async ({ getAccessToken }) => getAccessToken(),
}));

const SESSION = "session-token-on-this-instance";
const TITLE = "Import from a file";
const MACHINE = { id: "9f2c7a1e5b3d4c6e", name: "DESKTOP-OLD", platform: "win32" };
const FILE_TEXT = JSON.stringify({ schema: "tokentracker.local-usage.v1", scope: "device-history", machine: MACHINE, sequence: 7, exported_at: "2026-12-10T08:00:00.000Z", rows: [] });
const WHOLE = { rows: 40, days: 12, tokens: 250, from: "2026-01-02", to: "2026-12-10" };

// What the library says a file will bring, as its plan has it.
const plan = (extra = {}) => ({
  mode: "whole", own: false, machine: MACHINE, exportedAt: "2026-12-10T08:00:00.000Z", rows: [{ hour_start: "2026-01-02T10:00:00.000Z" }], skipped: 0,
  whole: WHOLE, brought: WHOLE, leftOut: null, ...extra,
});
const BROUGHT = { deviceId: "record-1", batches: 1, ...WHOLE };

const click = (target) => act(async () => { await userEvent.click(target); });

// A file as the chooser hands it over.
const fileOf = (text = FILE_TEXT, size = text.length) => ({ name: "tokentracker-local-9f2c.json", size, text: async () => text });

function mount({ onOpenChange = vi.fn() } = {}) {
  return render(<UsageFileImportDialog open onOpenChange={onOpenChange} getAccessToken={async () => SESSION} />);
}

// From the first page to what the file will bring, the way a reader gets there.
async function choose(file = fileOf()) {
  mount();
  const first = await screen.findByRole("dialog", { name: TITLE });
  fireEvent.change(within(first).getByLabelText("Choose file"), { target: { files: [file] } });
  return screen.findByRole("dialog", { name: TITLE });
}

describe("UsageFileImportDialog", () => {
  beforeEach(() => {
    setCopyLocale("en");
    backend.plan.mockReset().mockResolvedValue(plan());
    backend.bring.mockReset().mockResolvedValue(BROUGHT);
  });

  afterEach(cleanup);

  it("says where the file comes from, then what it holds and what will come over, and brings it over as one record", async () => {
    const dialog = await choose();
    expect(backend.plan).toHaveBeenCalledWith(FILE_TEXT);

    expect(within(dialog).getByText("DESKTOP-OLD · win32")).toBeInTheDocument();
    // When it was saved is written in the interface's language, whatever the computer's.
    expect(within(dialog).getByText(/^Saved .+2026/)).toBeInTheDocument();
    expect(within(dialog).getByText("250 tokens, 2026-01-02 to 2026-12-10")).toBeInTheDocument();
    expect(within(dialog).getByText(
      /All of it comes over, as one record named “DESKTOP-OLD · from a file”\. If the computer it came from uploads here with this app as well, the same usage is on this server twice: merge the two records on the Tokens page after bringing it over\./,
    )).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).toBeNull();

    await click(within(dialog).getByRole("button", { name: "Bring over 250" }));
    await waitFor(() => expect(backend.bring).toHaveBeenCalledTimes(1));
    const asked = backend.bring.mock.calls[0][0];
    expect(asked.accessToken).toBe(SESSION);
    expect(asked.plan).toEqual(plan());
    expect(asked.deviceName).toBe("DESKTOP-OLD · from a file");
    expect(asked.uploadId).toMatch(/^[0-9a-f-]{36}$/);
    expect(asked.signal).toBeInstanceOf(AbortSignal);

    const done = await screen.findByRole("dialog", { name: "Brought over" });
    expect(within(done).getByText(
      /250 tokens, 2026-01-02 to 2026-12-10, are here now, as one record\. To see them, open the Tokens page and set the data scope to Account-wide; when Account-wide is not among the choices, turn on Cloud sync under Settings → Cloud first\. A later export from the same machine, brought over again, only adds what was missing and counts nothing twice\./,
    )).toBeInTheDocument();
  });

  it("says the first page in the words the interface has for the button that saves such a file", async () => {
    mount();
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(within(dialog).getByText(
      /Choose a file a desktop app saved with “Export this device” \(Settings → Data in this app\)\. It holds the usage of one machine, hour by hour; once it is here, it is that machine's own record on this server\. The file is read on this device, and nothing but usage is sent to this server\./,
    )).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Choose file" })).toBeEnabled();
  });

  it("says, of this computer's own export, that only the days it no longer has come over", async () => {
    const lacking = { rows: 9, days: 4, tokens: 120, from: "2026-09-02", to: "2026-12-01" };
    backend.plan.mockResolvedValue(plan({ mode: "missing-days", own: true, skipped: 3, brought: lacking, leftOut: { days: 8, tokens: 130 } }));
    const dialog = await choose();

    // The file as a whole first, then what of it comes over.
    expect(within(dialog).getByText("250 tokens, 2026-01-02 to 2026-12-10")).toBeInTheDocument();
    expect(within(dialog).getByText(
      /This is this computer's own export\. This app already counts the usage still on this computer, so only the days it no longer has come over: 120 tokens, 2026-09-02 to 2026-12-01\./,
    )).toBeInTheDocument();
    expect(within(dialog).getByText("Rows of the file that could not be read, and so are left out: 3.")).toBeInTheDocument();
    // Nothing is on the server twice here, so nothing is said of merging.
    expect(within(dialog).queryByText(/merge the two records/)).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Bring over 120" })).toBeEnabled();
  });

  it("has nothing to bring over when this computer's history still has every day of its own export", async () => {
    backend.plan.mockResolvedValue(plan({ mode: "nothing", own: true, rows: [], brought: { rows: 0, days: 0, tokens: 0, from: "", to: "" } }));
    const onOpenChange = vi.fn();
    mount({ onOpenChange });
    const first = await screen.findByRole("dialog", { name: TITLE });
    fireEvent.change(within(first).getByLabelText("Choose file"), { target: { files: [fileOf()] } });

    expect(await within(first).findByText(/This is this computer's own export, and its history here still has every day in it\. There is nothing to bring over\./)).toBeInTheDocument();
    expect(within(first).queryByRole("button", { name: /^Bring over / })).toBeNull();
    expect(backend.bring).not.toHaveBeenCalled();

    await click(within(first).getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // What the file held goes with it: the window is back at its first page.
    expect(await within(first).findByRole("button", { name: "Choose file" })).toBeInTheDocument();
    expect(within(first).queryByText(/There is nothing to bring over/)).toBeNull();
  });

  it("says when this computer's own history could not be read, and that all of its export comes over then", async () => {
    backend.plan.mockResolvedValue(plan({ own: true }));
    const dialog = await choose();

    expect(within(dialog).getByText(
      /This is this computer's own export, but this computer's own history cannot be read right now, so all of it comes over\. Once that history is uploaded, the same usage is on this server twice: merge the two records on the Tokens page then\./,
    )).toBeInTheDocument();
    expect(within(dialog).queryByText(/^All of it comes over/)).toBeNull();
  });

  it("refuses a file that is not such a file, or holds no usage, and one too large to read", async () => {
    backend.plan.mockRejectedValue(new OfficialImportError("import_file_invalid"));
    let dialog = await choose();
    expect((await within(dialog).findByRole("alert")).textContent).toBe("This is not a file a desktop app saved with “Export this device”, or it is damaged.");
    expect(within(dialog).getByRole("button", { name: "Choose file" })).toBeEnabled();

    cleanup();
    backend.plan.mockRejectedValue(new OfficialImportError("import_file_empty"));
    dialog = await choose();
    expect((await within(dialog).findByRole("alert")).textContent).toBe("The file holds no usage.");

    cleanup();
    backend.plan.mockClear();
    dialog = await choose(fileOf(FILE_TEXT, 5 * 1024 * 1024 + 1));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("The file is larger than 5 MB.");
    expect(backend.plan).not.toHaveBeenCalled();
  });

  it("says a refusal of this server in its words, and leaves the same file to be brought over again", async () => {
    backend.bring.mockRejectedValue(new OfficialImportError("import_instance_rejected", 500));
    const dialog = await choose();
    await click(within(dialog).getByRole("button", { name: "Bring over 250" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("This server refused the upload.");

    backend.bring.mockResolvedValue(BROUGHT);
    await click(within(dialog).getByRole("button", { name: "Bring over 250" }));
    await screen.findByRole("dialog", { name: "Brought over" });
    expect(backend.bring).toHaveBeenCalledTimes(2);
  });

  it("can be stopped while it brings the file over, and says that what came over stays", async () => {
    backend.bring.mockImplementation(({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new OfficialImportError("import_cancelled", 409)));
    }));
    const dialog = await choose();
    await click(within(dialog).getByRole("button", { name: "Bring over 250" }));
    await click(await within(dialog).findByRole("button", { name: "Stop" }));

    expect((await within(dialog).findByRole("alert")).textContent).toBe("Stopped. What was already brought over stays; bringing it over again completes it.");
    expect(within(dialog).getByRole("button", { name: "Bring over 250" })).toBeEnabled();
  });
});
