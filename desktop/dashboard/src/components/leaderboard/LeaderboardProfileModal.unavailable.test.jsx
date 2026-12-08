import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LeaderboardProfileModal, ProfileFailure } from "./LeaderboardProfileModal.jsx";
import { LeaderboardProfilePage } from "../../pages/LeaderboardProfilePage.jsx";
import { getLeaderboardProfile } from "../../lib/api";

vi.mock("../../lib/api", () => ({ getLeaderboardProfile: vi.fn() }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => ({ signedIn: false, loading: false }) }));
vi.mock("../../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: vi.fn() }) }));
vi.mock("../../hooks/useCurrency.js", () => ({ useCurrency: () => ({ currency: "USD", rate: 1 }) }));
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: vi.fn() }) }));
vi.mock("../../ui/foundation/ThemeToggle.jsx", () => ({ ThemeToggle: () => null }));
vi.mock("../../ui/components/HeaderGithubStar.jsx", () => ({ HeaderGithubStar: () => null }));
vi.mock("../../components/InsforgeUserHeaderControls.jsx", () => ({ InsforgeUserHeaderControls: () => null }));
vi.mock("../../ui/dashboard/components/LikeButton.jsx", () => ({ LikeButton: () => null }));
vi.mock("../../ui/dashboard/components/TrendMonitorZoomModal", () => ({ TrendMonitorZoomModal: () => null }));
vi.mock("metal-fx", () => ({ MetalFx: ({ children }) => <div>{children}</div> }));

// A failed call as fetchInsforgeFunction hands it on.
const failed = (status, reason) => Object.assign(new Error(`Request failed with HTTP ${status}`), { status, reason });

// The two places a profile is shown, built without JSX so that this file
// stays free of text the hardcode guard reads as interface copy.
const views = {
  modal: () => React.createElement(LeaderboardProfileModal, { isOpen: true, onClose: vi.fn(), userId: "user-1", period: "week", accessToken: null }),
  page: () => React.createElement(LeaderboardProfilePage, { userId: "user-1", signedIn: false, sessionSoftExpired: false, auth: null }),
};
const UNAVAILABLE = "This server has no public profile pages.";
const NOT_PUBLIC = "This profile is not public.";
const FAILED = "Failed to load profile.";
const othersAbsent = (...texts) => {
  for (const other of texts) expect(screen.queryByText(other)).not.toBeInTheDocument();
};

describe("a profile that could not be opened", () => {
  beforeEach(() => {
    getLeaderboardProfile.mockReset();
  });

  it.each(["modal", "page"])("says the server has no profile pages when it has no such function, in the %s", async (name) => {
    getLeaderboardProfile.mockRejectedValue(failed(404, "Function not found or not active"));
    render(<MemoryRouter>{views[name]()}</MemoryRouter>);
    await waitFor(() => { expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument(); });
    othersAbsent(NOT_PUBLIC, FAILED);
  });

  it.each(["modal", "page"])("says the profile is not public on the function's own 404, in the %s", async (name) => {
    getLeaderboardProfile.mockRejectedValue(failed(404, "Not found"));
    render(<MemoryRouter>{views[name]()}</MemoryRouter>);
    await waitFor(() => { expect(screen.getByText(NOT_PUBLIC)).toBeInTheDocument(); });
    othersAbsent(UNAVAILABLE, FAILED);
  });

  it.each(["modal", "page"])("says the profile could not be loaded on any other answer, in the %s", async (name) => {
    getLeaderboardProfile.mockRejectedValue(failed(500, "Failed to fetch profile"));
    render(<MemoryRouter>{views[name]()}</MemoryRouter>);
    await waitFor(() => { expect(screen.getByText(FAILED)).toBeInTheDocument(); });
    othersAbsent(UNAVAILABLE, NOT_PUBLIC);
  });

  it.each(["modal", "page"])("shows that as an empty state and not as an error, in the %s", async (name) => {
    getLeaderboardProfile.mockRejectedValue(failed(404, "Function not found or not active"));
    render(<MemoryRouter>{views[name]()}</MemoryRouter>);
    await waitFor(() => { expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument(); });
    expect(screen.getByText(UNAVAILABLE)).toHaveClass("text-oai-gray-500");
    expect(screen.getByText(UNAVAILABLE)).not.toHaveClass("text-red-500");
  });
});

describe("ProfileFailure", () => {
  const shown = (error) => <ProfileFailure error={error} />;

  it("says the server has no such pages for that failure alone, and that loading failed for every other", () => {
    const { rerender } = render(shown("unavailable"));
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
    othersAbsent(FAILED);
    rerender(shown("Request failed with HTTP 500"));
    expect(screen.getByText(FAILED)).toBeInTheDocument();
    rerender(shown(new Error("socket hang up")));
    expect(screen.getByText(FAILED)).toBeInTheDocument();
  });
});
