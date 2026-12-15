import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCopyLocale } from "../../lib/copy";
import { OfficialAccountCard } from "./OfficialAccountCard.jsx";

const backend = vi.hoisted(() => ({
  get: vi.fn(), bind: vi.fn(), unbind: vi.fn(), signin: vi.fn(), local: vi.fn(() => true), here: vi.fn(), there: vi.fn(),
}));
vi.mock("../../lib/official-link", () => ({
  getOfficialLink: backend.get, bindOfficialAccount: backend.bind, unbindOfficialAccount: backend.unbind,
}));
vi.mock("../../lib/official-signin", () => ({ signInToOfficial: backend.signin }));
vi.mock("../../lib/host-mode", () => ({ isLocalDashboardHost: backend.local }));
// The two clouds the official cloud's import reads are the library's story;
// what the card hands over from one window to the other is the card's.
vi.mock("../../lib/official-import", async () => ({
  ...(await vi.importActual("../../lib/official-import")),
  listInstanceDevices: backend.here, listOfficialDevices: backend.there,
}));
// The card asks the session accessor directly here; the retry wrapper is
// covered by auth-token's own tests.
vi.mock("../../lib/auth-token", async () => ({
  ...(await vi.importActual("../../lib/auth-token")),
  resolveAuthAccessTokenWithRetry: async ({ getAccessToken }) => getAccessToken(),
}));

const SESSION = "session-token-on-this-instance";
const ADA = {
  id: "official-ada", email: "ada@example.com", display_name: "Ada Lovelace", linked_at: "2026-11-20T10:00:00.000Z",
};
const UNBOUND = { linked: false, official: null };
const DIALOG = "Bind your official cloud account";

const click = (target) => act(async () => { await userEvent.click(target); });
const type = (target, text) => act(async () => { await userEvent.type(target, text); });

function mount({ canBind, signedIn = true, getAccessToken = async () => SESSION } = {}) {
  return render(<OfficialAccountCard
    signedIn={signedIn} getAccessToken={getAccessToken} {...(canBind === undefined ? {} : { canBind })} />);
}

async function settled() {
  await waitFor(() => expect(backend.get).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Reading the binding…")).toBeNull());
}

async function openDialog() {
  await click(screen.getByRole("button", { name: "Bind" }));
  return screen.findByRole("dialog", { name: DIALOG });
}

describe("OfficialAccountCard", () => {
  beforeEach(() => {
    setCopyLocale("en");
    backend.get.mockReset().mockResolvedValue(UNBOUND);
    backend.bind.mockReset().mockResolvedValue({ linked: true, official: ADA });
    backend.unbind.mockReset().mockResolvedValue(UNBOUND);
    backend.signin.mockReset().mockResolvedValue({ token: "official-access-token", user: { id: ADA.id, email: ADA.email } });
    backend.here.mockReset().mockResolvedValue([]);
    backend.there.mockReset().mockResolvedValue({ from: "2024-12-13", to: "2026-12-12", devices: [] });
  });

  afterEach(cleanup);

  it("reads the binding and, with none, says what binding is for", async () => {
    mount();
    expect(screen.getByText("Reading the binding…")).toBeInTheDocument();
    await settled();
    expect(backend.get).toHaveBeenCalledWith(SESSION);
    expect(screen.getByText("No official cloud account is bound.")).toBeInTheDocument();
    expect(screen.getByText(/Bind your official cloud account\. Later this server can sync/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bind" })).toBeEnabled();
    // The way this is heading is on the table, and marked as not here yet.
    expect(screen.getByText("Sync to the official cloud")).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
  });

  it("names the bound account and when it was bound", async () => {
    backend.get.mockResolvedValue({ linked: true, official: ADA });
    mount();
    await settled();
    expect(screen.getByText("Bound to ada@example.com")).toBeInTheDocument();
    const hint = screen.getByText(/Bound on .*2026/);
    expect(hint.textContent).toContain("Ada Lovelace");
    expect(screen.getByRole("button", { name: "Unbind" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Bind" })).toBeNull();
  });

  it("asks nothing for a signed-out user, and nothing where no local server can carry the password", async () => {
    mount({ signedIn: false });
    await act(async () => {});
    expect(backend.get).not.toHaveBeenCalled();
    cleanup();

    backend.get.mockResolvedValue(UNBOUND);
    mount({ canBind: false });
    await settled();
    expect(screen.getByRole("button", { name: "Bind" })).toBeDisabled();
    expect(screen.getByText(/Binding is done from the desktop app/)).toBeInTheDocument();
    // On a local dashboard the default is that binding can be done.
    expect(backend.local()).toBe(true);
  });

  it("binds by way of a sign-in made from this computer: only the token it yields reaches the instance", async () => {
    mount();
    await settled();
    const dialog = await openDialog();
    expect(dialog.textContent).toContain("Your password goes from this computer to the official cloud and nowhere else");
    await type(within(dialog).getByLabelText("Email"), " ada@example.com ");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Bind" }));

    await waitFor(() => expect(screen.getByText("Bound to ada@example.com")).toBeInTheDocument());
    expect(backend.signin).toHaveBeenCalledWith({ email: "ada@example.com", password: "a-password" });
    // The instance is asked with the session and the official cloud's token — never the password.
    expect(backend.bind).toHaveBeenCalledWith(SESSION, "official-access-token");
    expect(JSON.stringify(backend.bind.mock.calls)).not.toContain("a-password");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("checks the fields before anything is sent", async () => {
    mount();
    await settled();
    const dialog = await openDialog();
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Bind" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a valid email address.");

    await type(within(dialog).getByLabelText("Email"), "ada@example.com");
    fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: "" } });
    await click(within(dialog).getByRole("button", { name: "Bind" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent)
      .toBe("The official cloud did not accept the email or password, or the account has no password sign-in."));
    expect(backend.signin).not.toHaveBeenCalled();
    expect(backend.bind).not.toHaveBeenCalled();
  });

  it("says why it could not bind, in the words of whoever refused, and keeps the dialog open", async () => {
    const refused = [
      ["signin", "official_signin_rejected", "The official cloud did not accept the email or password"],
      ["signin", "official_rate_limited", "The official cloud is limiting sign-ins for a while."],
      ["signin", "official_unreachable", "The official cloud could not be reached. Nothing has changed."],
      ["signin", "HTTP 404", "This server does not offer the binding yet."],
      ["bind", "official_token_rejected", "The official cloud did not recognize the sign-in. Try again."],
      ["bind", "official_account_taken", "This official cloud account is already bound to another account"],
      ["bind", "too_many_attempts", "Too many attempts. Wait ten minutes and try again."],
      ["bind", "HTTP 500", "The official cloud account could not be bound. Try again."],
    ];
    for (const [step, code, text] of refused) {
      backend.signin.mockResolvedValue({ token: "official-access-token" });
      backend.bind.mockResolvedValue({ linked: true, official: ADA });
      backend[step].mockRejectedValue(Object.assign(new Error(code), { status: 500 }));
      const view = mount();
      await settled();
      const dialog = await openDialog();
      await type(within(dialog).getByLabelText("Email"), "ada@example.com");
      await type(within(dialog).getByLabelText("Password"), "a-password");
      await click(within(dialog).getByRole("button", { name: "Bind" }));
      await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain(text));
      expect(screen.getByRole("dialog", { name: DIALOG })).toBeInTheDocument();
      expect(screen.getByText("No official cloud account is bound.")).toBeInTheDocument();
      view.unmount();
    }
    // Eight refusals, each through the whole dialog: longer than a test's usual five seconds.
  }, 30_000);

  it("unbinds on confirmation and is back to unbound", async () => {
    backend.get.mockResolvedValue({ linked: true, official: ADA });
    mount();
    await settled();
    await click(screen.getByRole("button", { name: "Unbind" }));
    const confirm = await screen.findByRole("dialog");
    expect(confirm.textContent).toContain("Unbind this official cloud account?");
    await click(within(confirm).getByRole("button", { name: "Unbind" }));
    await waitFor(() => expect(screen.getByText("No official cloud account is bound.")).toBeInTheDocument());
    expect(backend.unbind).toHaveBeenCalledWith(SESSION);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a failed unbind on the confirmation and stays bound", async () => {
    backend.get.mockResolvedValue({ linked: true, official: ADA });
    backend.unbind.mockRejectedValue(Object.assign(new Error("HTTP 500"), { status: 500 }));
    mount();
    await settled();
    await click(screen.getByRole("button", { name: "Unbind" }));
    const confirm = await screen.findByRole("dialog");
    await click(within(confirm).getByRole("button", { name: "Unbind" }));
    await waitFor(() => expect(within(confirm).getByRole("alert").textContent)
      .toBe("The official cloud account could not be bound. Try again."));
    expect(screen.getByText("Bound to ada@example.com")).toBeInTheDocument();
  });

  it("reports a server that cannot answer the read", async () => {
    backend.get.mockRejectedValue(Object.assign(new Error("HTTP 404"), { status: 404 }));
    mount();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This server does not offer the binding yet."));
    cleanup();

    backend.get.mockRejectedValue(new TypeError("Failed to fetch"));
    mount();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("The binding could not be read from this server."));
  });

  it("offers to bring the history over from the official cloud, and opens its dialog", async () => {
    mount();
    await settled();
    expect(screen.getByText("Bring your history over from the official cloud")).toBeInTheDocument();
    expect(screen.getByText(/brought here day by day/)).toBeInTheDocument();
    await click(screen.getByRole("button", { name: "Import…" }));
    expect(await screen.findByRole("dialog", { name: "Import from the official cloud" })).toBeInTheDocument();
  });

  it("says the import takes the desktop app where there is no local server", async () => {
    mount({ canBind: false });
    await settled();
    expect(screen.getByRole("button", { name: "Import…" })).toBeDisabled();
    expect(screen.getByText(/Importing from the official cloud is done in the desktop app/)).toBeInTheDocument();
  });

  it("offers the import from a file beside it, on a hosted site too, and opens its dialog", async () => {
    // No local server here, as on a hosted site: the page reads the file itself.
    mount({ canBind: false });
    await settled();
    expect(screen.getByText("Bring your history over from a file")).toBeInTheDocument();
    expect(screen.getByText(/Choose a file a desktop app saved with “Export this device” \(in this app under Settings → Data; the official app has the same button\)\./)).toBeInTheDocument();
    const open = screen.getByRole("button", { name: "Import from a file…" });
    expect(open).toBeEnabled();
    await click(open);
    const dialog = await screen.findByRole("dialog", { name: "Import from a file" });
    expect(within(dialog).getByRole("button", { name: "Choose file" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Choose file" })).toBeEnabled();
  });

  it("hands over from the official cloud's import to the import from a file", async () => {
    // The official cloud opens no history to this account.
    backend.there.mockRejectedValue(Object.assign(new Error("import_membership"), { status: 402 }));
    mount();
    await settled();
    await click(screen.getByRole("button", { name: "Import…" }));
    const dialog = await screen.findByRole("dialog", { name: "Import from the official cloud" });
    await type(within(dialog).getByLabelText("Email"), "ada@example.com");
    await type(within(dialog).getByLabelText("Password"), "a-password");
    await click(within(dialog).getByRole("button", { name: "Continue" }));

    // One window in place of the other.
    await click(await within(dialog).findByRole("button", { name: "Import from a file…" }));
    expect(await screen.findByRole("dialog", { name: "Import from a file" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Import from the official cloud" })).toBeNull();
  });
});
