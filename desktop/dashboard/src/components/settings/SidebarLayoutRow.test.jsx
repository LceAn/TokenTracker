import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarLayoutRow } from "./SidebarLayoutRow.jsx";
import { AppLayout } from "../../ui/components/Sidebar.jsx";

// The row under Settings, Appearance, Sidebar, beside the sidebar it changes.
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
  "nav.aside_label": "Main navigation",
  "nav.nav_label": "Primary navigation",
  "shared.app_name": "Token Tracker",
  "nav.brand.edition": "Community edition",
  "nav.brand.title": "The community edition of Token Tracker",
  "settings.appearance.sidebar_layout.label": "Sidebar layout",
  "settings.appearance.sidebar_layout.hint": "All three do the same things.",
  "settings.appearance.sidebar_layout.community": "Community V2",
  "settings.appearance.sidebar_layout.communityV1": "Community V1",
  "settings.appearance.sidebar_layout.official": "Original",
};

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

vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => ({ update: null, openUpdates: vi.fn() }),
}));

vi.mock("../../ui/dashboard/util/should-fetch-github-stars.js", () => ({
  shouldFetchGithubStars: () => false,
}));

vi.mock("../InsforgeUserHeaderControls.jsx", () => ({
  InsforgeUserHeaderControls: () => <button type="button" aria-label="Account control" />,
}));

const CHOICE = "tt.sidebarLayout.v1";
const BRAND = 'nav.brand.label:{"name":"Token Tracker","edition":"Community edition"}';

function renderRowBesideSidebar() {
  const view = render(
    <MemoryRouter initialEntries={["/settings?section=appearance&view=sidebar"]}>
      <SidebarLayoutRow />
      <AppLayout>
        <main />
      </AppLayout>
    </MemoryRouter>,
  );
  return { ...view, sidebar: view.container.querySelector("#app-sidebar") };
}

describe("the sidebar layout setting", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("starts on the community layout, with the earlier one and the original beside it", () => {
    renderRowBesideSidebar();

    expect(screen.getByRole("button", { name: "Community V2" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Community V1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Original" })).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(CHOICE)).toBeNull();
  });

  it.each(["focus", "rail", "grid"])("applies the %s layout without resetting tint or desktop style", async id => {
    localStorage.setItem("tt.interfaceStyle.v1", "material");
    const user = userEvent.setup();
    const { sidebar } = renderRowBesideSidebar();
    await user.click(screen.getByRole("button", { name: "settings.sidebar." + id }));
    expect(sidebar.dataset.sidebarLayout).toBe(id);
    await user.click(screen.getByRole("button", { name: "settings.sidebar.mono" }));
    expect(sidebar.dataset.sidebarTint).toBe("mono");
    expect(localStorage.getItem("tt.interfaceStyle.v1")).toBe("material");
    await user.click(screen.getByRole("button", { name: "Original" }));
    expect(sidebar.querySelector("[data-nav-icon]")).toBeNull();
    expect(screen.queryByRole("button", { name: "settings.sidebar.mono" })).toBeNull();
    localStorage.removeItem("tt.interfaceStyle.v1");
    localStorage.removeItem("tt.sidebarTint.v1");
  });

  it("changes the sidebar on screen at once, and is remembered", async () => {
    const user = userEvent.setup();
    const first = renderRowBesideSidebar();
    expect(within(first.sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();

    await act(async () => user.click(screen.getByRole("button", { name: "Original" })));

    expect(within(first.sidebar).queryByRole("link", { name: BRAND })).toBeNull();
    expect(window.localStorage.getItem(CHOICE)).toBe("official");

    first.unmount();
    const second = renderRowBesideSidebar();

    expect(screen.getByRole("button", { name: "Original" })).toHaveAttribute("aria-pressed", "true");
    expect(within(second.sidebar).queryByRole("link", { name: BRAND })).toBeNull();

    await act(async () => user.click(screen.getByRole("button", { name: "Community V2" })));

    expect(within(second.sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  // The earlier community layout is the community one the other way up: the
  // account opens it, and the brand closes it.
  it("offers the earlier community layout, which puts the account at the top and the brand at the bottom", async () => {
    const user = userEvent.setup();
    const view = renderRowBesideSidebar();

    await act(async () => user.click(screen.getByRole("button", { name: "Community V1" })));

    expect(screen.getByRole("button", { name: "Community V1" })).toHaveAttribute("aria-pressed", "true");
    const brand = within(view.sidebar).getByRole("link", { name: BRAND });
    const account = within(view.sidebar).getByRole("button", { name: "Account control" });
    expect(view.sidebar.querySelector(".tt-sidebar-header")).toContainElement(account);
    expect(view.sidebar.querySelector(".tt-sidebar-utilities")).toContainElement(brand);
    expect(window.localStorage.getItem(CHOICE)).toBe("community-v1");

    view.unmount();
    const again = renderRowBesideSidebar();
    expect(screen.getByRole("button", { name: "Community V1" })).toHaveAttribute("aria-pressed", "true");
    expect(within(again.sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("reads as the community layout when what is stored is not a layout", () => {
    window.localStorage.setItem(CHOICE, "compact");
    renderRowBesideSidebar();

    expect(screen.getByRole("button", { name: "Community V2" })).toHaveAttribute("aria-pressed", "true");
  });

  it("follows a change made in another window", () => {
    renderRowBesideSidebar();

    act(() => {
      window.localStorage.setItem(CHOICE, "official");
      window.dispatchEvent(Object.assign(new Event("storage"), { key: CHOICE, newValue: "official" }));
    });

    expect(screen.getByRole("button", { name: "Original" })).toHaveAttribute("aria-pressed", "true");
  });
});
