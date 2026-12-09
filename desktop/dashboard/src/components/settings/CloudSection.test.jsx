import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../lib/copy";
import { AccountSection } from "./AccountSection.jsx";
import { CloudSection } from "./CloudSection.jsx";

const state = vi.hoisted(() => ({ useSettings: vi.fn(), signedIn: false, membershipActive: null, membershipProps: {}, pickerProps: null, instance: null, refresh: vi.fn() }));
vi.mock("./useAccountProfileSettings.js", () => ({ useAccountProfileSettings: state.useSettings }));
vi.mock("../../hooks/use-instance-settings.js", () => ({ useInstanceSettings: () => state.instance }));
// The picker stands in as what it was handed; its own tests have the list.
vi.mock("./InstancePicker.jsx", () => ({
  InstancePicker: (props) => { state.pickerProps = props; return <div role="combobox" />; },
}));
// The card stands in as the page it was asked for and what it was handed. The
// sync row stays real, so that a sync can be asked for from it, and a guest
// gets the prompt the card would give.
vi.mock("../../hooks/use-cloud-billing.js", () => ({ useCloudAccount: () => ({
  account: null, auth: { signedIn: state.signedIn, user: { id: "person" } }, refresh: state.refresh,
}) }));
vi.mock("../cloud/CloudMembershipCard.jsx", () => {
  const CloudSignInPrompt = () => <button type="button">{copy("cloud.action.sign_in_continue")}</button>;
  return {
    CloudSignInPrompt,
    CloudMembershipCard: (props) => {
      state.membershipActive = props.active;
      state.membershipProps = props;
      const syncPage = !props.view || props.view === "tools";
      return (
        <>
          {!state.signedIn ? <CloudSignInPrompt /> : null}
          {state.signedIn && syncPage && props.syncControl ? <div data-testid="membership">{props.syncControl}</div> : null}
        </>
      );
    },
  };
});
const SIGNED_IN = {
  enabled: false, signedIn: true, showLocalCloudSync: false, email: "person@example.com",
  name: { displayName: "GitHub name", customDisplayName: "Ada" }, cloudSyncOn: true,
};
const HOSTED = { baseUrl: "https://token-api.lcean.com", custom: true, preset: "lcean", presets: [] };
const instanceState = (config, available) => ({ available, loading: false, config, save: vi.fn(), test: vi.fn(() => Promise.resolve({ reachable: true })) });

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}
// Cloud is a page of the Profile section, so its pages are named in that
// section's address.
function tree(settings, { active = true, path = "/settings?section=account" } = {}) {
  return <MemoryRouter initialEntries={[path]}><CloudSection settings={settings} active={active} /><Location /></MemoryRouter>;
}
const tabs = () => within(screen.getByRole("tablist", { name: copy("settings.cloud.view.label") }));
const tabNames = () => tabs().getAllByRole("tab").map((tab) => tab.textContent);
const SERVER = copy("settings.cloud.view.server");
const ACCOUNT = copy("settings.cloud.view.account");
const TOOLS = copy("settings.cloud.view.tools");

beforeEach(() => {
  setCopyLocale("en");
  state.membershipProps = {};
  state.pickerProps = null;
  state.signedIn = false;
  state.instance = { available: false, loading: false, config: { preset: null, presets: [] }, save: vi.fn(), test: vi.fn() };
  state.useSettings.mockReset().mockReturnValue({ enabled: false, signedIn: false, showLocalCloudSync: false });
});
afterEach(cleanup);

describe("Cloud pages", () => {
  beforeEach(() => { state.signedIn = true; });

  it("opens on the account page, with the three pages to choose from where servers can be switched", () => {
    state.instance = instanceState(HOSTED, true);
    render(tree(SIGNED_IN));
    expect(tabNames()).toEqual([SERVER, ACCOUNT, TOOLS]);
    expect(tabs().getByRole("tab", { name: ACCOUNT })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
    // The card is asked for the account page, and is not handed the picker.
    expect(state.membershipProps).toMatchObject({ view: "account", active: true, hosted: true });
    expect(state.membershipProps.instanceControl).toBeUndefined();
    expect(state.pickerProps).toBeNull();
  });

  it("shows the server page only when it is asked for, with the picker and nothing of the account", () => {
    state.instance = instanceState(HOSTED, true);
    render(tree(SIGNED_IN));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    fireEvent.click(tabs().getByRole("tab", { name: SERVER }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=cloud-server");
    expect(tabs().getByRole("tab", { name: SERVER })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("membership")).not.toBeInTheDocument();
    // The card is not asked for the server page: the picker is the section's.
    expect(state.membershipProps.view).toBe("account");
    // The picker gets the shared instance state, whether the user is signed
    // in, the account a switch may carry over, and whether usage is being
    // uploaded — the cloud name over the provider's when there is one.
    expect(state.pickerProps).toMatchObject({
      signedIn: true,
      instance: state.instance,
      account: { email: "person@example.com", name: "Ada" },
      syncOn: true,
    });
  });

  it("carries the sync row to the tools page, and names the account page in the address when it is gone back to", () => {
    state.instance = instanceState(HOSTED, true);
    render(tree({ ...SIGNED_IN, showLocalCloudSync: true }));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();

    fireEvent.click(tabs().getByRole("tab", { name: TOOLS }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=cloud-tools");
    expect(state.membershipProps.view).toBe("tools");
    expect(screen.getByRole("switch", { name: copy("settings.account.cloudSync") })).toBeInTheDocument();

    // The account page is Cloud's own, not the section's: with no view in the
    // address the section would show its account page instead.
    fireEvent.click(tabs().getByRole("tab", { name: ACCOUNT }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=cloud");
    expect(state.membershipProps.view).toBe("account");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("has no server page where servers cannot be switched, and reads an address asking for it as the account", () => {
    render(tree({ ...SIGNED_IN, showLocalCloudSync: true }, { path: "/settings?section=account&view=cloud-server" }));
    expect(tabNames()).toEqual([ACCOUNT, TOOLS]);
    expect(state.membershipProps.view).toBe("account");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("keeps the server page while the local service is still being asked", () => {
    state.instance = { ...instanceState(HOSTED, true), available: false, loading: true };
    render(tree(SIGNED_IN));
    expect(tabNames()).toEqual([SERVER, ACCOUNT, TOOLS]);
    fireEvent.click(tabs().getByRole("tab", { name: SERVER }));
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    // Nothing is known of the account's server yet, so only the state is handed over.
    expect(state.pickerProps).toEqual({ instance: state.instance });
  });

  it("reads a page that is not one of Cloud's, or another section's, as the account", () => {
    state.instance = instanceState(HOSTED, true);
    render(tree(SIGNED_IN, { path: "/settings?section=account&view=features" }));
    expect(state.membershipProps.view).toBe("account");
    expect(tabs().getByRole("tab", { name: ACCOUNT })).toHaveAttribute("aria-selected", "true");
  });
});

describe("Cloud section", () => {
  it("claims which server it is only when the local instance API is available", () => {
    // Without the API (a public deploy) there is no picker, no server page and
    // no claim about the server.
    state.instance = instanceState(HOSTED, false);
    const view = render(tree(SIGNED_IN));
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(tabNames()).toEqual([ACCOUNT, TOOLS]);
    expect(state.membershipProps).toMatchObject({ view: "account", hosted: false });

    state.instance = instanceState(HOSTED, true);
    view.rerender(tree(SIGNED_IN));
    expect(tabNames()).toEqual([SERVER, ACCOUNT, TOOLS]);
    expect(state.membershipProps).toMatchObject({ view: "account", hosted: true });
    fireEvent.click(tabs().getByRole("tab", { name: SERVER }));
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("forwards panel activity without recreating shared account settings", () => {
    const settings = { enabled: false, signedIn: false, showLocalCloudSync: false };
    const view = render(tree(settings));
    expect(state.membershipActive).toBe(true);
    view.rerender(tree(settings, { active: false }));
    expect(state.membershipActive).toBe(false);
    expect(state.useSettings).not.toHaveBeenCalled();
  });

  it("keeps Cloud sign-in management available to a guest on a server without account settings", () => {
    // Nothing of an account to show there, so the cloud service is the only
    // page of the Profile section, and it takes a guest.
    const settings = { enabled: false, signedIn: false, showLocalCloudSync: false };
    render(<MemoryRouter><AccountSection settings={settings} /></MemoryRouter>);
    expect(screen.getByRole("button", { name: copy("cloud.action.sign_in_continue") })).toBeEnabled();
    // One page, so the section offers no pages of its own to choose from.
    expect(screen.queryByRole("tablist", { name: copy("settings.account.view.label") })).not.toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: copy("settings.cloud.view.label") })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(state.useSettings).not.toHaveBeenCalled();
  });

  it("preserves standalone Cloud rendering while keeping profile controls out of that section", () => {
    render(<MemoryRouter><CloudSection /></MemoryRouter>);
    expect(state.useSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: copy("cloud.action.sign_in_continue") })).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).not.toBeInTheDocument();
  });

  it("keeps the account page of the Profile section free of Cloud management", () => {
    state.useSettings.mockReturnValue({ enabled: true, signedIn: true, userId: "profile-user", email: "person@example.com",
      name: {}, github: {}, publicProfileOn: false, publicProfileAvailable: true, signOut: vi.fn(), handlePublicProfileToggle: vi.fn() });
    render(<MemoryRouter><AccountSection /></MemoryRouter>);
    expect(state.useSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByText("profile-user")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy("cloud.action.sign_in_continue") })).not.toBeInTheDocument();
  });
});
