import React from "react";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette.jsx";

// The sidebar's pages by name; the copy module is replaced so that the list
// reads the same names as the tests do.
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
  "widgets.win.title": "System tray & widgets",
  "nav.pet": "Desktop pet",
  "tools.nav.reset_radar": "Reset Radar",
  "nav.skills": "Skills",
  "nav.ip_check": "IP check",
  "nav.service_status": "Service status",
  "nav.settings": "Settings",
  "nav.account": "Account page",
  "cmdk.group.pages": "Pages",
  "cmdk.open_aria": "Command menu",
  "cmdk.placeholder": "Search",
};

// What the build is: Linux has no system widget page.
const native = vi.hoisted(() => ({ windows: false }));

vi.mock("../../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));

vi.mock("../../../lib/native-bridge.js", () => ({
  isNativeApp: () => false,
  isNativeEmbed: () => false,
  isNativeWindowsApp: () => native.windows,
  isNativeLinuxApp: () => false,
}));

vi.mock("../../../hooks/useLocale.js", () => ({
  useLocale: () => ({ resolvedLocale: "en" }),
}));

vi.mock("../../../lib/skills-api", () => ({
  getInstalledSkills: vi.fn().mockResolvedValue({ skills: [] }),
}));

// The sidebar's module carries the list of pages; its other parts are not rendered here.
vi.mock("../../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => ({ update: null, openUpdates: vi.fn() }),
}));
vi.mock("../../../hooks/useTheme.js", () => ({
  useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: vi.fn() }),
}));
vi.mock("../../../components/InsforgeUserHeaderControls.jsx", () => ({
  InsforgeUserHeaderControls: () => null,
}));
vi.mock("../util/should-fetch-github-stars.js", () => ({
  shouldFetchGithubStars: () => false,
}));

const CHOICE_KEY = "tt.sidebarNav.v1";

function mount() {
  return render(
    <MemoryRouter>
      <CommandPalette />
    </MemoryRouter>,
  );
}

async function openPalette(user) {
  await act(async () => {
    await user.keyboard("{Control>}k{/Control}");
  });
  return within(screen.getByRole("listbox"));
}

// The name of each page offered: the option's own text, without its group.
const pagesOf = (listbox) => listbox.getAllByRole("option").map((option) => option.querySelector("span.font-medium").textContent);

beforeEach(() => {
  window.localStorage.clear();
  native.windows = false;
  // The palette scrolls its highlighted row into view; jsdom has no scrolling.
  window.Element.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

describe("CommandPalette pages", () => {
  it("offers the sidebar's pages in the order it lists them, and not the hidden ones", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(CHOICE_KEY, JSON.stringify({
      groups: [
        { id: "tools", items: ["pet", "usage"] },
        { id: "general", items: ["limits"] },
        { id: "account", items: ["settings"] },
      ],
      hidden: ["skills", "widgets", "settings"],
    }));
    mount();

    const listbox = await openPalette(user);

    // Tools leads, as chosen; the pages not placed follow the ones that were,
    // in their own groups; Skills and Widgets are hidden, Settings never is.
    expect(pagesOf(listbox)).toEqual([
      "Desktop pet", "Usage", "Reset Radar", "IP check", "Service status",
      "Limits", "Sessions", "Leaderboard",
      "Settings", "Account page", "Achievements",
    ]);
  });

  it("offers the Windows tray and desktop widget page", async () => {
    const user = userEvent.setup();
    native.windows = true;
    mount();

    const listbox = await openPalette(user);

    expect(pagesOf(listbox)).toContain("System tray & widgets");
    expect(pagesOf(listbox)).toContain("Desktop pet");
  });
});
