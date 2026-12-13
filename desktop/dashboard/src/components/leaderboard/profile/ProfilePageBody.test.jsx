import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfilePageBody, ProfilePageSkeleton } from "./ProfilePageBody.jsx";
import { ProfileModelsChart, ProfileToolsList, shareLabel } from "./ProfileBreakdowns.jsx";

const viewer = vi.hoisted(() => ({ id: "another-user" }));
const instance = vi.hoisted(() => ({ embed: false }));
vi.mock("../../../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => ({ signedIn: Boolean(viewer.id), user: viewer.id ? { id: viewer.id } : null }),
}));
vi.mock("../../../hooks/use-instance-function.js", () => ({ useInstanceFunction: () => instance.embed }));
vi.mock("../../../ui/dashboard/components/LikeButton.jsx", () => ({
  LikeButton: () => <button type="button">{"like"}</button>,
}));
vi.mock("../../../ui/dashboard/components/ActivityHeatmap.jsx", () => ({
  ActivityHeatmap: () => <div data-testid="heatmap" />,
}));
vi.mock("../../../ui/achievements/AchievementsSection.jsx", () => ({
  AchievementsSection: ({ achievements }) => (
    <ul data-testid="achievements">{achievements.map((badge) => <li key={badge.id}>{badge.id}</li>)}</ul>
  ),
}));

// A year to the day, as the server sends it: one point a day, Sundays quiet.
const day = (offset) => new Date(Date.UTC(2026, 11, 13 + offset)).toISOString().slice(0, 10);
const year = Array.from({ length: 365 }, (_, index) => ({
  date: day(index - 364),
  total_tokens: index % 7 === 0 ? 0 : 1000 * ((index % 5) + 1),
}));

const profile = {
  user: { user_id: "profile-user", display_name: "Dana Doe", github_url: "https://github.com/dana", rank: 3, pro_active: false },
  period: { kind: "total", from: day(-364), to: day(0) },
  totals: { source: "leaderboard_snapshot", total_tokens: 12_500_000, estimated_cost_usd: 234.5, active_days: 312, avg_per_day_usd: 0.64 },
  streak: { current_days: 5, longest_days: 40 },
  best_day: { date: "2026-10-01", total_tokens: 900_000, estimated_cost_usd: 9 },
  models: {
    count: 2,
    favorite: { model_name: "glm-5.4", total_tokens: 9_000_000 },
    breakdown: [
      {
        model_name: "glm-5.4", total_tokens: 9_000_000, estimated_cost_usd: 200,
        input_tokens: 6_000_000, output_tokens: 500_000, cached_input_tokens: 2_000_000,
        cache_creation_input_tokens: 300_000, reasoning_output_tokens: 200_000,
      },
      { model_name: "gpt-5.2", total_tokens: 3_500_000, estimated_cost_usd: 34.5 },
    ],
  },
  by_provider: [
    { source: "zcode", total_tokens: 9_000_000, estimated_cost_usd: 1, percent: 0.72 },
    { source: "dsh", total_tokens: 10_000, estimated_cost_usd: 1, percent: 0.0008 },
  ],
  heatmap: year.map((row) => ({ date: row.date, total_tokens: row.total_tokens })),
  daily_trend: year,
  badges: [],
  badges_include_unearned: false,
};

const page = (data, props = {}) => (
  <MemoryRouter>
    <ProfilePageBody data={data} currency="USD" rate={1} {...props} />
  </MemoryRouter>
);

afterEach(() => {
  viewer.id = "another-user";
  instance.embed = false;
});

describe("a profile page", () => {
  it("opens with who, the place on the board, and the four numbers the page is read by", () => {
    const { container } = render(page(profile));
    expect(screen.getByRole("heading", { level: 1, name: "Dana Doe" })).toBeInTheDocument();
    const tile = screen.getByTitle("See the leaderboard");
    expect(tile).toHaveAttribute("href", "/leaderboard");
    expect(tile).toHaveTextContent("Rank#3");
    // The third of a board is drawn in the colour of its medal.
    expect(tile.className.split(" ")).toEqual(expect.arrayContaining(["bg-orange-50"]));
    const coloured = tile.querySelectorAll(".text-orange-600");
    expect(coloured[coloured.length - 1]).toHaveTextContent("#3");

    const stats = container.querySelector("dl");
    const cells = [...stats.querySelectorAll("dd")].map((cell) => cell.textContent);
    expect(cells[0]).toMatch(/12\.5M/);
    expect(cells[0]).toContain("Total Tokens");
    expect(cells[1]).toContain("$234.50");
    expect(cells[1]).toContain("Total Cost");
    expect(cells[2]).toContain("312");
    expect(cells[2]).toContain("Active Days");
    expect(cells[3]).toContain("$0.64");
    expect(cells[3]).toContain("Avg/Day");
    expect(screen.getByText(`Totals: all time. Active days, daily average and breakdowns: ${day(-364)} to ${day(0)}.`)).toBeInTheDocument();
    expect(screen.getByText("5 days in a row")).toBeInTheDocument();
  });

  it("does not draw a place for a user the board has no row for", () => {
    render(page({ ...profile, user: { ...profile.user, rank: null } }));
    expect(screen.queryByTitle("See the leaderboard")).not.toBeInTheDocument();
  });

  it("gives the owner the ways to share the page, and the README badge only where the instance has it", () => {
    viewer.id = "profile-user";
    const { rerender } = render(page(profile, { isOwn: true }));
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy profile URL" })).toBeInTheDocument();
    // An instance deployed without the badge would give a broken image.
    expect(screen.queryByRole("button", { name: "Copy README badge" })).not.toBeInTheDocument();

    instance.embed = true;
    rerender(page(profile, { isOwn: true }));
    expect(screen.getByRole("button", { name: "Copy README badge" })).toBeInTheDocument();
    // An instance that has not answered is not one known to have it: a request
    // that got no answer once, as when the line drops, offers no broken image.
    instance.embed = null;
    rerender(page(profile, { isOwn: true }));
    expect(screen.queryByRole("button", { name: "Copy README badge" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy profile URL" })).toBeInTheDocument();
    instance.embed = true;
    // Nobody else's page offers the owner's buttons.
    rerender(page(profile, { isOwn: false }));
    expect(screen.queryByRole("button", { name: "Copy profile URL" })).not.toBeInTheDocument();
  });

  it("shows a signed-in reader the way to their own page, and a visitor the way in", () => {
    const { rerender } = render(page(profile, { viewerId: "another-user" }));
    expect(screen.getByRole("link", { name: /My profile/ })).toHaveAttribute("href", "/u/another-user");
    expect(screen.queryByRole("button", { name: "Join the leaderboard" })).not.toBeInTheDocument();

    const onSignIn = vi.fn();
    rerender(page(profile, { viewerId: null, onSignIn }));
    expect(screen.queryByRole("link", { name: /My profile/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join the leaderboard" }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it("draws no card for what the server does not have", () => {
    render(page({ ...profile, by_provider: [], models: { count: 0, breakdown: [] } }));
    for (const title of ["Tools", "Models", "Achievements"]) {
      expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
    }
    // The rest of the page is there.
    for (const title of ["Usage trend", "At a glance", "Activity"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
  });

  it("draws the achievements the server sends", () => {
    render(page({ ...profile, badges: [{ id: "token_titan", tier: 2 }] }));
    expect(screen.getByRole("heading", { name: "Achievements" })).toBeInTheDocument();
    expect(screen.getByTestId("achievements")).toHaveTextContent("token_titan");
    expect(screen.getByTestId("heatmap")).toBeInTheDocument();
  });

  it("names the figures of the page as its own: the streak with its longest, the best day, the models", () => {
    const { container } = render(page(profile));
    const overview = screen.getByRole("heading", { name: "At a glance" }).closest("section");
    expect(within(overview).getByText("Current Streak")).toBeInTheDocument();
    expect(within(overview).getByText("5 days")).toBeInTheDocument();
    expect(within(overview).getByText("Longest 40 days")).toBeInTheDocument();
    expect(within(overview).getByText("Best Day")).toBeInTheDocument();
    expect(within(overview).getByText("2026-10-01")).toBeInTheDocument();
    expect(within(overview).getByText("Most-used model")).toBeInTheDocument();
    expect(within(overview).getByText("glm-5.4")).toBeInTheDocument();
    expect(within(overview).getByText("Models used")).toBeInTheDocument();
    expect(within(overview).getByText("2")).toBeInTheDocument();
    // Every card of the page is a titled section.
    expect([...container.querySelectorAll("section h2")].map((title) => title.textContent)).toEqual([
      "Usage trend", "Tools", "Activity", "At a glance", "Models",
    ]);
  });
});

describe("the trend chart", () => {
  it("opens on months for a year, with each bar saying what it is", () => {
    render(page(profile));
    const chart = screen.getByRole("group", { name: "Usage trend" });
    const bars = within(chart).getAllByRole("img");
    // Twelve months: a year to the day has a few days of a thirteenth, which are left out.
    expect(bars).toHaveLength(12);
    expect(bars[0]).toHaveAccessibleName(/^Jan 2026: /);
    expect(bars[11]).toHaveAccessibleName(/^Dec 2026: /);
    // A month is named by the month alone on the axis, where it has one bar's width.
    const axis = chart.nextElementSibling;
    expect(axis.children[0]).toHaveTextContent(/^Jan$/);
    expect(axis.children[1]).toHaveClass("invisible");
    expect(screen.getByRole("tab", { name: "Monthly" })).toHaveAttribute("aria-selected", "true");
  });

  it("changes the range when asked", () => {
    render(page(profile));
    fireEvent.click(screen.getByRole("tab", { name: "Weekly" }));
    expect(within(screen.getByRole("group", { name: "Usage trend" })).getAllByRole("img")).toHaveLength(12);
    fireEvent.click(screen.getByRole("tab", { name: "Daily" }));
    expect(within(screen.getByRole("group", { name: "Usage trend" })).getAllByRole("img")).toHaveLength(30);
    expect(screen.getByRole("tab", { name: "Daily" })).toHaveAttribute("aria-selected", "true");
  });

  it("offers a short period only the ranges that have bars enough", () => {
    // Two weeks: two months to their name, and three weeks.
    render(page({ ...profile, daily_trend: year.slice(0, 14) }));
    expect(screen.queryByRole("tab", { name: "Monthly" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Weekly" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Usage trend" })).getAllByRole("img")).toHaveLength(14);
  });

  it("names a bar that is pointed at, and one the arrows walk to", () => {
    render(page(profile));
    const chart = screen.getByRole("group", { name: "Usage trend" });
    const bars = within(chart).getAllByRole("img");
    expect(chart).not.toHaveAttribute("aria-activedescendant");

    fireEvent.mouseEnter(bars[4]);
    expect(chart).toHaveAttribute("aria-activedescendant", bars[4].id);
    expect(chart.textContent).toContain("May 2026");

    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(chart).toHaveAttribute("aria-activedescendant", bars[5].id);
    fireEvent.keyDown(chart, { key: "End" });
    expect(chart).toHaveAttribute("aria-activedescendant", bars[11].id);
    // The month still going on says so.
    expect(chart.textContent).toContain("in progress");
    fireEvent.keyDown(chart, { key: "Home" });
    expect(chart).toHaveAttribute("aria-activedescendant", bars[0].id);
    fireEvent.mouseLeave(chart);
    expect(chart).not.toHaveAttribute("aria-activedescendant");
  });

  it("says so when the period has no usage, and draws nothing when the server sends no days", () => {
    const { rerender } = render(page({ ...profile, daily_trend: [] }));
    expect(screen.getByText("No usage in this period.")).toBeInTheDocument();
    rerender(page(profile));
    expect(screen.queryByText("No usage in this period.")).not.toBeInTheDocument();
  });
});

describe("the models of a profile", () => {
  it("names what the tokens of the models are, and only the parts there are", () => {
    const { container } = render(<ProfileModelsChart models={profile.models.breakdown} currency="USD" rate={1} />);
    const legend = screen.getByRole("list", { name: "What each model's tokens are" });
    expect([...legend.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Input", "Cached input", "Cache write", "Output", "Reasoning",
    ]);
    const rows = container.querySelectorAll("ol > li");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("glm-5.4");
    expect(rows[0]).toHaveTextContent("$200.00");
    expect(rows[1]).toHaveTextContent("gpt-5.2");
    // A model no parts are counted for is one bar.
    expect(rows[0].querySelectorAll("span[style] > span")).toHaveLength(5);
    expect(rows[1].querySelectorAll("span[style] > span")).toHaveLength(1);
  });

  it("has nothing to draw without models", () => {
    const { container } = render(<ProfileModelsChart models={[]} currency="USD" rate={1} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the tools of a profile", () => {
  it("names each tool as the board does, with its share never rounded to nothing", () => {
    const { container } = render(<ProfileToolsList tools={profile.by_provider} />);
    const rows = [...container.querySelectorAll("li")];
    expect(rows[0]).toHaveTextContent("ZCode");
    expect(rows[0]).toHaveTextContent("72%");
    expect(rows[1]).toHaveTextContent("DeepSeek Harness");
    expect(rows[1]).toHaveTextContent("<1%");
    expect(shareLabel(0)).toBe("0%");
    expect(shareLabel(0.004)).toBe("<1%");
    expect(shareLabel(0.726)).toBe("73%");
  });

  it("says there is no usage instead of an empty list", () => {
    render(<ProfileToolsList tools={[]} />);
    expect(screen.getByText("No usage this period.")).toBeInTheDocument();
  });
});

it("draws its shape while the profile is on its way", () => {
  const { container } = render(<ProfilePageSkeleton />);
  expect(screen.getByRole("status", { name: "Loading profile…" })).toBeInTheDocument();
  expect(container.querySelector("h1")).toBeNull();
  // A card for each of the page's, and none of the page's numbers.
  expect(container.querySelectorAll("[aria-hidden] > div")).toHaveLength(5);
  expect(container.textContent).toBe("");
});
