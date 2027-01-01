import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./SettingsPage.jsx";

const nativeSettingsMock = vi.hoisted(() => ({
  windows: false,
  available: true,
  settings: {},
  setSetting: vi.fn(),
}));

// Whether the dashboard is served by a local app, which decides if Data and
// the custom credit service have a page.
const hostMock = vi.hoisted(() => ({ local: true }));

const proxySettingsMock = vi.hoisted(() => ({
  available: false,
}));
const profileSettingsMock = vi.hoisted(() => ({
  settings: { enabled: false, signedIn: false, userId: "shared-settings-user" },
  hook: vi.fn(), accountReceived: null, navigate: null,
}));

// The cloud section stands in as what it was handed and whether it is shown.
const cloudMock = vi.hoisted(() => ({ received: null, active: null }));

const LABELS = {
  "settings.page.title": "Settings",
  "settings.nav.group.usage": "Usage & data",
  "settings.search.label": "Search settings",
  "settings.search.quick": "Frequently used",
  "settings.theme.look.backdrop": "Wallpaper",
  "settings.prices.rules.title": "Personal price rules",
  "settings.account.cloudSync": "Sync my data",
  "settings.search.empty": "No matches",
  "settings.search.clear": "Clear search",
  "settings.nav.choose": "Choose category",
  "settings.appearance.language.label": "Language",
  "settings.appearance.view.theme": "Display & format",
  "settings.appearance.view.glass": "Glass & backdrop",
  "settings.theme.look.blur": "Blur",
  "settings.usage.density": "Model cards",
  "settings.usage.compact": "Compact",
  "settings.usage.standard": "Regular",
  "settings.theme.look.liquid": "Glass strength",
  "settings.theme.look.transparency": "Glass transparency",
  "settings.theme.look.surfaces": "Glass for cards",
  "settings.appearance.currency.label": "Monnaie préférée",
  "settings.about.view.updates": "Updates",
  "settings.cloud.view.server": "Server",
  "settings.account.view.profile": "Public profile",
  "settings.nav.group.general": "General",
  "settings.nav.group.account": "Account",
  "settings.nav.group.other": "Other",
  // Apart from the group's own name, so that one is not mistaken for it.
  "settings.section.account": "The account",
  "settings.section.appearance": "Appearance",
  "settings.section.appearance.description": "Theme and display preferences",
  "settings.section.menubar": "App",
  "settings.section.menubar.description": "How the app starts",
  "settings.section.account.description": "Sign-in, the current account and its public page",
  "settings.section.cloud": "Cloud",
  "settings.section.cloud.description": "The server, the account on it, billing and sync",
  "settings.section.prices": "Model prices",
  "settings.section.limits": "Usage & Limits",
  "settings.section.limits.description": "Usage display and providers",
  "settings.section.labs": "Labs",
  "settings.section.labs.description": "Experimental insights",
  "settings.section.about": "About",
  "settings.section.about.description": "What Token Tracker is and who builds it",
  "settings.section.network": "Network",
  "settings.section.network.description": "Proxy configuration",
  "settings.limits.providers": "Providers",
  "settings.limits.view.label": "Usage & Limits pages",
  "settings.limits.view.display": "Display",
  "settings.limits.view.custom": "Custom credit",
  "settings.local_data.title": "Data",
  "limits.settings.display_mode_label": "Usage Display",
};

vi.mock("../lib/copy", () => ({
  copy: (key) => LABELS[key] || key,
  getCopyLocale: () => "en",
}));

vi.mock("../lib/native-bridge", () => ({
  isNativeApp: () => true,
  isNativeWindowsApp: () => nativeSettingsMock.windows,
  isBridgeAvailable: () => nativeSettingsMock.available,
}));

vi.mock("../hooks/use-limits-display-prefs.js", () => ({
  LIMIT_DISPLAY_MODES: { USED: "used", REMAINING: "remaining" },
  useLimitsDisplayPrefs: () => ({
    displayMode: "used",
    setDisplayMode: vi.fn(),
    showSubscriptions: true,
    setShowSubscriptions: vi.fn(),
  }),
}));

vi.mock("../lib/host-mode", () => ({
  isLocalDashboardHost: () => hostMock.local,
}));

vi.mock("../components/settings/CustomCreditSettings.jsx", () => ({
  CustomCreditSettings: ({ active }) => <div data-testid="custom-credit" data-active={String(active)} />,
}));

vi.mock("../hooks/use-native-settings.js", () => ({
  useNativeSettings: () => ({
    available: nativeSettingsMock.available,
    settings: nativeSettingsMock.settings,
    setSetting: nativeSettingsMock.setSetting,
  }),
}));

vi.mock("../hooks/use-instance-settings.js", () => ({
  useInstanceSettings: () => ({ available: hostMock.local }),
}));

vi.mock("../hooks/use-proxy-settings.js", () => ({
  useProxySettings: () => ({
    available: proxySettingsMock.available,
    loading: false,
    config: { mode: "system", protocol: "http", host: "", port: "", effective: "none" },
    save: vi.fn(),
    testConnection: vi.fn(),
  }),
}));

vi.mock("../components/settings/AppearanceSection.jsx", () => ({
  AppearanceSection: () => (
    <div data-testid="appearance-content">
      <div data-settings-label="Model cards">
        <button type="button" aria-pressed="true">{LABELS["settings.usage.standard"]}</button>
      </div>
    </div>
  ),
}));

vi.mock("../components/settings/MenuBarSection.jsx", () => ({
  MenuBarSection: () => <div data-testid="native-content" />,
  NativeAppFooter: () => <footer data-testid="settings-footer" />,
}));

vi.mock("../components/settings/AccountSection.jsx", () => ({
  AccountSection: ({ settings }) => {
    profileSettingsMock.accountReceived = settings;
    return <div data-testid="account-content" />;
  },
}));
vi.mock("../components/settings/CloudSection.jsx", () => ({
  CloudSection: ({ settings, active }) => {
    cloudMock.received = settings;
    cloudMock.active = active;
    return <div data-testid="cloud-content" />;
  },
}));
vi.mock("../components/settings/useAccountProfileSettings.js", () => ({
  useAccountProfileSettings: () => { profileSettingsMock.hook(); return profileSettingsMock.settings; },
}));

vi.mock("../components/settings/LabsSection.jsx", () => ({
  LabsSection: () => <div data-testid="labs-content" />,
}));

vi.mock("../components/settings/AboutSection.jsx", () => ({
  AboutSection: () => <div data-testid="about-content" />,
}));

vi.mock("../components/settings/NetworkSection.jsx", () => ({
  NetworkSection: () => <div data-testid="network-content" />,
}));

vi.mock("../components/LimitsSettingsPanel.jsx", () => ({
  LimitsSettingsPanel: () => <div data-testid="limits-content" />,
}));

vi.mock("../components/settings/Controls.jsx", () => ({
  SectionCard: ({ title, children }) => (
    <div data-testid="section-card" data-section-card-title={title}>
      {children}
    </div>
  ),
  SettingsRow: ({ label, control }) => (
    <div>
      <span>{label}</span>
      {control}
    </div>
  ),
  SegmentedControl: () => <div data-testid="limits-mode" />,
  ToggleSwitch: ({ checked, onChange, disabled, ariaLabel }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      disabled={disabled}
    />
  ),
}));

function Location() {
  const location = useLocation();
  profileSettingsMock.navigate = useNavigate();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}
function renderSettings(initialPath = "/settings") {
  return render(
    <MemoryRouter initialEntries={Array.isArray(initialPath) ? initialPath : [initialPath]}>
      <SettingsPage />
      <Location />
    </MemoryRouter>,
  );
}
// True when the first element comes before the second in the document.
const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("SettingsPage category navigation", () => {
  beforeEach(() => {
    nativeSettingsMock.windows = false;
    nativeSettingsMock.available = true;
    nativeSettingsMock.settings = {};
    nativeSettingsMock.setSetting.mockReset();
    hostMock.local = true;
    proxySettingsMock.available = false;
    profileSettingsMock.hook.mockReset();
    profileSettingsMock.accountReceived = null;
    profileSettingsMock.accountActive = null;
    cloudMock.received = null;
    cloudMock.active = null;
  });

  it("switches the visible category while keeping every section mounted", async () => {
    const user = userEvent.setup();
    const { container } = renderSettings();

    const appearanceButton = screen.getByRole("button", { name: "Appearance" });
    const accountButton = screen.getByRole("button", { name: "The account" });
    const appearancePanel = container.querySelector('[data-settings-panel="appearance"]');
    const accountPanel = container.querySelector('[data-settings-panel="account"]');

    expect(screen.getByText("Usage & data")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getAllByText("Account").length).toBeGreaterThan(0);
    expect(screen.getByText("Other")).toBeInTheDocument();
    expect(appearanceButton).toHaveAttribute("aria-current", "page");
    expect(appearancePanel).not.toHaveAttribute("hidden");
    expect(accountPanel).toHaveAttribute("hidden");
    expect(screen.getByTestId("appearance-content")).toBeInTheDocument();
    expect(screen.getByTestId("account-content")).toBeInTheDocument();

    await act(async () => {
      await user.click(accountButton);
    });

    expect(accountButton).toHaveAttribute("aria-current", "page");
    expect(appearanceButton).not.toHaveAttribute("aria-current");
    expect(appearancePanel).toHaveAttribute("hidden");
    expect(accountPanel).not.toHaveAttribute("hidden");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
  });

  // The cloud service is a section of its own again, as it was until 2.2.0:
  // the server is changed from here without going through another section.
  it("gives the cloud service a section of its own, after the account, and shares the account settings with it", () => {
    const { container } = renderSettings("/settings?section=cloud");
    const cloudButton = screen.getByRole("button", { name: "Cloud" });
    const cloudPanel = container.querySelector('[data-settings-panel="cloud"]');
    const accountButton = screen.getByRole("button", { name: "The account" });

    expect(cloudButton).toHaveAttribute("aria-current", "page");
    expect(cloudButton).toHaveAttribute("aria-controls", "settings-panel-cloud");
    expect(cloudPanel).toHaveAttribute("aria-labelledby", "settings-nav-cloud");
    expect(cloudPanel).not.toHaveAttribute("hidden");
    // Set in from the edge: the type scale and the width its cards are laid
    // out by are the cloud page's own.
    expect(cloudPanel).toHaveClass("tt-cloud-settings");
    expect(container.querySelector('[data-settings-panel="account"]')).toHaveAttribute("hidden");
    expect(cloudMock.received).toBe(profileSettingsMock.settings);
    expect(cloudMock.active).toBe(true);
    expect(screen.getByTestId("cloud-content")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=cloud");
    // It stands in the account's group, after the account itself.
    expect(cloudButton.closest("nav").textContent).toContain("Account");
    expect(precedes(accountButton, cloudButton)).toBe(true);
    // One reading of the settings for both sections.
    expect(profileSettingsMock.hook).toHaveBeenCalledTimes(1);

    act(() => { profileSettingsMock.navigate("/settings?section=about"); });

    expect(cloudPanel).toHaveAttribute("hidden");
    expect(cloudMock.active).toBe(false);
  });

  // From 2.2.1 to 2.2.4 the cloud service was a page of the account section,
  // and its pages had these names there.
  it.each([
    ["cloud", "account"],
    ["cloud-server", null],
    ["cloud-tools", "tools"],
  ])("answers the address the cloud page %s had under the account section with the cloud section's own", (then, now) => {
    renderSettings(`/settings?section=account&view=${then}&source=trial`);

    const expected = `/settings?section=cloud${now ? `&view=${now}` : ""}&source=trial`;
    expect(screen.getByTestId("location")).toHaveTextContent(expected);
    expect(screen.getByRole("button", { name: "Cloud" })).toHaveAttribute("aria-current", "page");
  });

  it("leaves the account's own pages to the account section", () => {
    renderSettings("/settings?section=account&view=profile");

    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&view=profile");
    expect(screen.getByRole("button", { name: "The account" })).toHaveAttribute("aria-current", "page");
    expect(cloudMock.active).toBe(false);
  });

  it("tells the cloud section when it stops being the one shown, as on browser Back", async () => {
    renderSettings(["/settings?section=cloud", "/settings?section=about"]);
    expect(cloudMock.active).toBe(false);
    await act(async () => { profileSettingsMock.navigate(-1); });
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=cloud");
    expect(cloudMock.active).toBe(true);
    expect(screen.getByTestId("cloud-content")).toBeInTheDocument();
    expect(cloudMock.received).toBe(profileSettingsMock.settings);
    await act(async () => { profileSettingsMock.navigate(1); });
    expect(cloudMock.active).toBe(false);
  });

  it("omits the network category when the local proxy API is unavailable", () => {
    proxySettingsMock.available = false;
    const { container } = renderSettings();

    expect(screen.queryByRole("button", { name: "Network" })).not.toBeInTheDocument();
    expect(container.querySelector('[data-settings-panel="network"]')).toBeNull();
  });

  it("shows the network category when the local proxy API is available", () => {
    proxySettingsMock.available = true;
    const { container } = renderSettings();

    expect(screen.getByRole("button", { name: "Network" })).toBeInTheDocument();
    expect(container.querySelector('[data-settings-panel="network"]')).not.toBeNull();
    expect(screen.getByTestId("network-content")).toBeInTheDocument();
  });

  it("omits the native-app category when the native bridge is unavailable", () => {
    nativeSettingsMock.available = false;
    const { container } = renderSettings();

    expect(screen.queryByRole("button", { name: "App" })).not.toBeInTheDocument();
    expect(container.querySelector('[data-settings-panel="native-app"]')).toBeNull();
    expect(screen.getByRole("button", { name: "Appearance" })).toHaveAttribute("aria-current", "page");
  });

  it("lists the pages in the order a person meets them", () => {
    const { container } = renderSettings();

    const labels = [...container.querySelector("nav").querySelectorAll("button")].map((button) => button.textContent);
    expect(labels).toEqual(["Appearance", "App", "Usage & Limits", "Model prices", "Data", "The account", "Cloud", "Labs", "About"]);
  });

  it("navigates the available categories with arrows and Home/End without taking modified keys", async () => {
    const user = userEvent.setup();
    nativeSettingsMock.available = false;
    renderSettings("/settings?source=trial");
    const nav = within(screen.getByRole("navigation", { name: "Settings" }));
    const start = nav.getByRole("button", { name: "Appearance" });
    start.focus();
    await user.keyboard("{ArrowDown}");
    expect(nav.getByRole("button", { name: "Usage & Limits" })).toHaveFocus();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?source=trial&section=limits");
    await user.keyboard("{End}");
    expect(nav.getByRole("button", { name: "About" })).toHaveFocus();
    await user.keyboard("{ArrowDown}{Alt>}{ArrowUp}{/Alt}");
    expect(start).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(nav.getByRole("button", { name: "About" })).toHaveAttribute("aria-current", "page");
    await user.keyboard("{Home}");
    expect(start).toHaveFocus();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?source=trial");
  });

  it("finds a translated setting by keyboard and preserves unrelated URL parameters", async () => {
    const user = userEvent.setup();
    renderSettings("/settings?section=limits&view=providers&source=trial");
    const search = screen.getByRole("combobox", { name: "Search settings" });
    await user.keyboard("/");
    expect(search).toHaveFocus();
    await user.keyboard("lAngUage");
    expect(screen.getByRole("option", { name: /Language.*Appearance.*Display/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?view=theme&source=trial");
    expect(search).toHaveValue("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("finds multiple controls on one page, including a section plus a setting", async () => {
    const user = userEvent.setup({ delay: null });
    renderSettings();
    const search = screen.getByRole("combobox", { name: "Search settings" });
    await user.type(search, "glass");
    const results = within(screen.getByRole("listbox"));
    expect(results.getByRole("option", { name: /Glass transparency/ })).toBeVisible();
    expect(results.getByRole("option", { name: /Glass strength/ })).toBeVisible();
    await user.clear(search);
    await user.type(search, "appearance / blur");
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?view=glass");
    await user.type(search, "preferee");
    expect(screen.getByRole("option", { name: /Monnaie préférée/ })).toBeVisible();
  });

  it("lands on the setting row even for a choice and a repeated same-view search", async () => {
    const user = userEvent.setup({ delay: null });
    renderSettings("/settings?view=theme");
    for (const term of ["Compact", "Model cards"]) {
      await user.type(screen.getByRole("combobox", { name: "Search settings" }), term + "{Enter}");
      const selected = screen.getByRole("button", { name: "Regular" });
      expect(selected).toHaveFocus();
      expect(selected).toHaveAttribute("aria-pressed", "true");
      expect(selected.parentElement).toHaveAttribute("data-settings-found");
      await user.keyboard("{Tab}");
      expect(selected.parentElement).not.toHaveAttribute("data-settings-found");
    }
  });

  it("offers fixed shortcuts, respects composition and never saves the user's query", async () => {
    const user = userEvent.setup({ delay: null });
    renderSettings();
    const search = screen.getByRole("combobox", { name: "Search settings" });
    await user.keyboard("/");
    expect(screen.getByText("Frequently used")).toBeVisible();
    expect(screen.getByRole("option", { name: /Language/ })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(search).toHaveFocus();
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox")).toBeVisible();
    await user.type(search, "blur");
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    expect(search).toHaveValue("blur");
    await user.keyboard("{Escape}{Escape}");
    expect(search).not.toHaveFocus();
    await user.keyboard("/");
    expect(search).toHaveValue("");
    expect(screen.getByText("Frequently used")).toBeVisible();
  });

  it("keeps slash input and the global command shortcut available while editing", async () => {
    const user = userEvent.setup();
    renderSettings();
    const search = screen.getByRole("combobox", { name: "Search settings" });
    await user.keyboard("{Control>}k{/Control}");
    expect(search).not.toHaveFocus();
    await user.type(search, "a/b");
    expect(search).toHaveValue("a/b");
  });

  it("searches subpages, cycles results and lets Escape dismiss them", async () => {
    const user = userEvent.setup();
    renderSettings();
    const search = screen.getByRole("combobox", { name: "Search settings" });
    await user.type(search, "display");
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.length).toBeGreaterThan(1);
    await user.keyboard("{ArrowUp}");
    expect(options.at(-1)).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(search, "Blur");
    await user.click(screen.getByRole("option", { name: /Blur/ }));
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?view=glass");
  });

  it("omits signed-out, desktop and local-only pages from hosted search", async () => {
    nativeSettingsMock.available = false;
    hostMock.local = false;
    const user = userEvent.setup();
    renderSettings();
    const search = screen.getByRole("combobox", { name: "Search settings" });
    for (const text of ["Public profile", "Custom credit", "Server", "Network", "Personal price rules", "Sync my data"]) {
      await user.type(search, text);
      expect(screen.getByText("No matches")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Clear search" }));
    }
    await user.type(search, "Providers{Enter}");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=limits&view=providers");
  });

  it("keeps the compact category picker in sync with deep links and the rail", async () => {
    const user = userEvent.setup();
    renderSettings("/settings?section=limits&view=providers");
    const picker = screen.getByRole("combobox", { name: "Choose category" });
    expect(picker).toHaveValue("limits");
    await user.selectOptions(picker, "about");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=about");
    expect(screen.getByRole("button", { name: "About" })).toHaveAttribute("aria-current", "page");
  });

  it("leaves a section's sub-page behind when another section is chosen", async () => {
    renderSettings("/settings?section=about&view=roadmap");

    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Usage & Limits" }));
    });

    // A page belongs to the section it was chosen in.
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=limits");
  });

  it("selects Usage & Limits from a settings deep link", () => {
    const { container } = renderSettings("/settings?section=limits");

    expect(screen.getByRole("button", { name: "Usage & Limits" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(container.querySelector('[data-settings-panel="limits"]')).not.toHaveAttribute("hidden");
    expect(container.querySelector('[data-settings-panel="appearance"]')).toHaveAttribute("hidden");
  });

  it("selects About from its deep link and keeps it inside the App group", () => {
    const { container } = renderSettings("/settings?section=about");

    const aboutButton = screen.getByRole("button", { name: "About" });
    expect(aboutButton).toHaveAttribute("aria-current", "page");
    expect(aboutButton.closest("nav").textContent).toContain("Other");
    expect(container.querySelector('[data-settings-panel="about"]')).not.toHaveAttribute("hidden");
    expect(container.querySelector('[data-settings-panel="appearance"]')).toHaveAttribute("hidden");
    expect(screen.getByTestId("about-content")).toBeInTheDocument();
  });

  it("splits Usage & Limits into pages, and opens on how usage is shown", () => {
    const { container } = renderSettings("/settings?section=limits");
    const panel = container.querySelector('[data-settings-panel="limits"]');

    const pages = within(panel).getByRole("tablist", { name: "Usage & Limits pages" });
    expect(within(pages).getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Display",
      "Custom credit",
      "Providers",
    ]);
    expect(within(pages).getByRole("tab", { name: "Display" })).toHaveAttribute("aria-selected", "true");

    const [displayCard] = within(panel).getAllByTestId("section-card");
    expect(displayCard.dataset.sectionCardTitle).toBe("Display");
    expect(within(displayCard).getByTestId("limits-mode")).toBeInTheDocument();
    expect(within(displayCard).getByRole("switch", { name: "settings.limits.showSubscriptions" })).toBeInTheDocument();
    // This fork: the Limits page leaves out the providers that are not connected.
    expect(within(displayCard).getByRole("switch", { name: "limits.settings.hideUnconnected" })).toBeInTheDocument();
    expect(within(panel).queryByTestId("limits-content")).toBeNull();
    expect(within(panel).queryByTestId("custom-credit")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=limits");
  });

  it("moves to the providers and the custom credit service from their pages", async () => {
    const user = userEvent.setup();
    const { container } = renderSettings("/settings?section=limits");
    const panel = () => container.querySelector('[data-settings-panel="limits"]');

    await act(async () => {
      await user.click(within(panel()).getByRole("tab", { name: "Providers" }));
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=limits&view=providers");
    expect(within(panel()).getByTestId("limits-content")).toBeInTheDocument();
    expect(within(panel()).queryByTestId("limits-mode")).toBeNull();

    await act(async () => {
      await user.click(within(panel()).getByRole("tab", { name: "Custom credit" }));
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=limits&view=custom");
    const customCredit = screen.getByTestId("custom-credit");
    expect(customCredit).toHaveAttribute("data-active", "true");
    expect(panel().contains(customCredit)).toBe(true);
    expect(within(panel()).queryByTestId("limits-content")).toBeNull();
  });

  it("reads a page it cannot show as the first one", () => {
    // The custom credit service has a page only where a local app backs the dashboard.
    hostMock.local = false;
    const { container } = renderSettings("/settings?section=limits&view=custom");
    const panel = container.querySelector('[data-settings-panel="limits"]');

    expect(screen.queryByRole("button", { name: "Data" })).not.toBeInTheDocument();
    const pages = within(panel).getByRole("tablist", { name: "Usage & Limits pages" });
    expect(within(pages).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Display", "Providers"]);
    expect(within(panel).queryByTestId("custom-credit")).toBeNull();
    expect(within(panel).getByTestId("limits-mode")).toBeInTheDocument();
  });

  it("keeps the custom credit service's page, but not active, while another section is shown", () => {
    renderSettings("/settings?section=limits&view=custom");

    expect(screen.getByTestId("custom-credit")).toHaveAttribute("data-active", "true");

    // Sections stay mounted while hidden, so the service waits for its turn
    // before reading its settings.
    act(() => {
      profileSettingsMock.navigate("/settings?section=about&view=custom");
    });

    expect(screen.getByTestId("custom-credit")).toHaveAttribute("data-active", "false");
  });
});
