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
  "settings.appearance.sidebar_layout.hint": "Both do the same things.",
  "settings.appearance.sidebar_layout.community": "Community",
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

  it("starts on the community layout", () => {
    renderRowBesideSidebar();

    expect(screen.getByRole("button", { name: "Community" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Original" })).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(CHOICE)).toBeNull();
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

    await act(async () => user.click(screen.getByRole("button", { name: "Community" })));

    expect(within(second.sidebar).getByRole("link", { name: BRAND })).toBeInTheDocument();
  });

  it("reads as the community layout when what is stored is not a layout", () => {
    window.localStorage.setItem(CHOICE, "compact");
    renderRowBesideSidebar();

    expect(screen.getByRole("button", { name: "Community" })).toHaveAttribute("aria-pressed", "true");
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
