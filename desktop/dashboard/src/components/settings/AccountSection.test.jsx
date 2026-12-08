import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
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
const headings = () => screen.getAllByRole("heading").map((node) => node.textContent);
const signedOn = () => screen.getByText("Signed in on").nextElementSibling.textContent;

beforeEach(() => {
  setCopyLocale("en");
  state.signOut.mockReset();
  window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE };
});
afterEach(() => {
  cleanup();
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
});

it("lays the account out as who is signed in, the public profile, and the official cloud account", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
  render(<AccountSection />);
  // (The official cloud card stands in as a bare node here; its own tests
  // cover what it shows.)
  expect(headings()).toEqual(["Current account", "Public profile"]);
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

  // The public profile card keeps its controls.
  expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeInTheDocument();

  // The official cloud card gets the session accessor; whether binding can be
  // done here is its own call, by the host it finds itself on.
  expect(JSON.parse(screen.getByTestId("official-card").textContent)).toEqual({ signedIn: true, hasToken: "function" });
});

it("signs out from the current account card", async () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, signOut: state.signOut });
  render(<AccountSection />);
  await act(async () => { screen.getByRole("button", { name: "Sign out" }).click(); });
  expect(state.signOut).toHaveBeenCalledTimes(1);
});

it("offers nothing to bind on the official cloud, and names that server instead", () => {
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  state.settings.mockReturnValue({ ...SIGNED_IN, connectionHost: null });
  render(<AccountSection />);
  expect(screen.queryByTestId("official-card")).toBeNull();
  expect(headings()).toEqual(["Current account", "Public profile"]);
  expect(signedOn()).toBe("Official cloud");
});

it("falls back to the name of the fork's instance when the host is not known", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, connectionHost: null });
  render(<AccountSection />);
  expect(signedOn()).toBe(HOSTED_LABEL);
});

it("takes the first letter of the address when there is no name", () => {
  state.settings.mockReturnValue({ ...SIGNED_IN, name: {}, email: "grace@example.com" });
  const view = render(<AccountSection />);
  expect(screen.getByText("G")).toBeInTheDocument();
  expect(screen.getAllByText("grace@example.com")).toHaveLength(1);
  view.unmount();

  state.settings.mockReturnValue({ ...SIGNED_IN, name: {}, email: "" });
  render(<AccountSection />);
  expect(screen.getByText("?")).toBeInTheDocument();
});

it("keeps the signed-out card, with no account to show", () => {
  state.settings.mockReturnValue({ enabled: true, signedIn: false });
  render(<AccountSection />);
  expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Current account" })).toBeNull();
  expect(screen.queryByTestId("official-card")).toBeNull();
});

// The profile card names what its switch does — being on the leaderboard —
// and where the profile page is.
describe("the profile page", () => {
  const viewPage = () => screen.getByRole("link", { name: copy("settings.account.viewPublicProfile") });

  it("gives its address on this site, to open and to copy", async () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
    render(<AccountSection />);
    expect(viewPage()).toHaveAttribute("href", "https://token.lcean.com/u/profile-user");
    expect(viewPage()).toHaveAttribute("target", "_blank");
    expect(screen.getByText(copy("settings.account.publicProfileLink"))).toBeInTheDocument();
    expect(screen.getByText("https://token.lcean.com/u/profile-user")).toBeInTheDocument();
    expect(screen.getByText(copy("settings.account.publicProfileHint"))).toBeInTheDocument();

    // A deployment's own address, as the app's server names it.
    cleanup();
    window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE, dashboardUrl: "https://boards.example.com/" };
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
    render(<AccountSection />);
    expect(viewPage()).toHaveAttribute("href", "https://boards.example.com/u/profile-user");
  });

  it("copies its address", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    try {
      state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: true, signOut: state.signOut });
      render(<AccountSection />);
      await act(async () => { screen.getByRole("button", { name: copy("settings.account.copyProfileLink") }).click(); });
      expect(writeText).toHaveBeenCalledWith("https://token.lcean.com/u/profile-user");
      expect(screen.getByText(copy("settings.account.copied"))).toBeInTheDocument();
    } finally {
      delete navigator.clipboard;
    }
  });

  it("is not offered, and is said so, when the server has no public profile pages", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: false, signOut: state.signOut });
    render(<AccountSection />);
    expect(screen.getByText(copy("settings.account.publicProfileUnavailable"))).toBeInTheDocument();
    expect(screen.queryByText(copy("settings.account.publicProfileHint"))).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeDisabled();
    expect(screen.queryByRole("link", { name: copy("settings.account.viewPublicProfile") })).not.toBeInTheDocument();
    expect(screen.queryByText(/token\.lcean\.com\/u\//)).not.toBeInTheDocument();
  });

  it("is not offered before the server has said whether it has public profile pages", () => {
    state.settings.mockReturnValue({ ...SIGNED_IN, publicProfileAvailable: undefined, profileLoading: true, signOut: state.signOut });
    render(<AccountSection />);
    expect(screen.queryByRole("link", { name: copy("settings.account.viewPublicProfile") })).not.toBeInTheDocument();
    expect(screen.queryByText(copy("settings.account.publicProfileUnavailable"))).not.toBeInTheDocument();
    expect(screen.getByText(copy("settings.account.publicProfileHint"))).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: copy("settings.account.showOnLeaderboard") })).toBeDisabled();
  });
});
