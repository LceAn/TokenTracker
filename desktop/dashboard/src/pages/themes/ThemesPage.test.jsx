import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemesPage } from "./ThemesPage.jsx";
import { copy } from "../../lib/copy";
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseTheme, parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { ISSUES_URL } from "../../lib/release-repo";
import { ThemeSchemaProvider } from "../../ui/foundation/ThemeSchemaProvider.jsx";

// This fork: the site's themes page (/themes). The tests hold what it offers —
// the default look and every theme that comes with the app, each with its code
// to copy and paste under Settings — and where it sends someone who has made
// one of their own.
vi.mock("../../lib/copy", () => ({ copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key) }));
vi.mock("../../lib/config", () => ({ siteUrl: (path) => `https://instance.example${path}` }));
// The page's header carries the site's light/dark switch, which reads the theme.
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

const showToastMock = vi.hoisted(() => vi.fn());
vi.mock("../../ui/components/Toast.jsx", () => ({ showToast: showToastMock }));
// This fork: three of the themes ask for a badge before their code is given
// out. The visitor here is signed in and holds all three, unless a test says otherwise.
const held = vi.hoisted(() => ({ badges: [], signedIn: true }));
vi.mock("../../hooks/use-cloud-badges.js", () => ({
  useCloudBadges: () => ({ status: "ready", achievements: held.badges, signedIn: held.signedIn, settled: true, withheld: [] }),
}));

const clipboard = vi.hoisted(() => ({ allowed: true, written: [] }));
vi.mock("../../lib/safe-browser", () => ({
  safeWriteClipboard: async (text) => {
    clipboard.written.push(text);
    return clipboard.allowed;
  },
}));

const DEFAULT_NAME = "settings.theme.default_name";

function mount() {
  return render(
    <MemoryRouter>
      <ThemeSchemaProvider>
        <ThemesPage />
      </ThemeSchemaProvider>
    </MemoryRouter>,
  );
}

const cardOf = (theme) => document.getElementById(theme.id);
const copyButton = (theme) => within(cardOf(theme)).getByRole("button", { name: "themes.copy" });
const worn = (index) => parseTheme(BUILT_IN_THEMES[index]).theme;

const EARNS_ALL = [{ id: "streak", tier: 2 }, { id: "veteran", tier: 1 }, { id: "token_titan", tier: 2 }];
const TIERS = ["", "bronze", "silver", "gold", "diamond"];

beforeEach(() => {
  window.localStorage.clear();
  showToastMock.mockReset();
  clipboard.written.length = 0;
  clipboard.allowed = true;
  held.badges = EARNS_ALL;
  held.signedIn = true;
});

describe("ThemesPage (this fork)", () => {
  it("offers the default look and every theme that comes with the app, each under its own name", () => {
    mount();
    expect(screen.getByRole("heading", { level: 1, name: "themes.title" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: DEFAULT_NAME })).toBeInTheDocument();
    for (const source of BUILT_IN_THEMES) {
      const theme = parseTheme(source).theme;
      expect(cardOf(theme)).not.toBeNull();
      expect(within(cardOf(theme)).getByRole("heading", { level: 3, name: `settings.theme.name.${source.id}` })).toBeInTheDocument();
    }
    // Only a theme has code to carry away: the default look is what the page wears with no theme.
    const defaultCard = screen.getByRole("heading", { level: 3, name: DEFAULT_NAME }).closest("article");
    expect(within(defaultCard).queryByRole("button", { name: "themes.copy" })).toBeNull();
    expect(within(defaultCard).getByRole("button", { name: "studio.edit" })).toBeEnabled();
    for (const source of BUILT_IN_THEMES) {
      expect(copyButton(parseTheme(source).theme)).toBeInTheDocument();
    }
  });

  it("copies a theme's code whole, and says so", async () => {
    mount();
    const theme = worn(0);
    fireEvent.click(copyButton(theme));
    await waitFor(() => expect(showToastMock).toHaveBeenCalledWith(expect.objectContaining({ title: "themes.copied" })));
    expect(clipboard.written).toEqual([serializeTheme(theme)]);
    const back = parseThemeText(clipboard.written[0]).theme;
    expect(back.id).toBe(theme.id);
    expect(back.colors).toEqual(theme.colors);
    expect(back.glass).toEqual(theme.glass);
    // Nothing is laid out to copy by hand where the clipboard took it.
    expect(cardOf(theme).querySelector("pre")).toBeNull();
  });

  it("lays a theme's code out to copy by hand where the clipboard is refused", async () => {
    clipboard.allowed = false;
    mount();
    const theme = worn(1);
    fireEvent.click(copyButton(theme));
    const laid = await within(cardOf(theme)).findByText(/"schema"/);
    expect(parseThemeText(laid.textContent).theme.id).toBe(theme.id);
    expect(showToastMock).not.toHaveBeenCalled();
  });

  it("keeps the file formats behind help and offers suggestions separately from publishing", () => {
    mount();
    expect(screen.getAllByRole("button", { name: /^studio.download ·/ })).toHaveLength(6);
    const how = screen.getByRole("region", { name: "themes.how.title" });
    expect(within(how).getByText("themes.how.body")).not.toBeVisible();
    expect(within(how).getByText("themes.how.start")).not.toBeVisible();
    expect(within(how).getByText("tt-pack/v1")).not.toBeVisible();
    fireEvent.click(within(how).getByText("themes.how.files"));
    expect(within(how).getByText("tt-theme/v1")).toBeVisible();
    expect(within(how).getByText("tt-pack/v1")).toBeVisible();
    fireEvent.click(within(how).getByText("themes.how.community"));
    const offer = within(how).getByRole("link", { name: "themes.share" });
    expect(offer.getAttribute("href")).toBe(`${ISSUES_URL}/new/choose`);
    expect(offer.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("opens a built-in as an editable interface-only copy without applying it", () => {
    mount();
    fireEvent.click(within(cardOf(worn(0))).getByRole("button", { name:"studio.edit" }));
    expect(screen.getByLabelText("studio.name")).toHaveValue("settings.theme.name.sea-salt");
    expect(screen.getByLabelText("studio.dashboard")).toBeChecked();
    expect(screen.getByLabelText("studio.widget")).not.toBeChecked();
    expect(screen.getByLabelText("studio.pet")).not.toBeChecked();
    expect(screen.getByRole("button", {name: "themes.exportColors"})).toBeEnabled();
  });

  it("gives no code for a theme the account has not earned, and says on its card what opens it", () => {
    held.badges = [];
    mount();
    for (const source of BUILT_IN_THEMES) {
      const theme = parseTheme(source).theme;
      const card = cardOf(theme);
      if (!theme.unlock) {
        expect(copyButton(theme)).toBeInTheDocument();
        continue;
      }
      expect(within(card).queryByRole("button")).toBeNull();
      const ask = theme.unlock;
      expect(card).toHaveTextContent(copy("settings.theme.unlock.with", { badge: copy(`achievements.badge.${ask.badge}.name`), tier: copy(`achievements.tier.${TIERS[ask.tier]}`) }));
    }
    expect(screen.getByText("themes.unlock_note")).toBeTruthy();
  });

  it("says nothing is shut while every badge is held", () => {
    mount();
    for (const source of BUILT_IN_THEMES) expect(copyButton(parseTheme(source).theme)).toBeInTheDocument();
    expect(screen.queryByText("themes.unlock_note")).toBeNull();
  });

  it("tells a visitor signed out to sign in first, and says under the cards how a shut theme opens", () => {
    held.badges = [];
    held.signedIn = false;
    mount();
    expect(cardOf(worn(1))).toHaveTextContent("settings.theme.unlock.sign_in:");
    expect(screen.getByText("themes.unlock_note")).toBeInTheDocument();
  });

  it("is the themes place of the site's header, and shares its own address", async () => {
    mount();
    const nav = screen.getByRole("navigation", { name: "public.nav.label" });
    expect(within(nav).getByRole("link", { name: "public.nav.themes" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "features.share" }));
    await waitFor(() => expect(clipboard.written).toEqual(["https://instance.example/themes"]));
  });
});
