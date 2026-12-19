import React from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { requestNavigation } from "../lib/navigation-request.js";
import { useNavigationRequests } from "./use-navigation-requests.js";

const NOWHERE = "nowhere";

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function Listening() {
  useNavigationRequests();
  return null;
}

function mount(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Listening />
      <Where />
    </MemoryRouter>,
  );
}

const go = (to) => act(async () => { requestNavigation(to); });

describe("a request to go somewhere, from outside the page's tree", () => {
  it("is carried to the router", async () => {
    mount("/");
    await go("/achievements");
    expect(screen.getByTestId("where").textContent).toBe("/achievements");
  });

  it("is ignored where it does not name a path", async () => {
    mount("/dashboard");
    await go(NOWHERE);
    await go("");
    await go(null);
    act(() => { window.dispatchEvent(new CustomEvent("tt:navigate", { detail: { to: 7 } })); });
    act(() => { window.dispatchEvent(new Event("tt:navigate")); });
    expect(screen.getByTestId("where").textContent).toBe("/dashboard");
  });

  it("is heard no longer once the listener is gone", () => {
    const view = mount("/");
    view.unmount();
    expect(requestNavigation("/achievements")).toBe(true);
  });
});
