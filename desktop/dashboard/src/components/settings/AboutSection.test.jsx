import React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AboutSection } from "./AboutSection.jsx";

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));

vi.mock("./FeatureGuide.jsx", () => ({
  FeatureGuide: () => <div data-testid="feature-guide" />,
}));

vi.mock("./PullRequestsPage.jsx", () => ({
  PullRequestsPage: ({ active }) => <div data-testid="pull-requests" data-active={String(active)} />,
}));

vi.mock("./RoadmapPage.jsx", () => ({
  RoadmapPage: () => <div data-testid="roadmap" />,
}));

vi.mock("./UpdatesSettings.jsx", () => ({
  UpdatesSettings: () => <div data-testid="updates-settings" />,
}));

const updatesMock = vi.hoisted(() => ({ update: null, openUpdates: vi.fn() }));
vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => updatesMock,
}));

const CONTRIBUTORS = [
  {
    login: "xiufengsun",
    html_url: "https://github.com/xiufengsun",
    avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
    contributions: 742,
    type: "User",
  },
  {
    login: "LceAn",
    html_url: "https://github.com/LceAn",
    avatar_url: "https://avatars.githubusercontent.com/u/2?v=4",
    contributions: 96,
    type: "User",
  },
  {
    login: "late-comer",
    html_url: "https://github.com/late-comer",
    avatar_url: "https://avatars.githubusercontent.com/u/4?v=4",
    contributions: 130,
    type: "User",
  },
  {
    login: "dependabot[bot]",
    html_url: "https://github.com/apps/dependabot",
    avatar_url: "https://avatars.githubusercontent.com/u/3?v=4",
    contributions: 40,
    type: "Bot",
  },
];

function contributor(login, contributions, index) {
  return {
    login,
    html_url: `https://github.com/${login}`,
    avatar_url: `https://avatars.githubusercontent.com/u/${index}?v=4`,
    contributions,
    type: "User",
  };
}

function mockFetchSuccess(entries = CONTRIBUTORS) {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(entries),
  });
}

// The address About was opened at, shown so a test can read what a click wrote.
function Address() {
  const { pathname, search } = useLocation();
  // A span rather than an output element, which would add a second status region.
  return <span data-testid="address">{pathname + search}</span>;
}

function AtAbout({ entry = "/settings?section=about", children }) {
  return (
    <MemoryRouter initialEntries={[entry]}>
      {children}
      <Address />
    </MemoryRouter>
  );
}

describe("AboutSection", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = mockFetchSuccess();
    vi.stubGlobal("fetch", fetchMock);
    updatesMock.update = null;
    updatesMock.openUpdates.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("introduces the fork with its version, license, links and the original project", async () => {
    vi.stubEnv("VITE_UPSTREAM_VERSION", "1.5.34");
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    await act(async () => {});

    expect(screen.getByText("settings.about.intro.body")).toBeTruthy();
    expect(screen.getByText("settings.about.intro.version")).toBeTruthy();
    expect(screen.getByText("settings.about.intro.licenseMit")).toBeTruthy();
    // The fork's own number first, with the original project's number under it.
    expect(screen.getByRole("link", { name: "settings.about.intro.upstreamLink" }).title).toBe("settings.about.intro.upstreamVersion:{" + '"version":"1.5.34"}');

    const repo = screen.getByRole("link", { name: /settings.about.intro.github/i });
    expect(repo.getAttribute("href")).toBe("https://github.com/LceAn/DuneTally");
    const site = screen.getByRole("link", { name: "settings.about.intro.website" });
    expect(site.getAttribute("href")).toBe("https://token.lcean.com");
    const upstream = screen.getByRole("link", { name: "settings.about.intro.upstreamLink" });
    expect(upstream.getAttribute("href")).toBe("https://github.com/xiufengsun/TokenTracker");
  });

  it("leaves the upstream line out when the build does not say which one it carries", async () => {
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    await act(async () => {});
    expect(screen.queryByText(/settings.about.intro.upstreamVersion/)).toBeNull();
    expect(screen.getByText("settings.about.intro.upstream")).toBeTruthy();
  });

  it("opens the Updates page from its row, naming a newer release when there is one", async () => {
    updatesMock.update = { tag: "v2.1.0" };
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    await act(async () => {});

    expect(screen.getByText('updates.available:{"version":"v2.1.0"}')).toBeInTheDocument();
    await act(async () => {
      await userEvent.setup().click(screen.getByRole("button", { name: "updates.open" }));
    });

    // A page of its own under About, not the What's new dialog.
    expect(screen.getByTestId("updates-settings")).toBeInTheDocument();
    expect(screen.queryByText("settings.about.intro.body")).toBeNull();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings?section=about&view=updates");
    expect(updatesMock.openUpdates).not.toHaveBeenCalled();
  });

  it("keeps the Updates page closed until asked", async () => {
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    await act(async () => {});

    expect(screen.getByText("updates.about.hint")).toBeInTheDocument();
    expect(screen.queryByTestId("updates-settings")).toBeNull();
    expect(updatesMock.openUpdates).not.toHaveBeenCalled();
  });

  it("opens on About, with the five pages to choose from", () => {
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );

    const pages = screen.getByRole("tablist", { name: "settings.about.view.label" });
    expect(within(pages).getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "settings.about.view.about",
      "settings.about.view.updates",
      "settings.about.view.features",
      "settings.about.view.pulls",
      "settings.about.view.roadmap",
    ]);
    expect(within(pages).getByRole("tab", { name: "settings.about.view.about" })).toHaveAttribute("aria-selected", "true");
    expect(within(pages).getByRole("tab", { name: "settings.about.view.updates" })).toHaveAttribute("aria-selected", "false");
    expect(within(pages).getByRole("tab", { name: "settings.about.view.features" })).toHaveAttribute("aria-selected", "false");
    expect(within(pages).getByRole("tab", { name: "settings.about.view.pulls" })).toHaveAttribute("aria-selected", "false");
    expect(within(pages).getByRole("tab", { name: "settings.about.view.roadmap" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("settings.about.intro.body")).toBeInTheDocument();
    expect(screen.queryByTestId("feature-guide")).toBeNull();
    expect(screen.queryByTestId("pull-requests")).toBeNull();
    expect(screen.queryByTestId("roadmap")).toBeNull();
    expect(screen.queryByTestId("updates-settings")).toBeNull();
  });

  it("opens straight onto the Updates page from its address, and back to About without one", async () => {
    render(
      <AtAbout entry="/settings?section=about&view=updates">
        <AboutSection />
      </AtAbout>,
    );

    expect(screen.getByTestId("updates-settings")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "settings.about.view.updates" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("settings.about.intro.body")).toBeNull();

    await act(async () => {
      await userEvent.setup().click(screen.getByRole("tab", { name: "settings.about.view.about" }));
    });

    expect(screen.queryByTestId("updates-settings")).toBeNull();
    expect(screen.getByText("settings.about.intro.body")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings?section=about");
  });

  it("switches to the feature guide and back, writing the page into the address", async () => {
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    const user = userEvent.setup();

    await act(async () => {
      await user.click(screen.getByRole("tab", { name: "settings.about.view.features" }));
    });

    expect(screen.getByTestId("feature-guide")).toBeInTheDocument();
    expect(screen.queryByText("settings.about.intro.body")).toBeNull();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings?section=about&view=features");

    await act(async () => {
      await user.click(screen.getByRole("tab", { name: "settings.about.view.about" }));
    });

    expect(screen.queryByTestId("feature-guide")).toBeNull();
    expect(screen.getByText("settings.about.intro.body")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings?section=about");
  });

  it("opens straight onto the pull request page from its address", () => {
    render(
      <AtAbout entry="/settings?section=about&view=pulls">
        <AboutSection />
      </AtAbout>,
    );

    expect(screen.getByTestId("pull-requests")).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("tab", { name: "settings.about.view.pulls" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("feature-guide")).toBeNull();
  });

  it("opens straight onto the roadmap from its address", () => {
    render(
      <AtAbout entry="/settings?section=about&view=roadmap">
        <AboutSection />
      </AtAbout>,
    );

    expect(screen.getByTestId("roadmap")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "settings.about.view.roadmap" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("pull-requests")).toBeNull();
  });

  it("opens straight onto the feature guide from its address", () => {
    render(
      <AtAbout entry="/settings?section=about&view=features">
        <AboutSection />
      </AtAbout>,
    );

    expect(screen.getByTestId("feature-guide")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "settings.about.view.features" })).toHaveAttribute("aria-selected", "true");
  });

  it("reads a page it does not know as About", () => {
    render(
      <AtAbout entry="/settings?section=about&view=elsewhere">
        <AboutSection />
      </AtAbout>,
    );

    expect(screen.queryByTestId("feature-guide")).toBeNull();
    expect(screen.getByText("settings.about.intro.body")).toBeInTheDocument();
  });

  it("defers the contributors request until the section is active", async () => {
    const { rerender } = render(
      <AtAbout>
        <AboutSection active={false} />
      </AtAbout>,
    );
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();

    rerender(
      <AtAbout>
        <AboutSection active />
      </AtAbout>,
    );
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalled();
  });

  it("loads the fork's contributors from the GitHub API, hides bots and puts the most active first", async () => {
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );

    await waitFor(() => {
      expect(screen.getByText("xiufengsun")).toBeTruthy();
    });
    const list = screen.getByRole("list");
    const chips = within(list).getAllByRole("link").map((link) => link.getAttribute("href"));
    // 742, then 130, then 96: the API's own order is not trusted.
    expect(chips).toEqual([
      "https://github.com/xiufengsun",
      "https://github.com/late-comer",
      "https://github.com/LceAn",
    ]);
    expect(screen.queryByText("dependabot[bot]")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.github.com/repos/LceAn/DuneTally/contributors?per_page=100",
      expect.objectContaining({ headers: expect.anything() }),
    );
    expect(screen.queryByText(/settings.about.contributors.topNote/)).toBeNull();
  });

  it("shows the fifteen most active contributors and says so when it had to cut the list", async () => {
    // Twenty names, in no particular order, so the cut has to follow the sort.
    const many = Array.from({ length: 20 }, (_, index) =>
      contributor(`person-${String(index).padStart(2, "0")}`, (index * 7) % 20, index),
    );
    vi.stubGlobal("fetch", mockFetchSuccess(many));
    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );

    await waitFor(() => {
      expect(screen.getByText("settings.about.contributors.topNote:" + '{"count":15}')).toBeTruthy();
    });
    const chips = within(screen.getByRole("list")).getAllByRole("link");
    expect(chips).toHaveLength(15);
    const counts = chips.map((chip) => Number(chip.querySelector(".tabular-nums")?.textContent));
    expect(counts).toEqual([19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
    expect(within(screen.getByRole("list")).queryByText("person-00")).toBeNull();

    const viewAll = screen.getByRole("link", { name: /settings.about.contributors.viewAll/i });
    expect(viewAll.getAttribute("href")).toBe("https://github.com/LceAn/DuneTally/graphs/contributors");
  });

  it("falls back to a readable message when the contributors request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));

    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe("settings.about.contributors.error");
    });
    expect(screen.getByRole("link", { name: /settings.about.contributors.viewAll/i }))
      .toBeTruthy();
  });

  it("keeps the section usable while contributors are still loading", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));

    render(
      <AtAbout>
        <AboutSection />
      </AtAbout>,
    );
    await act(async () => {});

    expect(screen.getByRole("status").textContent).toBe("settings.about.contributors.loading");
    expect(screen.getByText("settings.about.intro.body")).toBeTruthy();
  });
});
