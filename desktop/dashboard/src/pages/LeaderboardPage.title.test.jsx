import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getLeaderboard } from "../lib/api";
import { LeaderboardPage } from "./LeaderboardPage.jsx";

// This fork: the badge worn as a title, on the rows of the board. The page's
// own tests stand in for its data the same way; this file is for the one thing
// a row says of a name besides the name.
vi.mock("../lib/api", () => ({
  getLeaderboard: vi.fn(),
  refreshLeaderboard: vi.fn(),
  getPublicVisibility: () => new Promise(() => {}),
}));
vi.mock("../lib/cloud-sync", () => ({ runCloudUsageSyncNow: vi.fn() }));
vi.mock("../lib/config", () => ({
  getLeaderboardBaseUrl: () => "https://edge.example",
  REPO_URL: "https://github.com/LceAn/TokenTracker",
}));
vi.mock("../lib/mock-data", () => ({ isMockEnabled: () => false }));
vi.mock("../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: vi.fn() }) }));
vi.mock("../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({ signedIn: true, loading: false, user: { id: "user-1" } }),
}));
vi.mock("../hooks/useCurrency.js", () => ({ useCurrency: () => ({ currency: "USD", rate: 1 }) }));
vi.mock("../hooks/use-community-stats.js", () => ({
  useCommunityStats: () => ({ status: "ready", tokenFloor: 1000, totalEntries: 3 }),
}));
vi.mock("../components/leaderboard/CommunityStatsModal.jsx", () => ({ CommunityStatsModal: () => null }));
vi.mock("../components/LeaderboardSkeleton.jsx", () => ({
  LeaderboardSkeleton: () => <div data-testid="leaderboard-skeleton" />,
  LeaderboardToolsSkeleton: () => <div data-testid="leaderboard-tools-skeleton" />,
}));
vi.mock("../components/LeaderboardAvatar.jsx", () => ({
  LeaderboardAvatar: ({ displayName }) => <span data-testid="avatar">{displayName}</span>,
}));

const entry = (rank, user_id, display_name, extra = {}) => ({
  rank, user_id, display_name, total_tokens: 1000 * (4 - rank), estimated_cost_usd: 1, ...extra,
});
const badges = [{ id: "streak", tier: 2 }, { id: "multitool", tier: 1 }];

describe("the title a user wears, on the board (this fork)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    getLeaderboard.mockReset();
  });

  it("stands beside the name of the row of the user who wears it, and beside nobody else's", async () => {
    getLeaderboard.mockResolvedValue({
      entries: [
        entry(1, "wearer", "Wearer", { badge_title: { id: "streak", tier: 2 }, badges }),
        entry(2, "bare", "Bare", { badge_title: null, badges }),
        entry(3, "odd", "Odd", { badge_title: { id: "no_such_badge", tier: 2 }, badges }),
      ],
      me: null, page: 1, total_pages: 1, total_entries: 3, from: null, to: null, generated_at: null,
    });
    const { container } = render(
      <MemoryRouter initialEntries={["/leaderboard"]}>
        <LeaderboardPage auth={null} signedIn={true} sessionSoftExpired={false} />
      </MemoryRouter>,
    );
    await screen.findAllByText("Wearer");
    const chips = [...container.querySelectorAll("[data-badge-title]")];
    // Once in the table's row and once in a phone's, and nowhere for the other two users.
    expect(chips.map((chip) => chip.getAttribute("data-badge-title"))).toEqual(["streak", "streak"]);
    // In the user's own row of the table, beside the name — the row is the one that holds it.
    const row = chips.map((chip) => chip.closest("tr")).find(Boolean);
    expect(row).not.toBeNull();
    expect(row.textContent).toContain("Wearer");
    expect(row.textContent).not.toContain("Bare");
    // What it says of itself.
    expect(chips[0].getAttribute("title")).toBe("Worn as title · On Fire · Silver");
  });

  it("stands beside the signed-in user's own pinned row too", async () => {
    getLeaderboard.mockResolvedValue({
      entries: [entry(1, "other", "Other", { badges })],
      me: { rank: 40, user_id: "user-1", total_tokens: "12", badges, badge_title: { id: "multitool", tier: 1 } },
      page: 1, total_pages: 40, total_entries: 800, from: null, to: null, generated_at: null,
    });
    const { container } = render(
      <MemoryRouter initialEntries={["/leaderboard"]}>
        <LeaderboardPage auth={null} signedIn={true} sessionSoftExpired={false} />
      </MemoryRouter>,
    );
    await screen.findAllByText("Other");
    const chip = container.querySelector('[data-badge-title="multitool"]');
    expect(chip).not.toBeNull();
    expect(chip.closest("tr").textContent).toMatch(/^40/);
  });

  it("is nowhere when nobody wears one", async () => {
    getLeaderboard.mockResolvedValue({
      entries: [entry(1, "bare", "Bare", { badges })],
      me: null, page: 1, total_pages: 1, total_entries: 1, from: null, to: null, generated_at: null,
    });
    const { container } = render(
      <MemoryRouter initialEntries={["/leaderboard"]}>
        <LeaderboardPage auth={null} signedIn={true} sessionSoftExpired={false} />
      </MemoryRouter>,
    );
    await screen.findAllByText("Bare");
    expect(container.querySelector("[data-badge-title]")).toBeNull();
  });
});
