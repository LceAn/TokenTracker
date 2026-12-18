import React from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeaderGithubStar } from "./HeaderGithubStar.jsx";
import { RELEASE_REPO } from "../../lib/release-repo";

// The header's star button on this fork: it leads to the fork's own
// repository unless another is named, and takes its count from the public
// API. The local star service stars the original project's repository alone,
// so it is not asked. (The starring itself is tested in
// HeaderGithubStar.test.jsx, with the original project's repository named.)

const LABELS = {
  "shared.github.star": "Star",
  "shared.github.stars_count": "GitHub Stars",
  "shared.github.star_aria": "Star on GitHub",
  "shared.github.open_github": "Open GitHub",
};

vi.mock("../../lib/copy", () => ({
  copy: (key) => LABELS[key] || key,
}));

vi.mock("../../lib/local-api-auth", () => ({
  getLocalApiAuthHeaders: vi.fn(async () => ({})),
  clearLocalApiAuthToken: vi.fn(),
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeApp: () => false,
}));

describe("HeaderGithubStar on this fork", () => {
  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("leads to the fork's repository and shows the count the public API gives for it", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url === `https://api.github.com/repos/${RELEASE_REPO}`) {
        return { ok: true, status: 200, json: async () => ({ stargazers_count: 321 }) };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<HeaderGithubStar />);

    const link = await screen.findByRole("link", { name: "Star on GitHub (321)" });
    expect(link.getAttribute("href")).toBe(`https://github.com/${RELEASE_REPO}`);
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/github-star")).toBe(false);
  });
});
