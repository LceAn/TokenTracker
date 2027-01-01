import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppLayout } from "./Sidebar.jsx";
import { dispatchResetRadarUpdated, RADAR_CACHE_STORAGE_KEY } from "../../lib/reset-radar-alerts.js";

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
  "nav.rail.radar": "Radar",
  "radar.sidebar.active_aria": "Active reset signal",
  "nav.rail.ip_check": "IP",
  "nav.pet": "Desktop pet",
  "tools.nav.reset_radar": "Reset Radar",
  "nav.skills": "Skills",
  "nav.ip_check": "IP check",
  "nav.service_status": "Service status",
  "nav.settings": "Settings",
  "nav.account": "Account page",
  "nav.account_menu.profile": "Profile",
  "nav.expand": "Expand sidebar",
  "nav.collapse": "Collapse sidebar",
  "nav.menu": "Open navigation menu",
  "nav.close_menu": "Close navigation menu",
  "nav.aside_label": "Main navigation",
  "nav.nav_label": "Primary navigation",
  "nav.brand.edition": "Community edition",
  "nav.brand.title": "The community edition of Token Tracker",
  "shared.github.star": "Star",
  "shared.github.star_aria": "Star on GitHub",
  "shared.app_name": "Token Tracker",
};

const updatesMock = vi.hoisted(() => ({ update: null, enabled: true, openUpdates: vi.fn() }));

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

// A reader signed in to their account, as the sidebar is drawn for most of the time it is open.
const authMock = vi.hoisted(() => ({ enabled: true, loading: false, signedIn: true, user: { id: "reader" }, displayName: "Ada Lovelace" }));

vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({
  useInsforgeAuth: () => authMock,
}));

vi.mock("../../components/InsforgeUserHeaderControls.jsx", () => ({
  // The control as the layout sees it: it says whether it opens a menu, and opens it when pressed.
  InsforgeUserHeaderControls: ({ onPress, expanded }) => (
    <button
      type="button"
      aria-label="Account control"
      aria-haspopup={onPress ? "menu" : undefined}
      aria-expanded={onPress ? expanded : undefined}
      onClick={onPress}
    />
  ),
}));

const CHOICE = "tt.sidebarLayout.v1";
const BRAND = 'nav.brand.label:{"name":"Token Tracker","edition":"Community edition"}';
const STAR = "Star on GitHub";
const AVAILABLE = 'updates.sidebar.available:{"version":"v2.1.0"}';
const THEME = "settings.appearance.theme.label";
// The pages that stand in the account's menu in this layout, and nowhere in its list.
const IN_MENU = ["Profile", "Achievements", "Settings"];

// True when the first element comes before the second in the document.
const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

// The whole layout with the sidebar's choice set beforehand, and a line that
// says which page is open. What is stored for the choice decides which
// arrangement is drawn, so the sidebar itself never has to be told apart from
// the other one by the test.
function renderSidebar({ layout = "community", route = "/settings", stored = {} } = {}) {
  window.localStorage.clear();
  Object.entries(stored).forEach(([key, value]) => {
    window.localStorage.setItem(key, value);
  });
  window.localStorage.setItem(CHOICE, layout);
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route
          path="*"
          element={
            <AppLayout>
              <p>{"the page that is open"}</p>
            </AppLayout>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  const sidebar = view.container.querySelector("#app-sidebar");
  const control = (scope) => within(scope).getByRole("button", { name: "Account control" });
  return { ...view, sidebar, nav: sidebar.querySelector("nav"), account: () => control(sidebar) };
}

// What a control is called and what it says of its state, all that has to be
// the same wherever it stands.
const nameAndState = (scope) => {
  const button = scope.querySelector(".tt-sidebar-toggle");
  return ["aria-label", "aria-expanded", "aria-controls"].map((name) => button.getAttribute(name));
};

// The classes of a pill's face, without the ones that tell the two pills apart.
const faceOf = (scope, selector) =>
  [...scope.querySelector(selector).querySelector(".tt-sidebar-pill").classList]
    .filter((name) => !name.startsWith("tt-sidebar-") && !/^[hw]-8$/.test(name));

// The original layout's list with the account's pages taken out, their
// heading with them: what the community layout lists. A page is named by its
// text, or, once the sidebar is collapsed, by the name it says on hover.
function navigationSignature(nav) {
  return Array.from(nav.querySelectorAll("a"), link => [
    link.getAttribute("href"), link.getAttribute("aria-current"), link.getAttribute("aria-label"), link.textContent,
  ]);
}

function listWithoutAccountPages(nav) {
  const trimmed = nav.cloneNode(true);
  for (const link of [...trimmed.querySelectorAll("a")]) {
    const name = (link.getAttribute("aria-label") || link.textContent).trim();
    if (["Account page", "Achievements", "Settings"].includes(name)) link.remove();
  }
  for (const group of [...trimmed.children]) {
    if (!group.querySelector("a")) group.remove();
  }
  // Validate link destinations, names and state; upstream owns its icon markup.
  return navigationSignature(trimmed);
}

describe("the sidebar's community layout", () => {
  it.each(["community", "community-v1", "official"])("keeps live reset signals and saved navigation on the %s sidebar", (layout) => {
    const stored = {
      "tt.sidebarNav.v1": JSON.stringify({ groups: [{ id: "tools", items: ["pet", "ip-check"] }], hidden: ["skills"] }),
      "tt.interfaceStyle.v1": "material",
    };
    const { nav } = renderSidebar({ layout, stored });
    const link = within(nav).getByRole("link", { name: "Reset Radar" });
    expect(link).toHaveAttribute("href", "/reset-radar");
    expect(link).toHaveTextContent(/^Reset Radar$/);
    expect(within(nav).queryByRole("link", { name: "Skills" })).toBeNull();
    act(() => dispatchResetRadarUpdated({ events: [{ stage: "rolling_out" }] }));
    expect(link).toHaveAccessibleName(/Reset Radar,? Active reset signal/);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: RADAR_CACHE_STORAGE_KEY })));
    expect(link).toHaveAccessibleName("Reset Radar");
  });

  it("hides the cached signal while the radar page is open", () => {
    const { nav } = renderSidebar({
      route: "/reset-radar",
      stored: { [RADAR_CACHE_STORAGE_KEY]: JSON.stringify({ events: [{ stage: "confirmed" }] }) },
    });
    expect(within(nav).getByRole("link", { name: "Reset Radar" })).toHaveAttribute("aria-current", "page");
  });

  it.each(["rail", "grid"])("keeps accessible link names in %s mode and collapses the labels", async (layout) => {
    const user = userEvent.setup();
    const { sidebar, nav } = renderSidebar({ layout, stored: { "tt.interfaceStyle.v1": "material" } });
    const ip = () => within(nav).getByRole("link", { name: "IP check" });
    expect(ip()).toHaveTextContent(/^IP$/);
    expect(ip()).toHaveAttribute("title", "IP check");
    await user.click(within(sidebar).getByRole("button", { name: "Collapse sidebar" }));
    expect(ip()).toHaveTextContent(/^$/);
    await user.click(within(sidebar).getByRole("button", { name: "Expand sidebar" }));
    expect(ip()).toHaveTextContent(/^IP$/);
  });

  beforeEach(() => {
    updatesMock.update = null;
    updatesMock.enabled = true;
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

  it("names the app and its edition at the top with the star beside it, where the collapse control stood", () => {
    const { sidebar, nav, account } = renderSidebar();

    const brand = within(sidebar).getByRole("link", { name: BRAND });
    expect(brand).toHaveAttribute("href", "/landing");
    expect(brand).toHaveTextContent("Token Tracker");
    expect(brand).toHaveTextContent("Community edition");

    const row = brand.closest(".tt-sidebar-brand-row");
    const star = within(row).getByRole("link", { name: STAR });
    expect(precedes(brand, star)).toBe(true);
    expect(within(row).queryByRole("button")).toBeNull();
    expect(star).not.toHaveTextContent("Star");
    expect([
      precedes(star, nav),
      precedes(nav, account()),
    ]).toEqual([true, true]);
  });

  it("keeps nothing under the brand without an update to install, and a round button there alone while there is one", () => {
    const quiet = renderSidebar();
    expect(quiet.sidebar.querySelector(".tt-sidebar-brand-actions")).toBeNull();
    expect(quiet.sidebar.querySelector(".tt-sidebar-updates")).toBeNull();
    act(() => quiet.unmount());

    updatesMock.update = { tag: "v2.1.0" };
    const { sidebar, account } = renderSidebar();
    const update = within(sidebar).getByRole("button", { name: AVAILABLE });
    expect(update).not.toHaveTextContent("v2.1.0");
    expect(update).toHaveAttribute("title", AVAILABLE);
    expect(update.querySelector(".tt-sidebar-updates-face")).not.toBeNull();
    // Alone in a row under the brand's: that row is full with the brand and
    // the star, and the bottom row stays the account's, the collapse control's
    // and the theme's.
    const actions = update.closest(".tt-sidebar-brand-actions");
    expect(actions.children).toHaveLength(1);
    expect(precedes(sidebar.querySelector(".tt-sidebar-brand-row"), actions)).toBe(true);
    expect(within(actions).queryByRole("link")).toBeNull();
    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    expect(within(bottom).queryByRole("button", { name: AVAILABLE })).toBeNull();
    expect(bottom).toContainElement(account());
  });

  it("keeps an update to install under the brand once the sidebar is collapsed, and nothing of it at the bottom", async () => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    const { sidebar } = renderSidebar();
    await act(async () => user.click(within(sidebar).getByRole("button", { name: "Collapse sidebar" })));

    const header = sidebar.querySelector(".tt-sidebar-header");
    const update = within(header).getByRole("button", { name: AVAILABLE });
    expect(update).not.toHaveTextContent("v2.1.0");
    expect(precedes(within(header).getByRole("link", { name: STAR }), update)).toBe(true);
    expect(within(sidebar.querySelector(".tt-sidebar-utilities")).queryByRole("button", { name: AVAILABLE })).toBeNull();
  });

  it("draws no row under the brand while update checks are off, whatever release is stored", () => {
    updatesMock.update = { tag: "v2.1.0" };
    updatesMock.enabled = false;
    const { sidebar } = renderSidebar();
    expect(sidebar.querySelector(".tt-sidebar-brand-actions")).toBeNull();
    expect(sidebar.querySelector(".tt-sidebar-updates")).toBeNull();
  });

  it("keeps the account, the collapse control and the theme on one row at the bottom, in that order, and no star", () => {
    const { sidebar, account } = renderSidebar();

    expect(within(sidebar).getAllByRole("link", { name: STAR })).toHaveLength(1);
    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    expect(bottom).toContainElement(account());
    expect([
      precedes(account(), bottom.querySelector(".tt-sidebar-toggle")),
      precedes(bottom.querySelector(".tt-sidebar-toggle"), within(bottom).getByRole("button", { name: THEME })),
    ]).toEqual([true, true]);
    expect(within(bottom).queryByRole("link")).toBeNull();
  });

  it("draws the collapse control with the theme switch's face, to stand beside it", () => {
    const { sidebar } = renderSidebar();
    expect(faceOf(sidebar, ".tt-sidebar-toggle")).toEqual(faceOf(sidebar, ".tt-sidebar-theme"));
  });

  it("is down to the icon once the sidebar is collapsed: the star stays up beside the brand, the control and the theme stay at the bottom", async () => {
    const user = userEvent.setup();
    const { sidebar } = renderSidebar();
    await act(async () => user.click(within(sidebar).getByRole("button", { name: "Collapse sidebar" })));

    const brand = within(sidebar).getByRole("link", { name: BRAND });
    expect(brand).not.toHaveTextContent("Community edition");
    expect(brand.querySelector("img")).toHaveAttribute("src", "/app-icon.png");
    expect(precedes(brand, within(sidebar.querySelector(".tt-sidebar-header")).getByRole("link", { name: STAR }))).toBe(true);

    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    expect(within(bottom).getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(within(bottom).queryByRole("link")).toBeNull();
  });

  it("lights the account while one of the pages of its menu is open, as a page of the list is lit", () => {
    const open = renderSidebar({ route: "/settings?section=account" });
    expect(open.account().closest(".tt-sidebar-account")).toHaveClass("bg-oai-gray-200/70");
    act(() => open.unmount());

    const elsewhere = renderSidebar({ route: "/limits" });
    expect(elsewhere.account().closest(".tt-sidebar-account")).not.toHaveClass("bg-oai-gray-200/70");
  });

  it("opens the menu of the account's pages from the account, and the page chosen is the one that opens", async () => {
    const user = userEvent.setup();
    const { account } = renderSidebar();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(account()).toHaveAttribute("aria-expanded", "false");

    await act(async () => user.click(account()));
    expect(account()).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Account page" });
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual(IN_MENU);

    await act(async () => user.click(within(menu).getByRole("menuitem", { name: "Achievements" })));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(account()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the drawer with the button beside the brand, the star as a pill under it and an update to install after the star, and no collapse control", async () => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    renderSidebar();
    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const brand = within(drawer).getByRole("link", { name: BRAND });
    const row = brand.closest(".tt-sidebar-brand-row");
    const close = within(row).getByRole("button", { name: "Close navigation menu" });
    expect(document.activeElement).toBe(close);
    // The star and the update are not in that place here: the close button is.
    expect(within(row).queryByRole("link", { name: STAR })).toBeNull();
    expect(within(row).queryByRole("button", { name: AVAILABLE })).toBeNull();
    const actions = within(drawer).getByText("Star").closest(".tt-sidebar-brand-actions");
    const star = within(actions).getByRole("link", { name: STAR });
    const update = within(actions).getByRole("button", { name: AVAILABLE });
    expect(precedes(star, update)).toBe(true);
    const bottom = drawer.querySelector(".tt-sidebar-utilities");
    expect(bottom.querySelector(".tt-sidebar-toggle")).toBeNull();
    expect(within(bottom).getByRole("button", { name: THEME })).toBeInTheDocument();
    expect(within(bottom).queryByRole("button", { name: AVAILABLE })).toBeNull();

    await act(async () => user.click(close));
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
  });
});

describe("the choice between the layouts", () => {
  beforeEach(() => {
    updatesMock.update = null;
    updatesMock.enabled = true;
    updatesMock.openUpdates.mockReset();
  });

  // Community V1 is Community V2 the other way up: the account opens the
  // sidebar with the collapse control beside it, the pages follow, and the
  // brand closes it, with the star, an update naming its version and the
  // theme switch beside it.
  it("draws Community V1 the other way up: the account and the collapse control at the top, the brand and its buttons at the bottom", () => {
    const { sidebar, nav, account } = renderSidebar({ layout: "community-v1" });

    const header = sidebar.querySelector(".tt-sidebar-header");
    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    const brand = within(sidebar).getByRole("link", { name: BRAND });
    const collapse = within(sidebar).getByRole("button", { name: "Collapse sidebar" });
    const theme = within(sidebar).getByRole("button", { name: THEME });
    const star = within(sidebar).getByRole("link", { name: STAR });

    // The account and the collapse control share the first row, the account
    // first; the brand stands in the bottom row, the star and the theme beside it.
    expect(header).toContainElement(account());
    expect(header).toContainElement(collapse);
    expect(precedes(account(), collapse)).toBe(true);
    expect(bottom).toContainElement(brand);
    expect(bottom).toContainElement(star);
    expect(bottom).toContainElement(theme);
    expect(precedes(brand, star)).toBe(true);
    expect(precedes(star, theme)).toBe(true);
    expect(within(header).queryByRole("link", { name: BRAND })).toBeNull();
    expect(within(header).queryByRole("button", { name: THEME })).toBeNull();
    expect(within(bottom).queryByRole("button", { name: "Collapse sidebar" })).toBeNull();
    expect(bottom).not.toContainElement(account());
    // Down the sidebar: the account, the pages, the brand.
    expect([precedes(account(), nav), precedes(nav, brand)]).toEqual([true, true]);
    // The brand keeps the icon and the edition mark, the star its pill.
    expect(brand).toHaveTextContent("Token Tracker");
    expect(brand).toHaveTextContent("Community edition");
    expect(star.querySelector(".tt-sidebar-pill")).not.toBeNull();
    // The star is the pill with its word here, not the corner's bare icon.
    expect(star.querySelector("span.tt-sidebar-pill")).not.toHaveClass("w-8");
    // The account's pages are in the account's menu here too.
    expect(within(nav).queryByRole("link", { name: "Settings" })).toBeNull();
    // The collapse control is the bare glyph of the top row, not the pill the
    // current layout puts beside the theme switch.
    expect(collapse.querySelector(".tt-sidebar-toggle-face")).not.toBeNull();
    expect(collapse.querySelector(".tt-sidebar-pill")).toBeNull();
    expect(sidebar.querySelector(".tt-sidebar-theme").querySelector(".tt-sidebar-pill")).not.toBeNull();
    // Nothing more is drawn under the brand without an update: the brand and
    // the star on one row, the theme switch alone in the group after them.
    const actions = sidebar.querySelector(".tt-sidebar-brand-actions");
    expect(actions.children).toHaveLength(2);
    expect(actions.children[0]).toContainElement(star);
    expect(actions.children[1]).toContainElement(theme);
    expect(within(bottom).queryByRole("button", { name: AVAILABLE })).toBeNull();
  });

  it("names the version of an update in Community V1, in the brand's row at the bottom, and the arrow alone once collapsed", async () => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    const { sidebar, account } = renderSidebar({ layout: "community-v1" });

    const bottom = sidebar.querySelector(".tt-sidebar-utilities");
    const update = within(bottom).getByRole("button", { name: AVAILABLE });
    expect(update).toHaveTextContent("v2.1.0");
    expect(update.closest(".tt-sidebar-brand-actions")).not.toBeNull();
    expect(sidebar.querySelector(".tt-sidebar-updates-face")).toBeNull();
    const actions = update.closest(".tt-sidebar-brand-actions");
    expect(precedes(within(actions).getByRole("link", { name: STAR }), update)).toBe(true);
    expect(precedes(update, within(actions).getByRole("button", { name: THEME }))).toBe(true);
    // The brand, the star, then the update beside the theme switch in the
    // row's other group.
    expect(actions.children).toHaveLength(2);
    expect(actions.children[1]).toContainElement(update);
    expect(actions.children[1]).toContainElement(within(actions).getByRole("button", { name: THEME }));
    expect(within(sidebar.querySelector(".tt-sidebar-header")).queryByRole("button", { name: AVAILABLE })).toBeNull();
    // The account still opens the sidebar.
    expect(sidebar.querySelector(".tt-sidebar-header")).toContainElement(account());

    await act(async () => user.click(within(sidebar).getByRole("button", { name: "Collapse sidebar" })));

    // Collapsed, the brand is the icon alone, the star goes up beside it, and
    // the bottom row keeps the update, as the arrow alone, beside the theme.
    const brand = within(sidebar).getByRole("link", { name: BRAND });
    expect(brand).not.toHaveTextContent("Community edition");
    expect(brand.querySelector("img")).toHaveAttribute("src", "/app-icon.png");
    const collapsedBottom = sidebar.querySelector(".tt-sidebar-utilities");
    const collapsedUpdate = within(collapsedBottom).getByRole("button", { name: AVAILABLE });
    expect(collapsedUpdate).not.toHaveTextContent("v2.1.0");
    // The star's pill in the brand's row is gone; the star stands beside the
    // brand's icon instead.
    expect(collapsedBottom.querySelector(".tt-sidebar-brand-actions .tt-sidebar-star")).toBeNull();
    expect(within(collapsedBottom).getByRole("button", { name: THEME })).toBeInTheDocument();
    expect(collapsedBottom).not.toContainElement(account());
    // The star stands beside the brand's icon, at the bottom.
    const star = within(collapsedBottom).getByRole("link", { name: STAR });
    expect(precedes(brand, star)).toBe(true);
    expect(precedes(star, collapsedUpdate)).toBe(true);
    // And the collapse control is back at the top, beside the account.
    const header = sidebar.querySelector(".tt-sidebar-header");
    expect(within(header).getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(header).toContainElement(account());
  });

  it("draws no update button in Community V1 while update checks are off, whatever release is stored", () => {
    updatesMock.update = { tag: "v2.1.0" };
    updatesMock.enabled = false;
    const { sidebar } = renderSidebar({ layout: "community-v1" });
    expect(sidebar.querySelector(".tt-sidebar-updates-pill")).toBeNull();
    expect(within(sidebar).queryByRole("button", { name: AVAILABLE })).toBeNull();
    // The theme switch is still there, at the bottom.
    expect(within(sidebar.querySelector(".tt-sidebar-utilities")).getByRole("button", { name: THEME })).toBeInTheDocument();
  });

  it("opens the account's menu from the top in Community V1, as it does from the bottom in Community V2", async () => {
    const user = userEvent.setup();
    const { sidebar, account } = renderSidebar({ layout: "community-v1" });
    expect(sidebar.querySelector(".tt-sidebar-header")).toContainElement(account());

    await act(async () => user.click(account()));
    const menu = screen.getByRole("menu", { name: "Account page" });
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual(IN_MENU);
    expect(account()).toHaveAttribute("aria-expanded", "true");
  });

  it("draws the drawer in Community V1 with the close button beside the account at the top, and the brand, the star, an update and the theme at the bottom", async () => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    renderSidebar({ layout: "community-v1" });
    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const header = drawer.querySelector(".tt-sidebar-header");
    const bottom = drawer.querySelector(".tt-sidebar-utilities");
    const account = within(header).getByRole("button", { name: "Account control" });
    const close = within(header).getByRole("button", { name: "Close navigation menu" });
    expect(document.activeElement).toBe(close);
    expect(precedes(account, close)).toBe(true);
    // The drawer's close button is the one the original layout draws, and the
    // collapse control is not there at all.
    expect(close).toHaveClass("tt-sidebar-toggle");
    expect(close.querySelector(".tt-sidebar-toggle-face")).toBeNull();
    expect(bottom.querySelector(".tt-sidebar-toggle")).toBeNull();

    const brand = within(bottom).getByRole("link", { name: BRAND });
    const star = within(bottom).getByRole("link", { name: STAR });
    const update = within(bottom).getByRole("button", { name: AVAILABLE });
    const theme = within(bottom).getByRole("button", { name: THEME });
    expect(update).toHaveTextContent("v2.1.0");
    expect([precedes(brand, star), precedes(star, update), precedes(update, theme)]).toEqual([true, true, true]);
    expect(within(header).queryByRole("link", { name: BRAND })).toBeNull();
    expect(within(header).queryByRole("button", { name: AVAILABLE })).toBeNull();

    await act(async () => user.click(close));
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
  });

  it("shows the layout upstream draws when that is chosen: no brand, the account at the top, every page in the list", () => {
    const { sidebar, nav, account } = renderSidebar({ layout: "official" });

    expect(within(sidebar).queryByRole("link", { name: BRAND })).toBeNull();
    expect(sidebar.querySelector(".tt-sidebar-brand-row")).toBeNull();
    expect(precedes(account(), nav)).toBe(true);
    expect(within(nav).getByRole("link", { name: "Settings" })).toBeInTheDocument();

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
    updatesMock.enabled = true;
    updatesMock.openUpdates.mockReset();
  });

  const pagesChosen = {
    "tt.sidebarNav.v1": JSON.stringify({ hidden: ["pet", "skills"] }),
  };

  it.each([
    ["by default, with one page active", { route: "/limits" }],
    ["as this machine chose them", { route: "/settings?section=account", stored: pagesChosen }],
  ])("lists the pages as the original layout does, %s, but for those of the account's menu", (_case, settings) => {
    const original = renderSidebar({ layout: "official", ...settings });
    const community = renderSidebar({ layout: "community", ...settings });

    // Said first, so that equality below is of lists and not of two blanks.
    const listed = within(community.nav).getAllByRole("link");
    expect(listed.length).toBeGreaterThan(5);
    expect(listed.some((link) => IN_MENU.includes(link.textContent.trim()))).toBe(false);
    expect(within(original.nav).getAllByRole("link").length).toBe(listed.length + 3);
    expect(navigationSignature(community.nav)).toEqual(listWithoutAccountPages(original.nav));
  });

  it("keeps the collapse control's name and state as the original layout has them, expanded and collapsed", async () => {
    const user = userEvent.setup();
    const original = renderSidebar({ layout: "official" });
    const community = renderSidebar({ layout: "community" });
    expect(nameAndState(community.sidebar)).toEqual(nameAndState(original.sidebar));

    await act(async () => user.click(within(community.sidebar).getByRole("button", { name: "Collapse sidebar" })));
    await act(async () => user.click(within(original.sidebar).getByRole("button", { name: "Collapse sidebar" })));

    expect(nameAndState(community.sidebar)).toEqual(nameAndState(original.sidebar));
    expect(nameAndState(community.sidebar)).toEqual(["Expand sidebar", "false", "app-sidebar"]);
    expect(navigationSignature(community.nav)).toEqual(listWithoutAccountPages(original.nav));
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
    expect(navigationSignature(community.querySelector("nav"))).toEqual(listWithoutAccountPages(original.querySelector("nav")));
  });

  it.each([
    ["the current one", "community"],
    ["the earlier one", "community-v1"],
  ])("lists the pages, keeps the collapse control's name and state, and draws the drawer's close button as the original does, in %s", async (_name, layout) => {
    const user = userEvent.setup();
    const original = renderSidebar({ layout: "official" });
    const community = renderSidebar({ layout });
    expect(within(community.nav).getAllByRole("link").length).toBeGreaterThan(5);
    expect(navigationSignature(community.nav)).toEqual(listWithoutAccountPages(original.nav));
    expect(nameAndState(community.sidebar)).toEqual(nameAndState(original.sidebar));

    await act(async () => user.click(within(community.sidebar).getByRole("button", { name: "Collapse sidebar" })));
    await act(async () => user.click(within(original.sidebar).getByRole("button", { name: "Collapse sidebar" })));
    expect(nameAndState(community.sidebar)).toEqual(["Expand sidebar", "false", "app-sidebar"]);
    expect(navigationSignature(community.nav)).toEqual(listWithoutAccountPages(original.nav));

    const menus = screen.getAllByRole("button", { name: "Open navigation menu" });
    await act(async () => user.click(menus[0]));
    await act(async () => user.click(menus[1]));
    const dialogs = screen.getAllByRole("dialog", { name: "Main navigation" });
    const [originalDrawer, communityDrawer] = dialogs;
    expect(communityDrawer.querySelector(".tt-sidebar-toggle").outerHTML).toBe(originalDrawer.querySelector(".tt-sidebar-toggle").outerHTML);
    expect(navigationSignature(communityDrawer.querySelector("nav"))).toEqual(listWithoutAccountPages(originalDrawer.querySelector("nav")));
  });
});
