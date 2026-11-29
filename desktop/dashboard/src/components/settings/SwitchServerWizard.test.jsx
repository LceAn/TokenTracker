import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCopyLocale } from "../../lib/copy";
import { SwitchServerWizard, signupErrorText } from "./SwitchServerWizard.jsx";

const native = vi.hoisted(() => ({ windows: false }));
vi.mock("../../lib/native-bridge.js", () => ({ isNativeWindowsApp: () => native.windows }));

const HOSTED = { kind: "hosted", label: "Hosted by this fork" };
const OFFICIAL = { kind: "official", label: "Official cloud" };
const ACCOUNT = { label: "Official cloud", email: "ada@example.com", name: "Ada" };

function mount(overrides = {}) {
  const props = {
    open: true,
    target: HOSTED,
    account: ACCOUNT,
    syncOn: true,
    busy: false,
    error: null,
    onCreate: vi.fn(async () => ({ verification: false })),
    onSwitch: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  const view = render(<SwitchServerWizard {...props} />);
  return { ...view, props };
}
const click = (target) => act(async () => { await userEvent.click(target); });
const type = (target, text) => act(async () => { await userEvent.type(target, text); });
const alertText = () => screen.getByRole("alert").textContent;

describe("SwitchServerWizard", () => {
  beforeEach(() => setCopyLocale("en"));

  afterEach(() => {
    cleanup();
    native.windows = false;
  });

  it("renders nothing while closed or without a server to go to", () => {
    expect(mount({ open: false }).container.textContent).toBe("");
    cleanup();
    expect(mount({ target: null }).container.textContent).toBe("");
  });

  it("offers to open an account first, or to switch to one that already exists", async () => {
    mount();
    const dialog = screen.getByRole("dialog", { name: "Switch to “Hosted by this fork”" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.textContent).toContain("Switching signs you out of this account on Official cloud.");

    // Opening an account is the first choice, started from the account being left.
    const create = within(dialog).getByRole("radio", { name: /^Create a new account/ });
    const existing = within(dialog).getByRole("radio", { name: /^I already have an account/ });
    expect(create).toBeChecked();
    expect(existing).not.toBeChecked();
    expect(within(dialog).getByLabelText("Email")).toHaveValue("ada@example.com");
    expect(within(dialog).getByLabelText("Display name")).toHaveValue("Ada");
    expect(within(dialog).getByLabelText("New password")).toHaveValue("");
    expect(within(dialog).getByRole("button", { name: "Create and switch" })).toBeEnabled();

    // The other road needs nothing typed.
    await click(existing);
    expect(existing).toBeChecked();
    expect(within(dialog).queryByLabelText("Email")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Switch" })).toBeEnabled();
  });

  it("opens the account, then switches and passes on what it learned", async () => {
    const { props } = mount();
    const dialog = screen.getByRole("dialog");
    await click(within(dialog).getByLabelText("Email"));
    await type(within(dialog).getByLabelText("New password"), "a-password-8");
    await click(within(dialog).getByRole("button", { name: "Create and switch" }));
    expect(props.onCreate).toHaveBeenCalledWith({ email: "ada@example.com", password: "a-password-8", name: "Ada" });
    expect(props.onSwitch).toHaveBeenCalledWith({ created: true, email: "ada@example.com", verification: false });
    expect(props.onCancel).not.toHaveBeenCalled();

    // An instance that mails a verification code is passed on as such.
    cleanup();
    const verifying = mount({ onCreate: vi.fn(async () => ({ verification: true })) });
    await type(within(screen.getByRole("dialog")).getByLabelText("New password"), "a-password-8");
    await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create and switch" }));
    expect(verifying.props.onSwitch).toHaveBeenCalledWith({ created: true, email: "ada@example.com", verification: true });
  });

  it("checks the fields before it asks the server", async () => {
    const { props } = mount();
    const dialog = screen.getByRole("dialog");
    // A short password.
    await type(within(dialog).getByLabelText("New password"), "abc");
    await click(within(dialog).getByRole("button", { name: "Create and switch" }));
    expect(alertText()).toBe("At least 8 characters.");

    // A password that would pass, with an address that would not.
    fireEvent.change(within(dialog).getByLabelText("New password"), { target: { value: "a-password-8" } });
    fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: "not-an-email" } });
    await click(within(dialog).getByRole("button", { name: "Create and switch" }));
    expect(alertText()).toBe("Enter a valid email address.");
    expect(props.onCreate).not.toHaveBeenCalled();
    expect(props.onSwitch).not.toHaveBeenCalled();
  });

  it("says why the account could not be opened, stays put, and leaves the other road open", async () => {
    const { props } = mount({ onCreate: vi.fn(async () => { throw new Error("email_taken"); }) });
    const dialog = screen.getByRole("dialog");
    await type(within(dialog).getByLabelText("New password"), "a-password-8");
    await click(within(dialog).getByRole("button", { name: "Create and switch" }));
    expect(alertText()).toBe(
      "An account with this email already exists on Hosted by this fork. Choose “I already have an account” to switch and sign in.",
    );
    expect(props.onSwitch).not.toHaveBeenCalled();
    // Ready to try again.
    expect(within(dialog).getByRole("button", { name: "Create and switch" })).toBeEnabled();

    await click(within(dialog).getByRole("radio", { name: /^I already have an account/ }));
    expect(screen.queryByRole("alert")).toBeNull();
    await click(within(dialog).getByRole("button", { name: "Switch" }));
    expect(props.onSwitch).toHaveBeenCalledWith(null);
  });

  it("maps each refusal to words of its own", () => {
    const at = { target: "Hosted by this fork" };
    const refusal = (message, detail) => Object.assign(new Error(message), { detail });
    expect(signupErrorText(refusal("email_taken"), at.target))
      .toContain("An account with this email already exists on Hosted by this fork.");
    expect(signupErrorText(refusal("instance_unreachable"), at.target)).toBe("Hosted by this fork could not be reached. Nothing has changed.");
    expect(signupErrorText(refusal("invalid_signup_email"), at.target)).toBe("Enter a valid email address.");
    expect(signupErrorText(refusal("invalid_signup_password"), at.target)).toBe("At least 8 characters.");
    expect(signupErrorText(refusal("signup_rate_limited"), at.target))
      .toBe("Hosted by this fork is not taking new accounts right now. Try again in a few minutes.");
    // With the instance's own words, and without them.
    expect(signupErrorText(refusal("signup_rejected", "Password must contain at least 6 characters long"), at.target))
      .toBe("Hosted by this fork refused the request: Password must contain at least 6 characters long");
    expect(signupErrorText(refusal("signup_rejected"), at.target)).toBe("Hosted by this fork refused the request. Nothing has changed.");
    expect(signupErrorText(refusal("HTTP 500"), at.target)).toBe("Could not save the server configuration.");
    expect(signupErrorText(null, at.target)).toBe("Could not save the server configuration.");
  });

  it("switches straight away for an account that already exists", async () => {
    const { props } = mount();
    await click(screen.getByRole("radio", { name: /^I already have an account/ }));
    await click(screen.getByRole("button", { name: "Switch" }));
    expect(props.onCreate).not.toHaveBeenCalled();
    expect(props.onSwitch).toHaveBeenCalledWith(null);
  });

  it("states the official cloud's limits instead of offering an account there", async () => {
    const { props } = mount({ target: OFFICIAL, account: { ...ACCOUNT, label: "Hosted by this fork" } });
    const dialog = screen.getByRole("dialog", { name: "Switch to “Official cloud”" });
    expect(dialog.textContent).toContain("Without a subscription, the official cloud syncs from one device a day");
    expect(dialog.textContent).toContain("Switching signs you out of this account on Hosted by this fork.");
    expect(within(dialog).queryAllByRole("radio")).toHaveLength(0);
    expect(within(dialog).queryByLabelText("Email")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Create and switch" })).toBeNull();

    await click(within(dialog).getByRole("button", { name: "Switch" }));
    expect(props.onCreate).not.toHaveBeenCalled();
    expect(props.onSwitch).toHaveBeenCalledWith(null);
  });

  it("says what will happen to this device's usage, by the sync setting", () => {
    mount({ syncOn: true });
    expect(screen.getByRole("dialog").textContent)
      .toContain("Once you sign in there, this device's usage is uploaded to the new account, since “Cloud sync” is on.");
    cleanup();
    mount({ syncOn: false });
    expect(screen.getByRole("dialog").textContent)
      .toContain("“Cloud sync” is off, so nothing is uploaded after you sign in.");
  });

  it("shows a failed save and keeps the wizard open", () => {
    mount({ error: "Could not save the server configuration." });
    expect(alertText()).toBe("Could not save the server configuration.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes on request without switching, by button or by Escape", async () => {
    const { props } = mount();
    await click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    cleanup();

    const escaped = mount();
    await act(async () => { await userEvent.keyboard("{Escape}"); });
    await waitFor(() => expect(escaped.props.onCancel).toHaveBeenCalled());
    expect(escaped.props.onSwitch).not.toHaveBeenCalled();
    cleanup();

    const crossed = mount();
    await click(screen.getByRole("button", { name: "Close dialog" }));
    expect(crossed.props.onCancel).toHaveBeenCalledTimes(1);
    expect(crossed.props.onSwitch).not.toHaveBeenCalled();
  });

  it("stays put while the switch is being saved", async () => {
    const { props } = mount({ busy: true });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Switching…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(within(dialog).getByLabelText("Email")).toBeDisabled();
    await act(async () => { await userEvent.keyboard("{Escape}"); });
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("renders inside the page in the Windows host, where portals do not present", async () => {
    native.windows = true;
    const view = mount();
    const dialog = within(view.container).getByRole("dialog", { name: "Switch to “Hosted by this fork”" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(dialog).getByLabelText("Email")).toHaveValue("ada@example.com");

    await act(async () => { await userEvent.keyboard("{Escape}"); });
    expect(view.props.onCancel).toHaveBeenCalledTimes(1);

    // The dimmed area behind the popup closes it too.
    const backdrop = view.container.querySelector("[aria-hidden]");
    await click(backdrop);
    expect(view.props.onCancel).toHaveBeenCalledTimes(2);
  });
});
