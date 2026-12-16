import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../lib/copy";
import { AccountSection } from "./AccountSection.jsx";

const state = vi.hoisted(() => ({ settings: vi.fn(), signOut: vi.fn() }));
vi.mock("./useAccountProfileSettings.js", () => ({ useAccountProfileSettings: state.settings }));
vi.mock("./OfficialAccountCard.jsx", () => ({
  OfficialAccountCard: (props) => (
    <div data-testid="official-card">
      {JSON.stringify({ signedIn: props.signedIn, canBind: props.canBind, hasToken: typeof props.getAccessToken })}
    </div>
  ),
}));

// A private instance, named by its host, as the runtime configuration would
// name it after a server switch. Without it the client is on the official cloud.
const PRIVATE = { baseUrl: "https://token-api.example.com", anonKey: `anon_${"a".repeat(40)}` };
const HOSTED_LABEL = "This fork's hosted instance";
const SIGNED_IN = {
  enabled: true, signedIn: true, userId: "profile-user", email: "person@example.com",
  name: { displayName: "Provider name", customDisplayName: "Ada" }, github: {},
  publicProfileOn: false, publicProfileAvailable: true, handlePublicProfileToggle: vi.fn(),
  getAccessToken: async () => "session-token", connectionHost: "token-api.example.com",
};
const headings = () => screen.queryAllByRole("heading").map((node) => node.textContent);
const signedOn = () => screen.getByText("Signed in on").nextElementSibling.textContent;
const tabs = () => within(screen.getByRole("tablist", { name: "Account pages" }));
const tabNames = () => tabs().getAllByRole("tab").map((tab) => tab.textContent);
const PROFILE = copy("settings.account.view.profile");

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}
// The section reads its page from the address, as it does under Settings.
function mount(path = "/settings?section=account") {
  return render(<MemoryRouter initialEntries={[path]}><AccountSection /><Location /></MemoryRouter>);
}
const openProfilePage = () => fireEvent.click(tabs().getByRole("tab", { name: PROFILE }));

beforeEach(() => {
  setCopyLocale("en");
  state.signOut.mockReset();
  window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE };
});
afterEach(() => {
  cleanup();
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
});

// The account section is where to sign in and who is signed in; the cloud
// service, with its server, devices and billing, is a section of its own.
describe("the pages of Account", () => {
  it("opens on the account, with the account and the public profile to choose from", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount();
    expect(tabNames()).toEqual(["Account", "Public profile"]);
    expect(tabs().getByRole("tab", { name: "Account" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
    // Only the account is on this page; the public profile has its own.
    expect(headings()).toEqual(["Current account"]);
    expect(screen.queryByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).not.toBeInTheDocument();
  });

  it("shows the public profile on its page alone, named in the address", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount();
    openProfilePage();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=profile");
    expect(headings()).toEqual(["Public profile"]);
    expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeInTheDocument();
    expect(screen.queryByText("profile-user")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("official-card")).not.toBeInTheDocument();

    fireEvent.click(tabs().getByRole("tab", { name: "Account" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
    expect(headings()).toEqual(["Current account"]);
  });

  it("offers a guest the way in and no pages to choose between", () => {
    state.settings.mockReturnValue({ enabled: true, signedIn: false });
    mount();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Current account" })).toBeNull();
    expect(screen.queryByTestId("official-card")).toBeNull();
  });

  it("reads a page that is not its own, or that only a signed-in reader has, as the account", () => {
    state.settings.mockReturnValue({ enabled: true, signedIn: false });
    mount("/settings?section=account&view=profile");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();

    cleanup();
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount("/settings?section=account&view=cloud-tools");
    expect(headings()).toEqual(["Current account"]);
  });

  it("says where the server has no sign-in, and offers none", () => {
    state.settings.mockReturnValue({ enabled: false, signedIn: false });
    mount();
    expect(screen.getByText(copy("settings.account.unavailable"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(headings()).toEqual(["Account"]);
  });

  it("says the session is still being restored, instead of the signed-out page", () => {
    state.settings.mockReturnValue({ enabled: true, signedIn: false, loading: true });
    mount();
    expect(screen.getByText(copy("auth.callback.processing"))).toHaveAttribute("role", "status");
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  });
});

it("lays the account out as who is signed in, then the official cloud account", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
  mount();
  // (The official cloud card stands in as a bare node here; its own tests
  // cover what it shows.)
  expect(headings()).toEqual(["Current account"]);
  expect(screen.getByTestId("official-card")).toBeInTheDocument();

  // Who is signed in: the first letter, the cloud name over the provider's,
  // and the address under it.
  expect(screen.getByText("A")).toBeInTheDocument();
  expect(screen.getByText("Ada")).toBeInTheDocument();
  expect(screen.getByText("person@example.com")).toBeInTheDocument();
  expect(screen.queryByText("Provider name")).toBeNull();
  // Which server the account is on, then the id.
  expect(signedOn()).toBe("token-api.example.com");
  expect(screen.getByText("profile-user")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();

  // The official cloud card gets the session accessor; whether binding can be
  // done here is its own call, by the host it finds itself on.
  expect(JSON.parse(screen.getByTestId("official-card").textContent)).toEqual({ signedIn: true, hasToken: "function" });
});

it("signs out from the current account card", async () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
  mount();
  await act(async () => { screen.getByRole("button", { name: "Sign out" }).click(); });
  expect(state.signOut).toHaveBeenCalledTimes(1);
});

it("offers nothing to bind on the official cloud, and names that server instead", () => {
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  state.settings.mockReturnValue({ ...SIGNED_IN, connectionHost: null, signOut: state.signOut });
  mount();
  expect(screen.queryByTestId("official-card")).toBeNull();
  expect(headings()).toEqual(["Current account"]);
  expect(signedOn()).toBe("Official cloud");
});

it("falls back to the name of the fork's instance when the host is not known", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, connectionHost: null, signOut: state.signOut });
  mount();
  expect(signedOn()).toBe(HOSTED_LABEL);
});

it("takes the first letter of the address when there is no name", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, name: {}, email: "grace@example.com", signOut: state.signOut });
  const view = mount();
  expect(screen.getByText("G")).toBeInTheDocument();
  expect(screen.getAllByText("grace@example.com")).toHaveLength(1);
  view.unmount();

  state.settings.mockReturnValue({ ...SIGNED_IN, name: {}, email: "", signOut: state.signOut });
  mount();
  expect(screen.getByText("?")).toBeInTheDocument();
});

// The profile page names what its switch does — being on the leaderboard —
// and where the profile page is.
describe("the profile page", () => {
  const viewPage = () => screen.getByRole("link", { name: copy("settings.account.viewPublicProfile") });
  const open = () => mount("/settings?section=account&view=profile");

  it("gives its address on this site, to open and to copy", async () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
    open();
    expect(viewPage()).toHaveAttribute("href", "https://token.lcean.com/u/profile-user");
    expect(viewPage()).toHaveAttribute("target", "_blank");
    expect(screen.getByText(copy("settings.account.publicProfileLink"))).toBeInTheDocument();
    expect(screen.getByText("https://token.lcean.com/u/profile-user")).toBeInTheDocument();
    expect(screen.getByText(copy("settings.account.publicProfileHint"))).toBeInTheDocument();

    // A deployment's own address, as the app's server names it.
    cleanup();
    window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE, dashboardUrl: "https://boards.example.com/" };
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
    open();
    expect(viewPage()).toHaveAttribute("href", "https://boards.example.com/u/profile-user");
  });

  it("copies its address", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    try {
      state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
      open();
      await act(async () => { screen.getByRole("button", { name: copy("settings.account.copyProfileLink") }).click(); });
      expect(writeText).toHaveBeenCalledWith("https://token.lcean.com/u/profile-user");
      expect(screen.getByText(copy("settings.account.copied"))).toBeInTheDocument();
    } finally {
      delete navigator.clipboard;
    }
  });

  it("is not offered, and is said so, when the server has no public profile pages", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: false, signOut: state.signOut });
    open();
    expect(screen.getByText(copy("settings.account.publicProfileUnavailable"))).toBeInTheDocument();
    expect(screen.queryByText(copy("settings.account.publicProfileHint"))).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeDisabled();
    expect(screen.queryByRole("link", { name: copy("settings.account.viewPublicProfile") })).not.toBeInTheDocument();
    expect(screen.queryByText(/token\.lcean\.com\/u\//)).not.toBeInTheDocument();
  });

  it("is not offered before the server has said whether it has public profile pages", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: undefined, profileLoading: true, signOut: state.signOut });
    open();
    expect(screen.queryByRole("link", { name: copy("settings.account.viewPublicProfile") })).not.toBeInTheDocument();
    expect(screen.queryByText(copy("settings.account.publicProfileUnavailable"))).not.toBeInTheDocument();
    expect(screen.getByText(copy("settings.account.publicProfileHint"))).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeDisabled();
  });
});
