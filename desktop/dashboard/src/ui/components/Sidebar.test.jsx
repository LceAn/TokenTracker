import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppLayout } from "./Sidebar.jsx";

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
  "tools.nav.reset_radar": "Reset Radar",
  "nav.skills": "Skills",
  "nav.ip_check": "IP check",
  "nav.service_status": "Service status",
  "nav.settings": "Settings",
  "nav.account": "Account page",
  "nav.show_sidebar": "Show sidebar",
  "cloud.nav": "Cloud",
  "nav.expand": "Expand sidebar",
  "nav.collapse": "Collapse sidebar",
  "nav.menu": "Open navigation menu",
  "nav.close_menu": "Close navigation menu",
  "nav.aside_label": "Main navigation",
  "nav.nav_label": "Primary navigation",
  "shared.github.star": "Star",
  "shared.github.stars_count": "GitHub Stars",
  "shared.github.star_aria": "Star on GitHub",
  "shared.github.open_github": "Open GitHub",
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

let desktopMatches = false;
let mediaListeners;

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={["/settings"]}>
      <AppLayout>
        <main />
      </AppLayout>
    </MemoryRouter>,
  );
}

// The community edition's layout keeps the account's pages in the menu of the
// account at the bottom, so the list with every page in it is the original
// layout's; which one is drawn is this machine's choice.
const ORIGINAL_LAYOUT = "tt.sidebarLayout.v1";

describe("AppLayout sidebar controls", () => {
  beforeEach(() => {
    window.localStorage.clear();
    desktopMatches = false;
    mediaListeners = new Set();
    window.matchMedia = vi.fn((query) => ({
      matches: query === "(min-width: 1024px)" ? desktopMatches : false,
      media: query,
      onchange: null,
      addEventListener: (_type, listener) => mediaListeners.add(listener),
      removeEventListener: (_type, listener) => mediaListeners.delete(listener),
      addListener: (_listener) => {},
      removeListener: (_listener) => {},
      dispatchEvent: vi.fn(),
    }));
  });

  it("orders the sidebar by what each page is for", () => {
    desktopMatches = true;
    window.localStorage.setItem(ORIGINAL_LAYOUT, "official");
    renderLayout();

    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const order = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent.trim());

    expect(order).toEqual([
      // General: the numbers you look at, and the tool integration you keep on.
      "Usage",
      "Sessions",
      "Limits",
      "Leaderboard",
      "Skills",
      // Tools: what runs beside the dashboard.
      "Widgets",
      "Desktop pet",
      "Reset Radar",
      "IP check",
      "Service status",
      // Account: the pages about you, then the two hubs.
      "Account page",
      "Achievements",
      "Settings",
    ]);
  });

  // The fork's hosted instance (token-api.lcean.com) is not an official
  // backend, so the connection-host check upstream uses to hide the
  // leaderboard on self-hosted servers must not take it off the list.
  it("lists the leaderboard on the fork's hosted instance too", async () => {
    window.__TOKENTRACKER_RUNTIME_CONFIG__ = {
      baseUrl: "https://token-api.lcean.com",
      anonKey: "anon_0123456789abcdef0123456789abcdef01234567",
    };
    const { getNavGroups } = await import("./Sidebar.jsx");
    const { getInsforgeConnectionHost } = await import("../../lib/insforge-config");
    expect(getInsforgeConnectionHost()).toBe("token-api.lcean.com");

    desktopMatches = true;
    window.localStorage.setItem(ORIGINAL_LAYOUT, "official");
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(linkNames(nav)).toContain("Leaderboard");
    expect(getNavGroups().flatMap((group) => group.items.map((item) => item.id))).toContain("leaderboard");
    delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  });

  it("keeps the leaderboard on a self-hosted server, whose page says when it cannot serve it", () => {
    window.__TOKENTRACKER_RUNTIME_CONFIG__ = {
      baseUrl: "https://selfhost.example",
      anonKey: "anon_0123456789abcdef0123456789abcdef01234567",
    };
    desktopMatches = true;
    window.localStorage.setItem(ORIGINAL_LAYOUT, "official");
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(linkNames(nav)).toContain("Leaderboard");
    delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  });

  // What a person chose under Settings → Appearance → Sidebar.
  const CHOICE_KEY = "tt.sidebarNav.v1";
  const linkNames = (scope) => within(scope).getAllByRole("link").map((link) => link.textContent.trim());

  it("lists the pages in the order this machine chose, without the hidden ones", () => {
    desktopMatches = true;
    window.localStorage.setItem(ORIGINAL_LAYOUT, "official");
    window.localStorage.setItem(CHOICE_KEY, JSON.stringify({
      groups: [
        { id: "tools", items: ["pet", "usage"] },
        { id: "account", items: ["settings"] },
        { id: "general", items: ["limits", "leaderboard", "widgets", "sessions"] },
      ],
      hidden: ["skills", "account", "service-status", "ip-check", "settings"],
    }));
    renderLayout();

    const nav = screen.getByRole("navigation", { name: "Primary navigation" });

    // Settings is listed whatever the stored choice says about it; a page the
    // choice never placed follows the ones it did. Groups keep
    // their chosen order too: Tools, then Account, then General.
    expect(linkNames(nav)).toEqual([
      "Desktop pet", "Usage", "Reset Radar",
      "Settings", "Achievements",
      "Limits", "Leaderboard", "Widgets", "Sessions",
    ]);
  });

  it("follows a change made while it is open", () => {
    desktopMatches = true;
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(linkNames(nav)).toContain("Desktop pet");

    act(() => {
      window.localStorage.setItem(CHOICE_KEY, JSON.stringify({ hidden: ["pet"] }));
      window.dispatchEvent(new CustomEvent("tt:sidebar-nav-changed"));
    });

    expect(linkNames(nav)).not.toContain("Desktop pet");
  });

  it("lists the same pages in the mobile drawer", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(ORIGINAL_LAYOUT, "official");
    window.localStorage.setItem(CHOICE_KEY, JSON.stringify({ hidden: ["pet", "skills"] }));
    renderLayout();

    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const names = linkNames(screen.getByRole("dialog", { name: "Main navigation" }));
    expect(names).not.toContain("Desktop pet");
    expect(names).not.toContain("Skills");
    expect(names).toContain("Settings");
  });

  it("hides the sidebar from a stored preference and offers a way back", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("tt.sidebarVisible", "0");
    desktopMatches = true;
    renderLayout();

    expect(screen.queryByRole("complementary", { name: "Main navigation" })).toBeNull();

    const restore = screen.getByRole("button", { name: "Show sidebar" });
    await act(async () => user.click(restore));

    expect(screen.getByRole("complementary", { name: "Main navigation" })).toBeInTheDocument();
    expect(window.localStorage.getItem("tt.sidebarVisible")).toBe("1");
  });

  it("collapses and expands the desktop sidebar and persists the preference", async () => {
    const user = userEvent.setup();
    renderLayout();

    const sidebar = screen.getByRole("complementary", { name: "Main navigation" });
    const collapseButton = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(sidebar).toHaveAttribute("data-sidebar-state", "expanded");
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");

    await act(async () => user.click(collapseButton));

    expect(sidebar).toHaveAttribute("data-sidebar-state", "collapsed");
    expect(window.localStorage.getItem("tt.sidebarCollapsed")).toBe("1");
    expect(screen.getByRole("link", { name: "Usage" })).toHaveAttribute("aria-label", "Usage");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");

    await act(async () => user.click(screen.getByRole("button", { name: "Expand sidebar" })));

    expect(sidebar).toHaveAttribute("data-sidebar-state", "expanded");
    expect(window.localStorage.getItem("tt.sidebarCollapsed")).toBe("0");
  });

  it("moves focus into the mobile drawer and closes it with the dedicated button", async () => {
    const user = userEvent.setup();
    renderLayout();

    const openButton = screen.getByRole("button", { name: "Open navigation menu" });
    await act(async () => user.click(openButton));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const closeButton = screen.getByRole("button", { name: "Close navigation menu" });
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(openButton).toHaveAttribute("aria-expanded", "true");
    expect(document.activeElement).toBe(closeButton);

    await act(async () => user.click(closeButton));

    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
    expect(openButton).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(openButton);
  });

  it("closes the mobile drawer with Escape and backdrop clicks", async () => {
    const user = userEvent.setup();
    renderLayout();
    const openButton = screen.getByRole("button", { name: "Open navigation menu" });

    await act(async () => user.click(openButton));
    await act(async () => user.keyboard("{Escape}"));
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();

    await act(async () => user.click(openButton));
    const backdrop = document.querySelector(".bg-black\\/40");
    expect(backdrop).toBeInTheDocument();
    await act(async () => user.click(backdrop));
    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
  });

  it("keeps Tab focus within the mobile drawer", async () => {
    const user = userEvent.setup();
    renderLayout();
    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    const focusable = drawer.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    last.focus();
    await act(async () => user.tab());
    expect(document.activeElement).toBe(first);

    first.focus();
    await act(async () => user.tab({ shift: true }));
    expect(document.activeElement).toBe(last);
  });

  it("closes an open drawer when the viewport crosses the desktop breakpoint", async () => {
    const user = userEvent.setup();
    renderLayout();
    const openButton = screen.getByRole("button", { name: "Open navigation menu" });
    const mainContent = document.getElementById("app-main-content");
    await act(async () => user.click(openButton));
    expect(screen.getByRole("dialog", { name: "Main navigation" })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    await act(async () => {
      desktopMatches = true;
      mediaListeners.forEach((listener) => listener({ matches: true }));
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });

    expect(screen.queryByRole("dialog", { name: "Main navigation" })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(mainContent);
    expect(document.activeElement).not.toBe(openButton);
  });
});

// The update button. It exists only while there is something to install: a
// permanent changelog entry said nothing and made the footer look busy. The
// release notes stay reachable from About. It is a round green button the size
// of the theme one: the version it names is read out and shown on hover, and
// is not written on it. In the original layout it stands at the bottom, beside
// the theme switch; in the community layout alone in a row under the brand,
// because the brand's row is full and the bottom row there holds the account.
describe("AppLayout update button", () => {
  const AVAILABLE = 'updates.sidebar.available:{"version":"v2.1.0"}';
  const THEME = "settings.appearance.theme.label";
  const LAYOUTS = [["community", null], ["original", "official"]];

  beforeEach(() => {
    // The choice of layout and the collapsed state are kept in storage from
    // one test to the next unless they go here.
    window.localStorage.clear();
    updatesMock.update = null;
    updatesMock.openUpdates.mockReset();
  });

  it.each(LAYOUTS)("is not in the %s sidebar while the version running is the latest", (_layout, stored) => {
    if (stored) window.localStorage.setItem(ORIGINAL_LAYOUT, stored);
    desktopMatches = true;
    renderLayout();

    expect(screen.queryByRole("button", { name: AVAILABLE })).toBeNull();
    expect(document.querySelector(".tt-sidebar-updates")).toBeNull();
  });

  // The one place the button stands in a layout: alone in the row under the
  // brand in the community layout, in the utilities row at the bottom in the
  // original one.
  const PLACE = { community: ".tt-sidebar-brand-actions", original: null };
  const EVERYWHERE = [".tt-sidebar-utilities", ".tt-sidebar-brand-row", ".tt-sidebar-brand-actions"];
  const comesAfter = (first, second) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  it.each(LAYOUTS)("is a round button in the %s sidebar when a newer release exists, with the version as its name and not on it", async (layout, stored) => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    if (stored) window.localStorage.setItem(ORIGINAL_LAYOUT, stored);
    desktopMatches = true;
    renderLayout();

    const button = screen.getByRole("button", { name: AVAILABLE });
    expect(button).not.toHaveTextContent("v2.1.0");
    expect(button).toHaveAttribute("title", AVAILABLE);
    expect(button.querySelector(".tt-sidebar-updates-face")).not.toBeNull();

    // In its place and nowhere else.
    for (const selector of EVERYWHERE) {
      expect(document.querySelector(selector)?.contains(button) ?? false).toBe(selector === PLACE[layout]);
    }
    if (layout === "original") {
      // The upstream update slot sits immediately above its utility row.
      expect(button.nextElementSibling).toHaveClass("tt-sidebar-utilities");
      expect(document.querySelector(".tt-sidebar-utilities")).toContainElement(screen.getByRole("button", { name: THEME }));
    } else {
      // Alone in the row under the brand's, which comes after the brand and
      // the star.
      const actions = button.closest(".tt-sidebar-brand-actions");
      expect(actions.children).toHaveLength(1);
      expect(comesAfter(document.querySelector(".tt-sidebar-brand-row"), actions)).toBe(true);
    }

    await act(async () => user.click(button));

    // The button names the version of the last check; the sheet asks again.
    expect(updatesMock.openUpdates).toHaveBeenCalledTimes(1);
    expect(updatesMock.openUpdates).toHaveBeenCalledWith({ refresh: true });
  });

  it.each(LAYOUTS)("is there in the collapsed %s sidebar too, as the same button", async (_layout, stored) => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    if (stored) window.localStorage.setItem(ORIGINAL_LAYOUT, stored);
    desktopMatches = true;
    renderLayout();

    await act(async () => user.click(screen.getByRole("button", { name: "Collapse sidebar" })));

    const collapsed = screen.getByRole("button", { name: AVAILABLE });
    expect(collapsed).not.toHaveTextContent("v2.1.0");
    expect(collapsed.querySelector(".tt-sidebar-updates-face")).not.toBeNull();

    await act(async () => user.click(collapsed));

    expect(updatesMock.openUpdates).toHaveBeenCalledTimes(1);
  });

  it.each(LAYOUTS)("is there in the mobile drawer of the %s layout too", async (_layout, stored) => {
    const user = userEvent.setup();
    updatesMock.update = { tag: "v2.1.0" };
    if (stored) window.localStorage.setItem(ORIGINAL_LAYOUT, stored);
    desktopMatches = false;
    renderLayout();

    await act(async () => user.click(screen.getByRole("button", { name: "Open navigation menu" })));

    const drawer = screen.getByRole("dialog", { name: "Main navigation" });
    expect(within(drawer).getByRole("button", { name: AVAILABLE })).toBeInTheDocument();
  });
});
