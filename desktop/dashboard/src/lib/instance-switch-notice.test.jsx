import React from "react";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { clearInstanceSwitch, readInstanceSwitch, rememberInstanceSwitch, useInstanceSwitchNotice } from "./instance-switch-notice";

const KEY = "tokentracker_instance_switch_v1";
const DAY = 24 * 60 * 60 * 1000;

function Probe() {
  const notice = useInstanceSwitchNotice();
  return <output data-testid="probe">{notice ? `${notice.label}:${notice.created}` : "none"}</output>;
}

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

it("remembers a switch for the next page, keeping only what the note needs", () => {
  rememberInstanceSwitch({
    label: "Hosted by this fork", kind: "hosted", email: "ada@example.com", created: true, verification: false, password: "never-kept",
  });
  const stored = JSON.parse(sessionStorage.getItem(KEY));
  expect(typeof stored.at).toBe("number");
  expect(readInstanceSwitch()).toEqual({
    label: "Hosted by this fork", kind: "hosted", email: "ada@example.com", created: true, verification: false, at: stored.at,
  });
  expect(stored.password).toBeUndefined();
  // The same object each time while nothing changes, as React's store hook expects.
  expect(readInstanceSwitch()).toBe(readInstanceSwitch());

  // Left out, the optional fields come back as nothing rather than undefined.
  rememberInstanceSwitch({ label: "insforge.self.example.com", kind: "custom" });
  expect(readInstanceSwitch()).toMatchObject({ email: null, created: false, verification: false });
  // Over-long values are cut, not trusted.
  rememberInstanceSwitch({ label: "x".repeat(500), kind: "custom", email: "a".repeat(400) });
  expect(readInstanceSwitch().label).toHaveLength(200);
  expect(readInstanceSwitch().email).toHaveLength(254);
});

it("ignores a note that is not one, or has gone stale", () => {
  expect(readInstanceSwitch()).toBeNull();

  for (const bad of [
    "{not json",
    JSON.stringify({ label: "No kind" }),
    JSON.stringify({ kind: "hosted" }),
    JSON.stringify({ label: "Somewhere else", kind: "browser" }),
  ]) {
    sessionStorage.setItem(KEY, bad);
    expect(readInstanceSwitch()).toBeNull();
  }

  // A note older than a day describes a switch that is long over.
  sessionStorage.setItem(KEY, JSON.stringify({ label: "Hosted by this fork", kind: "hosted", created: false, at: Date.now() - DAY - 1000 }));
  expect(readInstanceSwitch()).toBeNull();
  expect(sessionStorage.getItem(KEY)).toBeNull();

  sessionStorage.setItem(KEY, JSON.stringify({ label: "Hosted by this fork", kind: "hosted", created: false, at: Date.now() - DAY + 60_000 }));
  expect(readInstanceSwitch().label).toBe("Hosted by this fork");

  // A note without a time counts from now.
  sessionStorage.setItem(KEY, JSON.stringify({ label: "Official cloud", kind: "official" }));
  expect(readInstanceSwitch().kind).toBe("official");
});

it("follows the note as it is remembered, replaced and cleared", () => {
  const view = render(<Probe />);
  expect(screen.getByTestId("probe").textContent).toBe("none");

  act(() => { rememberInstanceSwitch({ label: "Hosted by this fork", kind: "hosted", created: true }); });
  expect(screen.getByTestId("probe").textContent).toBe("Hosted by this fork:true");

  // A later switch replaces the note of the one before.
  act(() => { rememberInstanceSwitch({ label: "Official cloud", kind: "official", created: false }); });
  expect(screen.getByTestId("probe").textContent).toBe("Official cloud:false");
  expect(JSON.parse(sessionStorage.getItem(KEY))).toMatchObject({ label: "Official cloud", kind: "official" });

  act(() => { clearInstanceSwitch(); });
  expect(screen.getByTestId("probe").textContent).toBe("none");
  expect(sessionStorage.getItem(KEY)).toBeNull();
  view.unmount();

  // Clearing when there is nothing to clear changes nothing.
  act(() => { clearInstanceSwitch(); });
  expect(sessionStorage.getItem(KEY)).toBeNull();

  // Something that is not a note reads as none, without throwing.
  sessionStorage.setItem(KEY, "{broken");
  const { result } = renderHook(() => useInstanceSwitchNotice());
  expect(result.current).toBeNull();
});
