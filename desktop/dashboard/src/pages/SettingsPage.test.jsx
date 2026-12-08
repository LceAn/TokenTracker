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
  hook: vi.fn(), accountReceived: null, cloudReceived: null, cloudActive: null, navigate: null,
}));

const LABELS = {
  "settings.page.title": "Settings",
  "settings.page.subtitle": "Manage your preferences",
  "settings.nav.group.general": "General",
  "settings.nav.group.account": "Account",
  "settings.nav.group.other": "Other",
  "settings.section.account.profile": "Profile",
  "settings.section.appearance": "Appearance",
  "settings.section.appearance.description": "Theme and display preferences",
  "settings.section.menubar": "App",
  "settings.section.menubar.description": "How the app starts",
  "settings.section.account": "Account",
  "settings.section.account.description": "Public profile and account details",
  "settings.section.cloud": "Cloud",
  "settings.section.prices": "Model prices",
  "settings.section.cloud.description": "Cloud membership, billing and sync",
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
  AppearanceSection: () => <div data-testid="appearance-content" />,
}));

vi.mock("../components/settings/MenuBarSection.jsx", () => ({
  MenuBarSection: () => <div data-testid="native-content" />,
  NativeAppFooter: () => <footer data-testid="settings-footer" />,
}));

vi.mock("../components/settings/AccountSection.jsx", () => ({
  AccountSection: ({ settings }) => { profileSettingsMock.accountReceived = settings; return <div data-testid="account-content" />; },
}));
vi.mock("../components/settings/CloudSection.jsx", () => ({
  CloudSection: ({ settings, active }) => { profileSettingsMock.cloudReceived = settings; profileSettingsMock.cloudActive = active; return <div data-testid="cloud-content" />; },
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
    profileSettingsMock.cloudReceived = null;
    profileSettingsMock.cloudActive = null;
  });

  it("switches the visible category while keeping every section mounted", async () => {
    const user = userEvent.setup();
    const { container } = renderSettings();

    const appearanceButton = screen.getByRole("button", { name: "Appearance" });
    const accountButton = screen.getByRole("button", { name: "Profile" });
    const appearancePanel = container.querySelector('[data-settings-panel="appearance"]');
    const accountPanel = container.querySelector('[data-settings-panel="account"]');

    expect(screen.getByText("Manage your preferences")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("Account")).toBeInTheDocument();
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
  });

  it("opens the dedicated Personal Cloud panel from its deep link with one shared account state", async () => {
    const { container } = renderSettings("/settings?section=cloud&source=trial");
    const cloudButton = screen.getByRole("button", { name: "Cloud", exact: true });
    const accountButton = screen.getByRole("button", { name: "Profile", exact: true });
    const cloudPanel = container.querySelector('[data-settings-panel="cloud"]');
    const accountPanel = container.querySelector('[data-settings-panel="account"]');
    expect(profileSettingsMock.hook).toHaveBeenCalledTimes(1);
    expect(profileSettingsMock.accountReceived).toBe(profileSettingsMock.settings);
    expect(profileSettingsMock.cloudReceived).toBe(profileSettingsMock.settings);
    expect(cloudButton).toHaveAttribute("aria-current", "page");
    expect(cloudButton).toHaveAttribute("aria-controls", "settings-panel-cloud");
    expect(cloudPanel).toHaveAttribute("aria-labelledby", "settings-nav-cloud");
    expect(cloudPanel).not.toHaveAttribute("hidden");
    expect(cloudPanel).toHaveClass("tt-cloud-settings");
    expect(container.firstChild).not.toHaveClass("tt-cloud-settings");
    expect(screen.queryByText("Cloud membership, billing and sync")).not.toBeInTheDocument();
    expect(accountPanel).toHaveAttribute("hidden");
    expect(cloudButton.closest("nav").textContent).toContain("Account");
    await act(async () => { await userEvent.click(accountButton); });
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account&source=trial");
    expect(accountButton).toHaveFocus();
    expect(accountPanel).not.toHaveAttribute("hidden");
    expect(cloudPanel).toHaveAttribute("hidden");
    expect(container.firstChild).not.toHaveClass("tt-cloud-settings");
    await act(async () => { await userEvent.click(cloudButton); });
    expect(cloudButton).toHaveFocus();
    expect(cloudPanel).toHaveClass("tt-cloud-settings");
    expect(container.firstChild).not.toHaveClass("tt-cloud-settings");
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=cloud&source=trial");
    expect(screen.getByTestId("account-content")).toBeInTheDocument();
    expect(screen.getByTestId("cloud-content")).toBeInTheDocument();
  });

  it("deactivates Cloud portals on browser Back while retaining the shared account section state", async () => {
    renderSettings(["/settings?section=account", "/settings?section=cloud"]);
    expect(profileSettingsMock.cloudActive).toBe(true);
    await act(async () => { profileSettingsMock.navigate(-1); });
    expect(screen.getByTestId("location")).toHaveTextContent("/settings?section=account");
    expect(profileSettingsMock.cloudActive).toBe(false);
    expect(screen.getByTestId("cloud-content")).toBeInTheDocument();
    expect(profileSettingsMock.cloudReceived).toBe(profileSettingsMock.settings);
    await act(async () => { profileSettingsMock.navigate(1); });
    expect(profileSettingsMock.cloudActive).toBe(true);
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
    expect(labels).toEqual(["Appearance", "App", "Model prices", "Data", "Usage & Limits", "Profile", "Cloud", "About", "Labs"]);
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
