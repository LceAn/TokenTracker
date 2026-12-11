import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppLayout } from "./Sidebar.jsx";

// The sidebar as the community edition arranges it, and the choice between
// that and the layout upstream draws. The names are fixed here so the tests
// read the same as the page does.
const LABELS = {
  "nav.group.general": "General",
  "nav.group.tools": "Tools",
  "nav.group.account": "Account",
  "nav.usage": "Usage",
  "nav.sessions": "Sessions",
  "nav.limits": "Limits",
  "nav.leaderboard": "Leaderboard",
  "nav.achievements": "Achievements",
  "nav.widgets": "Widgets",
  "nav.pet": "Desktop pet",
  "nav.skills": "Skills",
  "nav.ip_check": "IP check",
  "nav.service_status": "Service status",
  "nav.settings": "Settings",
  "nav.account": "Account page",
  "nav.expand": "Expand sidebar",
  "nav.collapse": "Collapse sidebar",
  "nav.menu": "Open navigation menu",
  "nav.close_menu": "Close navigation menu",
  "nav.aside_label": "Main navigation",
  "nav.nav_label": "Primary navigation",
  "nav.brand.edition": "Community edition",
  "nav.brand.title": "The community edition of Token Tracker",
  "shared.github.star": "Star",
  "shared.app_name": "Token Tracker",
};

const updatesMock = vi.hoisted(() => ({ update: null, openUpdates: vi.fn() }));

vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => updatesMock,
}));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));

vi.mock("../../hooks/useTheme.js", () => ({
  useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: vi.fn() }),
}));

vi.mock("../../hooks/useLocale.js", () => ({
  useLocale: () => ({ resolvedLocale: "en" }),
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeApp: () => false,
  isNativeEmbed: () => false,
  isNativeWindowsApp: () => false,
  isNativeLinuxApp: () => false,
}));

vi.mock("../dashboard/util/should-fetch-github-stars.js", () => ({
  shouldFetchGithubStars: () => false,
}));

vi.mock("../../components/InsforgeUserHeaderControls.jsx", () => ({
  InsforgeUserHeaderControls: () => <button type="button" aria-label="Account control" />,
}));

const CHOICE = "tt.sidebarLayout.v1";
const BRAND = 'nav.brand.label:{"name":"Token Tracker","edition":"Community edition"}';
const STAR = "Star on GitHub";
const AVAILABLE = 'updates.sidebar.available:{"version":"v2.1.0"}';

// True when the first element comes before the second in the document.
const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

// The whole layout with the sidebar's choice set beforehand. What is stored
// for the choice decides which arrangement is drawn, so the sidebar itself
// never has to be told apart from the other one by the test.
function renderSidebar({ layout = "community", route = "/settings", stored = {} } = {}) {
  window.localStorage.clear();
  Object.entries(stored).forEach(([key, value]) => {
    window.localStorage.setItem(key, value);
  });
  window.localStorage.setItem(CHOICE, layout);
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <AppLayout>
        <main />
      </AppLayout>
    </MemoryRouter>,
  );
  const sidebar = view.container.querySelector("#app-sidebar");
  const control = (scope) => within(scope).getByRole("button", { name: "Account control" });
  return { ...view, sidebar, nav: sidebar.querySelector("nav"), account: () => control(sidebar) };
}

describe("the sidebar's community layout", () => {
  beforeEach(() => {
    updatesMock.update = null;
    updatesMock.openUpdates.mockReset();
  });

  it("is what a machine shows before anyone chooses", () => {
    window.localStorage.clear();
    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <AppLayout>
          <main />
        </AppLayout>
      </MemoryRouter>,
    );
    const sidebar = screen.getByRole("complementary", { name: "Main navigation" });
    expect(within(sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("names the app and its edition above the star and the pages, with the account at the bottom", () => {
    const { sidebar, nav, account } = renderSidebar();

    const brand = within(sidebar).getByRole("link", { name: BRAND });
    expect(brand).toHaveAttribute("href", "/landing");
    expect(brand).toHaveTextContent("Token Tracker");
    expect(brand).toHaveTextContent("Community edition");

    const star = within(sidebar).getByRole("link", { name: STAR });
    expect([
      precedes(brand, star),
      precedes(star, nav),
      precedes(nav, account()),
    ]).toEqual([true, true, true]);
  });

  it("puts an update beside the star, so its arrival moves nothing", () => {
    updatesMock.update = { tag: "v2.1.0" };
    const { sidebar } = renderSidebar();

    const actions = sidebar.querySelector(".tt-sidebar-brand-actions");
    const star = within(actions).getByRole("link", { name: STAR });
    expect(precedes(star, within(actions).getByRole("button", { name: AVAILABLE }))).toBe(true);
  });

  it("keeps the account beside the theme at the bottom, without a second star", () => {
    const { sidebar, account } = renderSidebar();

    expect(within(sidebar).getAllByRole("link", { name: STAR })).toHaveLength(1);
    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    expect(bottom).toContainElement(account());
    expect(within(bottom).getByRole("button", { name: "settings.appearance.theme.label" })).toBeInTheDocument();
    expect(within(bottom).queryByRole("link")).toBeNull();
  });

  it("is down to the icon once the sidebar is collapsed, and the star joins the bottom as an icon", async () => {
    const user = userEvent.setup();
    const { sidebar } = renderSidebar();
    await act(async () => user.click(within(sidebar).getByRole("button", { name: "Collapse sidebar" })));

    const brand = within(sidebar).getByRole("link", { name: BRAND });
    expect(brand).not.toHaveTextContent("Community edition");
    expect(brand.querySelector("img")).toHaveAttribute("src", "/app-icon.png");

    const star = within(sidebar.querySelector(".tt-sidebar-utilities")).getByRole("link", { name: STAR });
    expect(star).not.toHaveTextContent("Star");
  });

  it("closes the drawer with the button beside the brand", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const brand = within(drawer).getByRole("link", { name: BRAND });
    const row = brand.closest(".tt-sidebar-brand-row");
    const close = within(row).getByRole("button", { name: "Close navigation menu" });
    expect(document.activeElement).toBe(close);

    await act(async () => user.click(close));
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
  });
});

describe("the choice between the two layouts", () => {
  beforeEach(() => {
    updatesMock.update = null;
    updatesMock.openUpdates.mockReset();
  });

  it("shows the layout upstream draws when that is chosen: no brand, the account at the top", () => {
    const { sidebar, nav, account } = renderSidebar({ layout: "official" });

    expect(within(sidebar).queryByRole("link", { name: BRAND })).toBeNull();
    expect(sidebar.querySelector(".tt-sidebar-brand-row")).toBeNull();
    expect(precedes(account(), nav)).toBe(true);

    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    expect(bottom).not.toContainElement(account());
    expect(within(bottom).getByRole("link", { name: STAR })).toBeInTheDocument();
  });

  it("falls back to the community layout for a value it does not know", () => {
    const { sidebar } = renderSidebar({ layout: "something-else" });
    expect(within(sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("follows a change made while it is open", () => {
    const { sidebar } = renderSidebar();
    expect(within(sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();

    act(() => {
      window.localStorage.setItem(CHOICE, "official");
      window.dispatchEvent(new CustomEvent("tt:sidebar-layout-changed", { detail: "official" }));
    });
    expect(within(sidebar).queryByRole("link", { name: BRAND })).toBeNull();

    act(() => {
      window.localStorage.setItem(CHOICE, "community");
      window.dispatchEvent(new CustomEvent("tt:sidebar-layout-changed", { detail: "community" }));
    });
    expect(within(sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("follows a change made in another window", () => {
    const { sidebar } = renderSidebar({ layout: "official" });

    act(() => {
      window.localStorage.setItem(CHOICE, "community");
      window.dispatchEvent(Object.assign(new Event("storage"), { key: CHOICE, newValue: "community" }));
    });
    expect(within(sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("names the app in the phone's top bar with the mark in the community layout only", () => {
    renderSidebar();
    renderSidebar({ layout: "official" });
    const bars = screen.getAllByRole("button", { name: "Open navigation menu" }).map((menu) => menu.parentElement);
    const brands = bars.map((bar) => within(bar).getByRole("link", { name: /Token Tracker/ }));

    expect(brands[0]).toHaveTextContent("Community edition");
    expect(brands[1]).not.toHaveTextContent("Community edition");
    expect(brands[1]).toHaveTextContent("Token Tracker");
  });
});

// What the two layouts share must not drift apart: the community layout
// repeats a little of upstream's markup so that Sidebar.jsx can stay as
// upstream wrote it, and these say when upstream's copy changes.
describe("what the community layout shares with the original", () => {
  beforeEach(() => {
    updatesMock.update = null;
    updatesMock.openUpdates.mockReset();
  });

  const pagesChosen = {
    "tt.sidebarNav.v1": JSON.stringify({ hidden: ["pet", "skills"] }),
  };

  it.each([
    ["by default, with one page active", { route: "/limits" }],
    ["as this machine chose them", { route: "/settings?section=account", stored: pagesChosen }],
  ])("lists the pages as the original layout does, %s", (_case, settings) => {
    const original = renderSidebar({ layout: "official", ...settings });
    const community = renderSidebar({ layout: "community", ...settings });

    // Said first, so that equality below is of lists and not of two blanks.
    expect(within(original.nav).getAllByRole("link").length).toBeGreaterThan(5);
    expect(community.nav.outerHTML).toBe(original.nav.outerHTML);
  });

  it("draws the collapse control as the original layout does, expanded and collapsed", async () => {
    const user = userEvent.setup();
    const original = renderSidebar({ layout: "official" });
    const community = renderSidebar({ layout: "community" });
    const control = (sidebar) => sidebar.querySelector(".tt-sidebar-toggle").outerHTML;

    expect(control(community.sidebar)).toBe(control(original.sidebar));

    await act(async () => user.click(within(community.sidebar).getByRole("button", { name: "Collapse sidebar" })));
    await act(async () => user.click(within(original.sidebar).getByRole("button", { name: "Collapse sidebar" })));

    expect(control(community.sidebar)).toBe(control(original.sidebar));
    expect(community.nav.outerHTML).toBe(original.nav.outerHTML);
  });

  it("draws the drawer's close button as the original layout does", async () => {
    const user = userEvent.setup();
    renderSidebar({ layout: "official" });
    renderSidebar({ layout: "community" });
    const menus = screen.getAllByRole("button", { name: "Open navigation menu" });
    await act(async () => user.click(menus[0]));
    await act(async () => user.click(menus[1]));

    const [original, community] = screen.getAllByRole("dialog", { name: "Main navigation" });
    expect(community.querySelector(".tt-sidebar-toggle").outerHTML).toBe(original.querySelector(".tt-sidebar-toggle").outerHTML);
    expect(community.querySelector("nav").outerHTML).toBe(original.querySelector("nav").outerHTML);
  });
});
