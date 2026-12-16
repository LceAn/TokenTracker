import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../lib/copy";
import { clearInstanceSwitch, rememberInstanceSwitch } from "../lib/instance-switch-notice";
import { InstanceSwitchSignIn } from "./InstanceSwitchSignIn.jsx";

// The session on the server the page came back on, and the dialog the
// dashboard opens for a sign-in.
const state = vi.hoisted(() => ({ auth: {}, open: vi.fn() }));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => state.auth }));
vi.mock("../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: state.open }) }));

const KEY = "tokentracker_instance_switch_v1";
// A note left by the page before this one: a switch made before the reload.
function noteFromBefore(value = {}) {
  const at = Date.now() - performance.now() - 60_000;
  window.sessionStorage.setItem(KEY, JSON.stringify({ label: "This fork's hosted instance", kind: "hosted", at, ...value }));
}
const mount = () => render(<InstanceSwitchSignIn />);

beforeEach(() => {
  setCopyLocale("en");
  window.sessionStorage.clear();
  state.open.mockReset();
  state.auth = { enabled: true, signedIn: false, loading: false };
});
afterEach(cleanup);

describe("InstanceSwitchSignIn", () => {
  it("asks about signing in at once, on the server the page came back on", () => {
    noteFromBefore();
    mount();

    expect(state.open).toHaveBeenCalledTimes(1);
    expect(state.open).toHaveBeenCalledWith({ email: undefined, subtitle: copy("settings.instance.switched.loginSubtitle", { target: "This fork's hosted instance" }) });
  });

  it("names an account the switch created, and whether its address has to be verified first", () => {
    noteFromBefore({ email: "ada@example.com", created: true, verification: true });
    mount();
    expect(state.open).toHaveBeenCalledWith({ email: "ada@example.com", subtitle: copy("settings.instance.switched.verify", { email: "ada@example.com" }) });

    cleanup();
    state.open.mockClear();
    noteFromBefore({ email: "ada@example.com", created: true, verification: false });
    mount();
    expect(state.open).toHaveBeenCalledWith({ email: "ada@example.com", subtitle: copy("settings.instance.switched.created", { email: "ada@example.com" }) });
  });

  it("asks nothing where there was no switch", () => {
    mount();
    expect(state.open).not.toHaveBeenCalled();
  });

  // A note written while this page is open belongs to a switch in progress,
  // whose page has not come back yet: the old session is still active.
  it("asks nothing for a note left while this page is open", () => {
    rememberInstanceSwitch({ label: "Official cloud", kind: "official" });
    mount();
    expect(state.open).not.toHaveBeenCalled();
  });

  it("waits until the session is restored, and asks nothing when it turns out signed in", () => {
    noteFromBefore();
    state.auth = { enabled: true, signedIn: false, loading: true };
    const view = mount();
    expect(state.open).not.toHaveBeenCalled();

    state.auth = { enabled: true, signedIn: true, loading: false };
    view.rerender(<InstanceSwitchSignIn />);
    expect(state.open).not.toHaveBeenCalled();

    // A server where the reader is signed in already has nothing to ask.
    cleanup();
    noteFromBefore();
    state.auth = { enabled: true, signedIn: true, loading: false };
    mount();
    expect(state.open).not.toHaveBeenCalled();
  });

  it("asks once the session is restored and nobody is signed in", () => {
    noteFromBefore();
    state.auth = { enabled: true, signedIn: false, loading: true };
    const view = mount();
    expect(state.open).not.toHaveBeenCalled();

    state.auth = { enabled: true, signedIn: false, loading: false };
    view.rerender(<InstanceSwitchSignIn />);
    expect(state.open).toHaveBeenCalledTimes(1);
  });

  it("asks nothing on a server that has no sign-in, and nothing once the note is gone", () => {
    noteFromBefore();
    state.auth = { enabled: false, signedIn: false, loading: false };
    mount();
    expect(state.open).not.toHaveBeenCalled();

    cleanup();
    noteFromBefore();
    clearInstanceSwitch();
    state.auth = { enabled: true, signedIn: false, loading: false };
    mount();
    expect(state.open).not.toHaveBeenCalled();
  });

  // The note is read once, when the page starts: one remembered later is for
  // the page after the next reload.
  it("does not ask again for a switch made after it is on screen", () => {
    mount();
    act(() => { rememberInstanceSwitch({ label: "Official cloud", kind: "official" }); });
    expect(state.open).not.toHaveBeenCalled();
  });
});
