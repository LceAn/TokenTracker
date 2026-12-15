import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeaderboardProfilePage } from "./LeaderboardProfilePage.jsx";

const world = vi.hoisted(() => ({
  state: { loading: true, error: null, data: null },
  auth: { signedIn: false, loading: false, user: null },
  native: false,
  openLoginModal: vi.fn(),
  body: vi.fn(),
  ask: vi.fn(),
}));
vi.mock("../components/leaderboard/LeaderboardProfileModal.jsx", () => ({
  ProfileFailure: ({ error }) => <p>{error === "unavailable" ? "This server has no public profile pages." : "Failed to load profile."}</p>,
  useLeaderboardProfileData: (args) => { world.ask(args); return world.state; },
}));
vi.mock("../components/leaderboard/profile/ProfilePageBody.jsx", () => ({
  ProfilePageBody: (props) => { world.body(props); return <p data-testid="body">{props.data.user.display_name}</p>; },
  ProfilePageSkeleton: () => <p role="status">{"Loading profile…"}</p>,
}));
vi.mock("../hooks/useTheme.js", () => ({ useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme: () => {} }) }));
vi.mock("../ui/foundation/ThemeToggle.jsx", () => ({ ThemeToggle: () => null }));
vi.mock("../components/InsforgeUserHeaderControls.jsx", () => ({ InsforgeUserHeaderControls: () => <button type="button">{"account"}</button> }));
vi.mock("../ui/components/HeaderGithubStar.jsx", () => ({ HeaderGithubStar: () => null }));
vi.mock("../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: world.openLoginModal }) }));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => world.auth }));
vi.mock("metal-fx", () => ({ MetalFx: ({ children }) => <div>{children}</div> }));
vi.mock("../lib/native-bridge.js", () => ({ isNativeApp: () => world.native }));

const profile = { user: { user_id: "ada", display_name: "Ada" } };
const page = () => render(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);

afterEach(() => {
  world.state = { loading: true, error: null, data: null };
  world.auth = { signedIn: false, loading: false, user: null };
  world.native = false;
  world.body.mockClear();
  world.ask.mockClear();
});

describe("a profile page", () => {
  it("shows its shape while the profile is on its way", () => {
    page();
    expect(screen.getByRole("status")).toHaveTextContent("Loading profile…");
    expect(screen.queryByTestId("body")).not.toBeInTheDocument();
  });

  it("tells a profile that is not public from a server that has no such pages, and the way back from either", () => {
    world.state = { loading: false, error: null, data: null };
    const { rerender } = page();
    expect(screen.getByRole("status")).toHaveTextContent("This profile is not public.");
    expect(screen.getAllByRole("link", { name: "Leaderboard" })[0]).toHaveAttribute("href", "/leaderboard");
    world.state = { loading: false, error: "unavailable", data: null };
    rerender(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("This server has no public profile pages.");
    world.state = { loading: false, error: "boom", data: null };
    rerender(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load profile.");
  });

  it("tells the body whose page it is, and who is reading", () => {
    world.state = { loading: false, error: null, data: profile };
    world.auth = { signedIn: true, loading: false, user: { id: "grace" } };
    const { rerender } = page();
    expect(screen.getByTestId("body")).toHaveTextContent("Ada");
    expect(world.body).toHaveBeenLastCalledWith(expect.objectContaining({ data: profile, isOwn: false, viewerId: "grace", onSignIn: world.openLoginModal }));
    world.auth = { signedIn: true, loading: false, user: { id: "ada" } };
    rerender(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);
    expect(world.body).toHaveBeenLastCalledWith(expect.objectContaining({ isOwn: true, viewerId: "ada" }));
    world.auth = { signedIn: false, loading: false, user: null };
    rerender(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);
    expect(world.body).toHaveBeenLastCalledWith(expect.objectContaining({ isOwn: false, viewerId: null }));
  });

  it("offers the app to a reader in a browser, and not to one already in it", () => {
    world.state = { loading: false, error: null, data: profile };
    const { rerender } = page();
    expect(screen.getByRole("link", { name: "Download" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    world.native = true;
    rerender(<MemoryRouter><LeaderboardProfilePage userId="ada" /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: "Download" })).not.toBeInTheDocument();
    // The brand names the edition the reader has landed on: once as the mark
    // alone for a phone, once with its name.
    const brand = screen.getAllByRole("link", { name: "Token Tracker Community edition" });
    expect(brand).toHaveLength(2);
    expect(brand[1]).toHaveAttribute("href", "/landing");
  });

  // Upstream's: the period a shared link names is asked for, and kept in the way back.
  it.each([
    ["?period=week", "week"],
    ["?period=month", "month"],
    ["?ref=share", "total"],
    ["?period=other", "total"],
  ])("keeps the period a shared link names (%s) in what it asks for and in the way back", (search, period) => {
    world.state = { loading: false, error: null, data: profile };
    render(
      <MemoryRouter initialEntries={["/u/ada" + search]}>
        <LeaderboardProfilePage userId="ada" />
      </MemoryRouter>,
    );
    expect(world.ask).toHaveBeenLastCalledWith({ userId: "ada", period, accessToken: null });
    expect(screen.getAllByRole("link", { name: "Leaderboard" })[0]).toHaveAttribute(
      "href",
      period === "total" ? "/leaderboard" : "/leaderboard?period=" + period,
    );
  });
});
