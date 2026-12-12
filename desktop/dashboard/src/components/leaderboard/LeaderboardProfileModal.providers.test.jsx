import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ProfileContent } from "./LeaderboardProfileModal.jsx";

vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => ({ signedIn: true, user: { id: "another-user" } }) }));
vi.mock("../../ui/dashboard/components/LikeButton.jsx", () => ({ LikeButton: () => null }));
vi.mock("../../ui/dashboard/components/TrendMonitorZoomModal", () => ({ TrendMonitorZoomModal: () => null }));

const profile = {
  user: { user_id: "profile-user", display_name: "Dana Doe", github_url: "https://github.com/dana", rank: 2 },
  totals: {}, streak: {}, models: {}, heatmap: [], badges: [], period: {},
};

describe("the provider list of a profile", () => {
  it("names each tool as the board does, in a column as wide as the longest of the names", () => {
    const { container } = render(<MemoryRouter><ProfileContent data={{ ...profile, by_provider: [
      { source: "zcode", total_tokens: 300, percent: .6 },
      { source: "dsh", total_tokens: 200, percent: .4 },
      { source: "trae-cn", total_tokens: 100, percent: .2 },
    ] }} currency="USD" rate={1} /></MemoryRouter>);
    // On a self-hosted instance every tool is under its own name; none of these is folded into "other".
    expect(screen.getByText("ZCode")).toBeInTheDocument();
    expect(screen.getByText("TRAE Work CN")).toBeInTheDocument();
    const name = screen.getByText("DeepSeek Harness");
    expect(name).toBeInTheDocument();
    // The rows are one grid, so that a name is not wrapped to a width fixed
    // before the list knew how long the names are.
    const list = name.closest("ul");
    expect(list.className.split(" ")).toEqual(expect.arrayContaining(["grid"]));
    expect(list.className).toMatch(/minmax\(5rem,max-content\)/);
    expect(name.className.split(" ")).toEqual(expect.arrayContaining(["max-w-32"]));
    expect(container.querySelectorAll("li.contents")).toHaveLength(3);
  });
});
