import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCopyLocale } from "../../lib/copy";
import { OfficialImportDialog } from "./OfficialImportDialog.jsx";

const backend = vi.hoisted(() => ({ signin: vi.fn(), here: vi.fn(), there: vi.fn(), bring: vi.fn() }));
vi.mock("../../lib/official-signin", () => ({ signInToOfficial: backend.signin }));
vi.mock("../../lib/official-import", () => ({
  IMPORT_PLATFORM: "import", importOfficialDevice: backend.bring, listInstanceDevices: backend.here, listOfficialDevices: backend.there,
}));
// The dialog asks the session accessor directly here; the retry wrapper is
// covered by auth-token's own tests.
vi.mock("../../lib/auth-token", async () => ({
  ...(await vi.importActual("../../lib/auth-token")),
  resolveAuthAccessTokenWithRetry: async ({ getAccessToken }) => getAccessToken(),
}));

const SESSION = "session-token-on-this-instance";
const TOKEN = "official-access-token";
const TITLE = "Import from the official cloud";
const LIST = "Choose what to bring over";
const device = (id, name, totalTokens, platform = "win") => ({ id, name, platform, createdAt: "2026-11-13T00:00:00.000Z", totalTokens });

// Two machines that are only on the official cloud, one that uploads here
// already, one with nothing in the span, and one that was brought over before.
const OFFICIAL = {
  from: "2024-12-13", to: "2026-12-12",
  devices: [
    device("11111111-1111-4111-8111-111111111111", "Win-1080Ti", 12_345),
    device("22222222-2222-4222-8222-222222222222", "MacBook", 500),
    device("33333333-3333-4333-8333-333333333333", "E5-1080TI", 9_000),
    device("44444444-4444-4444-8444-444444444444", "Old laptop", 0),
    device("55555555-5555-4555-8555-555555555555", "Server", 700, "linux"),
  ],
};
const HERE = [
  { id: "a", name: "E5-1080TI", platform: "Win32" },
  { id: "b", name: "Official cloud · Server", platform: "import" },
];
const BROUGHT = { deviceId: "record-1", rows: 30, tokens: 12_345, days: 12, from: "2025-01-02", to: "2026-12-10", batches: 1 };

const click = (target) => act(async () => { await userEvent.click(target); });
const type = (target, text) => act(async () => { await userEvent.type(target, text); });

function mount({ onOpenChange = vi.fn(), onFromFile } = {}) {
  return render(<OfficialImportDialog open onOpenChange={onOpenChange} getAccessToken={async () => SESSION} onFromFile={onFromFile} />);
}

// From the sign-in form to the list of devices, the way a reader gets there.
async function choose(options) {
  mount(options);
  const first = await screen.findByRole("dialog", { name: TITLE });
  await type(within(first).getByLabelText("Email"), "ada@example.com");
  await type(within(first).getByLabelText("Password"), "a-password");
  await click(within(first).getByRole("button", { name: "Continue" }));
  return screen.findByRole("dialog", { name: LIST });
}

describe("OfficialImportDialog", () => {
  beforeEach(() => {
    setCopyLocale("en");
    backend.signin.mockReset().mockResolvedValue({ token: TOKEN, user: { id: "official-ada", email: "ada@example.com" } });
    backend.here.mockReset().mockResolvedValue(HERE);
    backend.there.mockReset().mockResolvedValue(OFFICIAL);
    backend.bring.mockReset().mockResolvedValue(BROUGHT);
  });

  afterEach(cleanup);

  it("asks for the official cloud's account, and says where the password and the token go", async () => {
    mount();
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(within(dialog).getByText(/Sign in to the official cloud once\. The password goes to the official sign-in only/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Import \(/ })).toBeNull();
  });

  it("signs in with what was typed, then lists the official cloud's devices", async () => {
    const dialog = await choose();

    expect(backend.signin).toHaveBeenCalledWith({ email: "ada@example.com", password: "a-password" });
    // Both were asked: the official cloud for its devices, this instance for what is here already.
    expect(backend.there).toHaveBeenCalledWith(TOKEN);
    expect(backend.here).toHaveBeenCalledWith(SESSION);
    // The password did not stay in the form.
    expect(screen.queryByLabelText("Password")).toBeNull();

    expect(within(dialog).getByText(/The official cloud keeps 2024-12-13 to 2026-12-12\./)).toBeInTheDocument();
    expect(within(dialog).getByText("Win-1080Ti")).toBeInTheDocument();
    // The date is written in the interface's language, whatever the computer's.
    expect(within(dialog).getAllByText(/^win · Registered on /)).toHaveLength(4);
    expect(within(dialog).getByText("linux · Registered on Nov 13, 2026")).toBeInTheDocument();
    expect(within(dialog).getAllByText(/tokens in that time/)).toHaveLength(4);
    expect(within(dialog).getByText("No usage in that time")).toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Devices on the official cloud" })).toBeInTheDocument();

    // A machine that uploads here already is left out and marked; one brought
    // over before is marked and picked again, for the days since.
    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes.map((box) => [box.closest("label").textContent.includes("E5-1080TI"), box.checked, box.disabled])).toEqual([
      [false, true, false], [false, true, false], [true, false, false], [false, false, true], [false, true, false],
    ]);
    expect(within(dialog).getByText("Uploads here already")).toBeInTheDocument();
    expect(within(dialog).getByText("Brought over before")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Import (3)" })).toBeEnabled();
  });

  it("checks an email address before asking the official cloud", async () => {
    mount();
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    await type(within(dialog).getByLabelText("Email"), "not-an-address");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Continue" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("Enter a valid email address.");
    expect(backend.signin).not.toHaveBeenCalled();
  });

  it("says when the official cloud account cannot read its history, and lists nothing", async () => {
    backend.there.mockRejectedValue(Object.assign(new Error("import_membership"), { status: 402 }));
    mount();
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    await type(within(dialog).getByLabelText("Email"), "ada@example.com");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent)
      .toBe("This official cloud account cannot read its cloud history at the moment: the official cloud opens it to accounts with a subscription, a trial, or one that ended within the last 30 days."));
    expect(within(dialog).queryByRole("list")).toBeNull();
    // The form is still there, to try another account.
    expect(within(dialog).getByRole("button", { name: "Continue" })).toBeEnabled();
    // The road that needs no history of the official cloud is pointed out —
    // only said, where nothing can be opened in its place.
    expect(within(dialog).getByText(
      /A file the official desktop app saved with “Export this device” does not go through the official cloud: it holds the usage that computer's app had gathered, and it can be brought over from there\./,
    )).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Import from a file…" })).toBeNull();

    // It is said of that refusal alone: not under a mistyped address.
    fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: "not-an-address" } });
    await click(within(dialog).getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toBe("Enter a valid email address."));
    expect(within(dialog).queryByText(/does not go through the official cloud/)).toBeNull();
  });

  it("opens the import from a file in its place where that is offered, and not for every trouble", async () => {
    const onFromFile = vi.fn();
    backend.there.mockRejectedValue(Object.assign(new Error("import_membership"), { status: 402 }));
    mount({ onFromFile });
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    await type(within(dialog).getByLabelText("Email"), "ada@example.com");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Continue" }));
    await click(await within(dialog).findByRole("button", { name: "Import from a file…" }));
    expect(onFromFile).toHaveBeenCalledTimes(1);

    // A sign-in the official cloud threw out, or a cloud that is only busy:
    // neither is a matter of the road.
    for (const trouble of ["import_rejected", "official_rate_limited"]) {
      cleanup();
      backend.signin.mockRejectedValue(new Error(trouble));
      backend.there.mockRejectedValue(new Error(trouble));
      mount({ onFromFile });
      const again = await screen.findByRole("dialog", { name: TITLE });
      await type(within(again).getByLabelText("Email"), "ada@example.com");
      await type(within(again).getByLabelText("Password"), "a-password");
      await click(within(again).getByRole("button", { name: "Continue" }));
      await waitFor(() => expect(within(again).getByRole("alert").textContent).not.toBe(""));
      expect(within(again).queryByRole("button", { name: "Import from a file…" })).toBeNull();
    }
  });

  it("points to the import from a file as well when the official cloud is out of reach from this computer", async () => {
    const said = "This app could not reach the official cloud from this computer. If the official cloud can be reached from here only through a proxy, check that the system proxy is on, or choose “Manual” under Settings → Network and fill it in, then try again. A file the official desktop app saved with “Export this device” does not go through the official cloud, and can be brought over from there.";
    // At the sign-in itself, where this app's own server asks the official cloud.
    const onFromFile = vi.fn();
    backend.signin.mockRejectedValue(Object.assign(new Error("official_unavailable"), { status: 502 }));
    mount({ onFromFile });
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    await type(within(dialog).getByLabelText("Email"), "ada@example.com");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toBe("The official cloud could not be reached. Nothing has changed."));
    expect(within(dialog).getByText(said)).toBeInTheDocument();
    await click(within(dialog).getByRole("button", { name: "Import from a file…" }));
    expect(onFromFile).toHaveBeenCalledTimes(1);

    // And at the reading that follows the sign-in.
    cleanup();
    backend.signin.mockResolvedValue({ token: TOKEN, user: { id: "official-ada", email: "ada@example.com" } });
    backend.there.mockRejectedValue(new Error("import_unreachable"));
    mount({ onFromFile });
    const again = await screen.findByRole("dialog", { name: TITLE });
    await type(within(again).getByLabelText("Email"), "ada@example.com");
    await type(within(again).getByLabelText("Password"), "a-password");
    await click(within(again).getByRole("button", { name: "Continue" }));
    expect(await within(again).findByText(said)).toBeInTheDocument();
    expect(within(again).getByRole("button", { name: "Import from a file…" })).toBeEnabled();
  });

  it("has nothing to offer when the official cloud holds no usage", async () => {
    backend.there.mockResolvedValue({ from: OFFICIAL.from, to: OFFICIAL.to, devices: [] });
    const dialog = await choose();
    expect(within(dialog).getByText("The official cloud holds no usage to bring over for this account.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Import (0)" })).toBeDisabled();
  });

  it("brings the chosen devices over one after another and says what came", async () => {
    const dialog = await choose();
    // Leave the MacBook out.
    await click(within(dialog).getAllByRole("checkbox")[1]);
    await click(within(dialog).getByRole("button", { name: "Import (2)" }));
    await screen.findByRole("dialog", { name: "Brought over" });

    const calls = backend.bring.mock.calls.map(([params]) => params);
    expect(calls.map((params) => [params.device.name, params.deviceName])).toEqual([
      ["Win-1080Ti", "Official cloud · Win-1080Ti"], ["Server", "Official cloud · Server"],
    ]);
    for (const params of calls) {
      expect(params.officialToken).toBe(TOKEN);
      expect(params.accessToken).toBe(SESSION);
      expect(params.from).toBe("2024-12-13");
      expect(params.to).toBe("2026-12-12");
      expect(params.signal).toBeInstanceOf(AbortSignal);
    }
    // The devices of one run go up under one upload id.
    expect(calls[0].uploadId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(calls[1].uploadId).toBe(calls[0].uploadId);
    expect(screen.getByText(/2 device records came over, .* tokens from 2025-01-02 to 2026-12-10\./)).toBeInTheDocument();
    // Where to look for it, in the words the interface uses there.
    expect(screen.getByText(/open the Tokens page and set the data scope to Account-wide/)).toBeInTheDocument();
    expect(screen.getByText(/turn on Cloud sync under Settings → Cloud first/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    // Nothing runs any more, so there is nothing to stop.
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  });

  it("shows how far it is while it runs, and does not start a second run", async () => {
    let report;
    let finish;
    backend.bring.mockImplementation(({ onProgress }) => new Promise((resolve) => {
      report = () => { onProgress({ phase: "upload", done: 1, total: 2 }); };
      finish = () => resolve(BROUGHT);
    }));
    const dialog = await choose();
    await click(within(dialog).getAllByRole("checkbox")[1]);
    await click(within(dialog).getByRole("button", { name: "Import (2)" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Reading the history of Win-1080Ti…"));
    expect(within(dialog).getByRole("button", { name: "Import (2)" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getAllByRole("checkbox").every((box) => box.disabled)).toBe(true);

    await act(async () => { report(); });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Bringing over Win-1080Ti: part 1 of 2"));
    expect(within(dialog).getByRole("button", { name: "Import (2)" })).toBeDisabled();
    // The first device is done; the second begins, and still nothing else can start.
    await act(async () => { finish(); });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Reading the history of Server…"));
    expect(within(dialog).getByRole("button", { name: "Import (2)" })).toBeDisabled();
    await act(async () => { finish(); });
    await screen.findByRole("dialog", { name: "Brought over" });
    expect(backend.bring).toHaveBeenCalledTimes(2);
  });

  it("stops where the reader says, and says how to go on", async () => {
    backend.bring.mockImplementation(({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("import_cancelled")), { once: true });
    }));
    const dialog = await choose();
    await click(within(dialog).getByRole("button", { name: "Import (3)" }));
    await click(await screen.findByRole("button", { name: "Stop" }));

    await waitFor(() => expect(within(dialog).getByRole("alert").textContent)
      .toBe("Stopped. What was already brought over stays; bringing it over again completes it."));
    // The list is still there, to start again or leave.
    expect(screen.getByRole("dialog", { name: LIST })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Import (3)" })).toBeEnabled();
  });

  it("names a server that refuses, with what had come over before it did", async () => {
    backend.bring.mockImplementation(async ({ device }) => {
      if (device.name === "Server") throw Object.assign(new Error("import_instance_rejected"), { status: 403 });
      return BROUGHT;
    });
    const dialog = await choose();
    await click(within(dialog).getAllByRole("checkbox")[1]);
    await click(within(dialog).getByRole("button", { name: "Import (2)" }));
    const done = await screen.findByRole("dialog", { name: "Brought over" });

    expect(within(done).getByRole("alert").textContent).toBe("This server refused the upload.");
    expect(within(done).getByText(/1 device records? came over/)).toBeInTheDocument();
    expect(backend.bring).toHaveBeenCalledTimes(2);
  });

  it("closes, and opens again at the sign-in", async () => {
    const onOpenChange = vi.fn();
    const getAccessToken = async () => SESSION;
    function view(open) {
      return <OfficialImportDialog open={open} onOpenChange={onOpenChange} getAccessToken={getAccessToken} />;
    }
    const { rerender } = render(view(true));
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    await click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    rerender(view(false));
    await waitFor(() => { expect(screen.queryByRole("dialog")).toBeNull(); });
    rerender(view(true));
    const again = await screen.findByRole("dialog", { name: TITLE });
    expect(within(again).getByRole("button", { name: "Continue" })).toBeInTheDocument();
    expect(within(again).queryByText(/official cloud keeps/)).toBeNull();
  });
});
