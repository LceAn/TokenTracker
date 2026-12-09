import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../lib/copy";
import { AccountSection } from "./AccountSection.jsx";

const state = vi.hoisted(() => ({ settings: vi.fn(), signOut: vi.fn(), cloudActive: null }));
vi.mock("./useAccountProfileSettings.js", () => ({ useAccountProfileSettings: state.settings }));
vi.mock("./OfficialAccountCard.jsx", () => ({
  OfficialAccountCard: (props) => (
    <div data-testid="official-card">
      {JSON.stringify({ signedIn: props.signedIn, canBind: props.canBind, hasToken: typeof props.getAccessToken })}
    </div>
  ),
}));
// The cloud page stands in as where it is and whether it is the one shown;
// its own tests have what it holds.
vi.mock("./CloudSection.jsx", async () => {
  const { CLOUD_VIEW, CLOUD_VIEWS, isCloudView } = await vi.importActual("./CloudSection.jsx");
  return {
    CLOUD_VIEW,
    CLOUD_VIEWS,
    isCloudView,
    CloudSection: ({ active }) => { state.cloudActive = active; return <div data-testid="cloud-content" />; },
  };
});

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
const tabs = () => within(screen.getByRole("tablist", { name: "Profile pages" }));
const tabNames = () => tabs().getAllByRole("tab").map((tab) => tab.textContent);
const PROFILE = copy("settings.account.view.profile");
const cloudPage = () => screen.getByTestId("cloud-content").closest("[data-settings-panel='cloud']");

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}
// The section reads its page from the address, as it does under Settings.
function mount(path = "/settings?section=account", { active = true } = {}) {
  return render(<MemoryRouter initialEntries={[path]}><AccountSection active={active} /><Location /></MemoryRouter>);
}
const openProfilePage = () => fireEvent.click(tabs().getByRole("tab", { name: PROFILE }));

beforeEach(() => {
  setCopyLocale("en");
  state.signOut.mockReset();
  state.cloudActive = null;
  window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE };
});
afterEach(() => {
  cleanup();
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
});

describe("the pages of Profile", () => {
  it("opens on the account, with the account, the public profile and the cloud service to choose from", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount();
    expect(tabNames()).toEqual(["Account", "Public profile", "Cloud"]);
    expect(tabs().getByRole("tab", { name: "Account" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
    // Only the account is on this page; the public profile has its own.
    expect(headings()).toEqual(["Current account"]);
    expect(screen.queryByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).not.toBeInTheDocument();
    // The cloud service is kept mounted behind the page shown, as it was as a
    // section of its own, and told that it is not the one being looked at.
    expect(cloudPage()).toHaveAttribute("hidden");
    expect(state.cloudActive).toBe(false);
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

  it("counts the cloud service as chosen while any of its own pages is open", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount("/settings?section=account&view=cloud-tools");
    expect(tabs().getByRole("tab", { name: "Cloud" })).toHaveAttribute("aria-selected", "true");
    expect(cloudPage()).not.toHaveAttribute("hidden");
    expect(state.cloudActive).toBe(true);
    expect(headings()).toEqual([]);
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=cloud-tools");
  });

  it("tells the cloud cards when the section is not the one shown", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
    mount("/settings?section=account&view=cloud", { active: false });
    expect(state.cloudActive).toBe(false);
  });

  it("offers a guest the account and the cloud service, and no public profile", () => {
    state.settings.mockReturnValue({ enabled: true, signedIn: false });
    mount();
    expect(tabNames()).toEqual(["Account", "Cloud"]);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Current account" })).toBeNull();
    expect(screen.queryByTestId("official-card")).toBeNull();
  });

  it("has nothing of its own where the server has no sign-in, and leaves the cloud service as its only page", () => {
    state.settings.mockReturnValue({ enabled: false, signedIn: false });
    mount();
    expect(screen.queryByRole("tablist", { name: "Profile pages" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    expect(cloudPage()).not.toHaveAttribute("hidden");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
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
