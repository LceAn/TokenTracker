import React from "react";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppearanceSection } from "./AppearanceSection.jsx";

// What the build is: a browser, the Windows app, or another desktop app. Only
// the last has the limit-reset effects.
const native = vi.hoisted(() => ({
  available: false,
  windows: false,
  settings: {},
  setSetting: vi.fn(),
}));
const sidebar = vi.hoisted(() => ({ visible: true, setVisible: vi.fn() }));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  getCopyLocale: () => "en",
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeWindowsApp: () => native.windows,
}));

vi.mock("../../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => ({
    available: native.available,
    settings: native.settings,
    setSetting: native.setSetting,
  }),
}));

vi.mock("../../hooks/use-sidebar-visible.js", () => ({
  useSidebarVisible: () => sidebar,
}));

vi.mock("../../hooks/useTheme.js", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}));
vi.mock("../../hooks/useLocale.js", () => ({
  useLocale: () => ({ locale: "en", setLocale: vi.fn() }),
}));
vi.mock("../../hooks/useCurrency.js", () => ({
  useCurrency: () => ({ currency: "USD", rate: 1, rateSource: "default", rateFetchedAt: 0, setCurrency: vi.fn() }),
}));
vi.mock("../../hooks/useTokenFormat.js", () => ({
  useTokenFormat: () => ({
    mode: "compact", setMode: vi.fn(), formatTokens: (n) => String(n),
    unitSystem: "english", setUnitSystem: vi.fn(),
    grouping: "thousand", setGrouping: vi.fn(),
  }),
}));
// The list that edits the sidebar has its own tests.
vi.mock("./SidebarNavManager.jsx", () => ({
  SidebarNavManager: () => <div data-testid="sidebar-nav-manager" />,
}));
// This fork: the Theme page has its own tests too; here it is a mark on the page.
vi.mock("./ThemePalette.jsx", () => ({
  ThemePalette: ({ modeControl }) => <div data-testid="theme-palette">{modeControl}</div>,
  GlassSettingsPage: () => <div data-testid="glass-settings" />,
}));

// The address Appearance was opened at, shown so a test can read what a click wrote.
function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

function mount(entry = "/settings") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AppearanceSection />
      <Address />
    </MemoryRouter>,
  );
}

const pages = () => within(screen.getByRole("tablist", { name: "settings.appearance.view.label" }));
const pageNames = () => pages().getAllByRole("tab").map((tab) => tab.textContent);
const sidebarSwitch = () => screen.queryByRole("switch", { name: "settings.appearance.sidebar.label" });
const languageSelect = () => screen.queryByRole("combobox", { name: "settings.appearance.language.label" });

beforeEach(() => {
  native.available = false;
  native.windows = false;
  native.settings = {};
  native.setSetting.mockReset();
  sidebar.visible = true;
  sidebar.setVisible.mockReset();
});

afterEach(cleanup);

describe("AppearanceSection", () => {
  // This fork: the first page is the Theme one.
  it("opens on the Theme page", () => {
    mount();

    expect(pages().getByRole("tab", { name: "settings.appearance.view.palette" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("theme-palette")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "settings.appearance.theme.system", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "settings.appearance.theme.light", pressed: false })).toBeInTheDocument();
    expect(languageSelect()).toBeNull();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings");
  });

  it("opens glass and backdrop controls separately from the colour palette", () => {
    mount("/settings?view=glass");
    expect(pages().getByRole("tab", { name: "settings.appearance.view.glass" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("glass-settings")).toBeInTheDocument();
    expect(screen.queryByTestId("theme-palette")).toBeNull();
  });

  it("shows distinct model card previews and persists the layout and density independently", async () => {
    const user = userEvent.setup({ delay: null });
    const view = mount("/settings?view=usage");
    const group = () => within(screen.getByRole("group", { name: "settings.usage.density" }));
    for (const mode of ["standard", "compact", "list"]) {
      const button = group().getByRole("button", { name: "settings.usage." + mode });
      expect(button.querySelector("[data-choice]")).toHaveAttribute("data-choice", mode);
      await user.click(button);
      expect(button).toHaveAttribute("aria-pressed", "true");
      expect(window.localStorage.getItem("tt.modelDensity.v1")).toBe(mode);
    }
    await user.click(screen.getByRole("button", { name: /settings.usage.toolbar/ }));
    view.unmount();
    mount("/settings?view=usage");
    expect(group().getByRole("button", { pressed: true })).toHaveTextContent("settings.usage.list");
    expect(screen.getByRole("button", { name: /settings.usage.toolbar/ })).toHaveAttribute("aria-pressed", "true");
    window.localStorage.removeItem("tt.modelDensity.v1");
    window.localStorage.removeItem("tt.usageLayout.v1");
  });

  it("renders the actual tool face, supports one-click logos and resets independently of layout", async () => {
    const user = userEvent.setup({ delay: null });
    const view = mount("/settings?view=usage");
    const card = () => document.querySelector(".tt-cards-demo .tt-provider-card");
    expect(card()).toHaveTextContent("51.0%");
    await user.click(screen.getByRole("button", { name: "settings.cards.iconsOnly" }));
    expect(card().textContent).toBe("");
    expect(card().getAttribute("aria-label")).toContain("51.00%");
    expect(card().querySelector("img,svg")).toBeTruthy();
    await user.click(screen.getByRole("switch", { name: "settings.cards.tokens" }));
    expect(card().textContent).toBe("6120000");
    view.unmount();
    mount("/settings?view=usage");
    expect(card().textContent).toBe("6120000");
    await user.click(screen.getByRole("switch", { name: "settings.cards.bar" }));
    expect(card().querySelector(".tt-card-meter i").style.width).toBe("51%");
    await user.click(screen.getByRole("button", { name: "settings.cards.reset" }));
    expect(card()).toHaveTextContent("51.0%");
    expect(card().querySelector(".tt-card-meter")).toBeNull();
    localStorage.clear();
  });

  it("keeps display and number formatting on their original link", () => {
    mount("/settings?view=theme");

    expect(pages().getByRole("tab", { name: "settings.appearance.view.theme" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("theme-palette")).toBeNull();
    expect(languageSelect()).toBeInTheDocument();
    expect(screen.getByLabelText("settings.appearance.preview")).toHaveTextContent("12.3M · 12,345,678");
    // The sidebar's switch has a page of its own now.
    expect(sidebarSwitch()).toBeNull();
  });

  it("lists the pages this build has: no effects page in a browser or in the Windows app", () => {
    mount();
    expect(pageNames()).toEqual(["settings.appearance.view.palette", "settings.appearance.view.glass", "settings.appearance.view.usage", "settings.appearance.view.sidebar", "settings.appearance.view.theme"]);

    cleanup();
    native.available = true;
    native.windows = true;
    native.settings = { platform: "windows", toastOnReset: true, confettiOnReset: false };
    mount();
    expect(pageNames()).toEqual(["settings.appearance.view.palette", "settings.appearance.view.glass", "settings.appearance.view.usage", "settings.appearance.view.sidebar", "settings.appearance.view.theme"]);
  });

  it("lists the effects page in a desktop app that has them", () => {
    native.available = true;
    native.settings = { platform: "macos" };

    mount();

    expect(pageNames()).toEqual([
      "settings.appearance.view.palette",
      "settings.appearance.view.glass",
      "settings.appearance.view.usage",
      "settings.appearance.view.sidebar",
      "settings.appearance.view.theme",
      "settings.appearance.view.alerts",
    ]);
  });

  it("moves the sidebar switch to its own page, writing the page into the address", async () => {
    mount();
    const user = userEvent.setup();

    await act(async () => {
      await user.click(pages().getByRole("tab", { name: "settings.appearance.view.sidebar" }));
    });

    expect(sidebarSwitch()).toHaveAttribute("aria-checked", "true");
    expect(languageSelect()).toBeNull();
    expect(screen.getByTestId("sidebar-nav-manager")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings?view=sidebar");

    // A switch that is on turns it off: the value is decided here, not by the click.
    await act(async () => {
      await user.click(sidebarSwitch());
    });
    expect(sidebar.setVisible).toHaveBeenCalledTimes(1);
    expect(sidebar.setVisible).toHaveBeenCalledWith(false);
    sidebar.visible = false;
    sidebar.setVisible.mockClear();
    // Leave the page and come back, so the switch shows the sidebar as hidden.
    await act(async () => {
      await user.click(pages().getByRole("tab", { name: "settings.appearance.view.theme" }));
    });
    await act(async () => {
      await user.click(pages().getByRole("tab", { name: "settings.appearance.view.sidebar" }));
    });
    expect(sidebarSwitch()).toHaveAttribute("aria-checked", "false");

    await act(async () => {
      await user.click(sidebarSwitch());
    });
    expect(sidebar.setVisible).toHaveBeenCalledWith(true);

    // Back to the first page, which is the Theme one and is left out of the address.
    await act(async () => {
      await user.click(pages().getByRole("tab", { name: "settings.appearance.view.palette" }));
    });

    expect(sidebarSwitch()).toBeNull();
    expect(screen.queryByTestId("sidebar-nav-manager")).toBeNull();
    expect(languageSelect()).toBeNull();
    expect(screen.getByTestId("theme-palette")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("/settings");
  });

  it("opens straight onto the sidebar page from its address", () => {
    mount("/settings?view=sidebar");

    expect(pages().getByRole("tab", { name: "settings.appearance.view.sidebar" })).toHaveAttribute("aria-selected", "true");
    expect(sidebarSwitch()).toBeInTheDocument();
  });

  it("offers the limit-reset effects on their own page, each with its own switch", async () => {
    native.available = true;
    native.settings = { platform: "macos", toastOnReset: true, confettiOnReset: true };
    mount();
    const user = userEvent.setup();

    await act(async () => {
      await user.click(pages().getByRole("tab", { name: "settings.appearance.view.alerts" }));
    });

    const toastSwitch = screen.getByRole("switch", { name: "settings.menubar.toastOnReset" });
    const confettiSwitch = screen.getByRole("switch", { name: "settings.menubar.confettiOnReset" });
    expect(toastSwitch).toHaveAttribute("aria-checked", "true");
    expect(confettiSwitch).toHaveAttribute("aria-checked", "true");
    expect(sidebarSwitch()).toBeNull();

    await act(async () => {
      await user.click(toastSwitch);
      await user.click(confettiSwitch);
    });

    expect(native.setSetting).toHaveBeenCalledWith("toastOnReset", false);
    expect(native.setSetting).toHaveBeenCalledWith("confettiOnReset", false);
  });

  it("reads the effects page as the first page where the app has no such effects", () => {
    native.available = true;
    native.windows = true;
    native.settings = { platform: "windows" };

    mount("/settings?view=alerts");

    expect(screen.queryByRole("tab", { name: "settings.appearance.view.alerts" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "settings.menubar.toastOnReset" })).toBeNull();
    expect(pages().getByRole("tab", { name: "settings.appearance.view.palette" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("theme-palette")).toBeInTheDocument();
  });

  // The range the dashboard opens on (upstream v1.5.57): chosen here, kept
  // where the dashboard reads it.
  it("chooses the range the dashboard opens on, and keeps the choice", async () => {
    window.localStorage.removeItem("tt.overviewPeriod");
    mount("/settings?view=usage");
    const user = userEvent.setup();

    expect(screen.getByRole("button", { name: "usage.period.month", pressed: true })).toBeInTheDocument();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "usage.period.week" }));
    });

    expect(window.localStorage.getItem("tt.overviewPeriod")).toBe("week");
    expect(screen.getByRole("button", { name: "usage.period.week", pressed: true })).toBeInTheDocument();
    // The sidebar's page is away from it.
    expect(sidebarSwitch()).toBeNull();
  });
});
