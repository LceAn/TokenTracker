import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileContent } from "./LeaderboardProfileModal.jsx";

const viewer = vi.hoisted(() => ({ id: "another-user" }));
const instance = vi.hoisted(() => ({ embed: false }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => ({ signedIn: true, user: { id: viewer.id } }) }));
vi.mock("../../hooks/use-instance-function.js", () => ({ useInstanceFunction: () => instance.embed }));
vi.mock("../../ui/dashboard/components/LikeButton.jsx", () => ({ LikeButton: () => null }));
vi.mock("../../ui/dashboard/components/TrendMonitorZoomModal", () => ({ TrendMonitorZoomModal: () => null }));

const profile = {
  user: { user_id: "profile-user", display_name: "Dana Doe", github_url: "https://github.com/dana", rank: 2 },
  totals: {}, streak: { current_days: 12, longest_days: 47 }, best_day: { date: "2026-11-01", total_tokens: 12345 },
  models: { breakdown: [] }, by_provider: [], heatmap: [], badges: [], period: {},
};
const dialog = (data) => render(<MemoryRouter><ProfileContent data={data} currency="USD" rate={1} onClose={() => {}} /></MemoryRouter>);

afterEach(() => {
  viewer.id = "another-user";
  instance.embed = false;
});

describe("what the profile dialog leaves out, and what it says", () => {
  it("draws no heading of achievements where there are none, on the owner's own profile too", () => {
    viewer.id = "profile-user";
    dialog({ ...profile, badges: [], badges_include_unearned: true });
    expect(screen.queryByText("Achievements")).not.toBeInTheDocument();
    // What there is stays.
    expect(screen.getByText("Current Streak")).toBeInTheDocument();
  });

  it("keeps the strip of coins where the server sends them", () => {
    const { container } = dialog({ ...profile, badges: [{ id: "token_titan", tier: 1 }] });
    expect(screen.getByText("Achievements")).toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
  });

  it("offers the owner the README badge only where the instance has it", () => {
    viewer.id = "profile-user";
    const { rerender } = dialog(profile);
    expect(screen.getByRole("button", { name: "Copy profile URL" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy README badge" })).not.toBeInTheDocument();
    instance.embed = true;
    rerender(<MemoryRouter><ProfileContent data={profile} currency="USD" rate={1} onClose={() => {}} /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Copy README badge" })).toBeInTheDocument();
    // An instance that has not answered is not one known to have it.
    instance.embed = null;
    rerender(<MemoryRouter><ProfileContent data={profile} currency="USD" rate={1} onClose={() => {}} /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Copy README badge" })).not.toBeInTheDocument();
  });

  it("says the longest streak and the best day in the page's language, not in English whatever it is", () => {
    const { container } = dialog(profile);
    expect(screen.getByText("max 47")).toBeInTheDocument();
    expect(screen.getByText("2026-11-01")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\(max |\bon 2026/);
  });

  it("lines up the name, the tokens and the cost of a model", () => {
    const { container } = dialog({ ...profile, models: { breakdown: [
      { model_name: "glm-5.4", total_tokens: 1500, estimated_cost_usd: 2, input_tokens: 1000, output_tokens: 200, cached_input_tokens: 200, cache_creation_input_tokens: 50, reasoning_output_tokens: 50 },
    ] } });
    const summary = container.querySelector("summary");
    // One line: the disclosure arrow, then the name, the tokens and the cost.
    expect(summary).toHaveClass("flex");
    expect([...summary.querySelectorAll("span")].map((part) => part.textContent)).toEqual(["glm-5.4", "1.5K", "$2.00"]);
    expect(summary.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
