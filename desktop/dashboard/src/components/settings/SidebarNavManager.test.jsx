import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarNavManager } from "./SidebarNavManager.jsx";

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
  "nav.pet": "Desktop pet",
  "tools.nav.reset_radar": "Reset Radar",
  "nav.skills": "Skills",
  "nav.ip_check": "IP check",
  "nav.service_status": "Service status",
  "nav.settings": "Settings",
  "nav.account": "Account page",
};

// Linux has no desktop widget bridge.
const native = vi.hoisted(() => ({ windows: false, linux: false }));

vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : LABELS[key] || key),
}));

vi.mock("../../lib/native-bridge.js", () => ({
  isNativeApp: () => false,
  isNativeEmbed: () => false,
  isNativeWindowsApp: () => native.windows,
  isNativeLinuxApp: () => native.linux,
}));

vi.mock("../../hooks/useLocale.js", () => ({
  useLocale: () => ({ resolvedLocale: "en" }),
}));

// Which arrangement of the sidebar is in use decides whether the account's
// pages are in the list at all. These are about the list itself, so most run
// in the layout the original draws, where every page is in it.
const layout = vi.hoisted(() => ({ current: "official" }));

// The two community layouts put the account's pages in the account's menu.
vi.mock("../../hooks/use-sidebar-layout.js", () => ({
  COMMUNITY_LAYOUT: "community",
  COMMUNITY_V1_LAYOUT: "community-v1",
  isCommunityLayout: (value) => value === "community" || value === "community-v1",
  useSidebarLayout: () => [layout.current, vi.fn()],
}));

// The sidebar's own module carries the list of pages; its other parts are not rendered here.
vi.mock("../../contexts/UpdatesContext.jsx", () => ({
  useUpdates: () => ({ update: null, openUpdates: vi.fn() }),
}));
vi.mock("../../hooks/useTheme.js", () => ({
  useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: vi.fn() }),
}));
vi.mock("../../components/InsforgeUserHeaderControls.jsx", () => ({
  InsforgeUserHeaderControls: () => null,
}));
vi.mock("../dashboard/util/should-fetch-github-stars.js", () => ({
  shouldFetchGithubStars: () => false,
}));

const STORAGE_KEY = "tt.sidebarNav.v1";
const KEY = "settings.appearance.sidebar.";
const DEFAULT_ROWS = [
  "usage", "sessions", "limits", "leaderboard", "skills",
  "widgets", "pet", "reset-radar", "ip-check", "service-status",
  "account", "achievements", "settings",
];
// What the list has in the community edition's layout: the account's three pages stand in the account's menu there.
const LISTED_ROWS = DEFAULT_ROWS.slice(0, -3);

function mount() {
  return render(<SidebarNavManager />);
}
// Every page from top to bottom, headings notwithstanding.
const rows = (container) => [...container.querySelectorAll("[data-nav-page]")].map((row) => row.getAttribute("data-nav-page"));
const groupRows = (container, groupId) =>
  [...container.querySelector(`[data-nav-group="${groupId}"]`).querySelectorAll("[data-nav-page]")].map((row) => row.getAttribute("data-nav-page"));
const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY));
const storedRows = (value) => value.groups.flatMap((group) => group.items);

beforeEach(() => {
  window.localStorage.clear();
  native.windows = false;
  native.linux = false;
  layout.current = "official";
});

afterEach(cleanup);

describe("SidebarNavManager in the community edition's layout", () => {
  beforeEach(() => {
    layout.current = "community";
  });

  it("leaves the account's pages out, their heading with them, and says where they are", () => {
    const { container } = mount();

    expect(rows(container)).toEqual(LISTED_ROWS);
    expect(screen.queryByRole("group", { name: "Account" })).toBeNull();
    for (const page of ["Account page", "Achievements", "Settings"]) expect(screen.queryByText(page)).toBeNull();
    expect(screen.getByText(`${KEY}accountMenuHint`)).toBeInTheDocument();
    // Nothing was changed by drawing the list.
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  // The earlier community layout has the same account menu, so the same pages
  // are left out there.
  it("leaves them out in the earlier community layout as well", () => {
    layout.current = "community-v1";
    const { container } = mount();

    expect(rows(container)).toEqual(LISTED_ROWS);
    expect(screen.queryByRole("group", { name: "Account" })).toBeNull();
    expect(screen.getByText(`${KEY}accountMenuHint`)).toBeInTheDocument();
  });

  it("has the arrows step over them: the last page listed has nowhere to go down", () => {
    const { container } = mount();

    expect(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Service status"}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `${KEY}moveUp:{"item":"Usage"}` })).toBeDisabled();
    expect(rows(container)).toEqual(LISTED_ROWS);
  });

  it("moves a page across a heading as in the other layout, and the account's pages keep their place in what is stored", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    // Widgets is the first page of Tools; above it is Skills, the last of General.
    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}moveUp:{"item":"Widgets"}` }));
    });

    expect(groupRows(container, "general")).toEqual(["usage", "sessions", "limits", "leaderboard", "widgets"]);
    expect(groupRows(container, "tools")).toEqual(["skills", "pet", "reset-radar", "ip-check", "service-status"]);
    expect(storedRows(stored())).toEqual([
      "usage", "sessions", "limits", "leaderboard", "widgets",
      "skills", "pet", "reset-radar", "ip-check", "service-status",
      "account", "achievements", "settings",
    ]);
  });

  it("keeps an account's page out of the list wherever the stored choice files it, and the page filed with it stays", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      groups: [
        { id: "tools", items: ["pet", "usage", "settings"] },
        { id: "general", items: ["skills"] },
        { id: "account", items: ["achievements", "account"] },
      ],
    }));

    const { container } = mount();

    expect(groupRows(container, "tools")).toEqual(["pet", "usage", "widgets", "reset-radar", "ip-check", "service-status"]);
    expect(groupRows(container, "general")).toEqual(["skills", "sessions", "limits", "leaderboard"]);
    expect(screen.queryByRole("group", { name: "Account" })).toBeNull();
    // What is stored keeps the account's pages, where the choice has them, and the rest where they start.
    expect(storedRows(stored())).toEqual([
      "pet", "usage", "settings", "widgets", "reset-radar", "ip-check", "service-status",
      "skills", "sessions", "limits", "leaderboard",
      "achievements", "account",
    ]);
  });

  it("offers a group of the account's that some other page was filed in, as a group with that page in it", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      groups: [
        { id: "general", items: ["usage"] },
        { id: "tools", items: ["widgets"] },
        { id: "account", items: ["account", "achievements", "settings", "pet"] },
      ],
    }));

    const { container } = mount();

    expect(groupRows(container, "account")).toEqual(["pet"]);
    expect(within(screen.getByRole("group", { name: "Account" })).getByText("Desktop pet")).toBeInTheDocument();
  });
});

describe("SidebarNavManager", () => {
  it("lists every page under its heading, in the order they start in", () => {
    const { container } = mount();

    expect(rows(container)).toEqual(DEFAULT_ROWS);
    expect(within(screen.getByRole("group", { name: "General" })).getByText("Skills")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Tools" })).getByText("Widgets")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${KEY}reset` })).toBeDisabled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("returns an individual hidden item without resetting order or hidden items on other platforms", async () => {
    native.linux = true;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ hidden: ["widgets", "skills", "usage"] }));
    const { container } = mount();
    const user = userEvent.setup({ delay: null });
    const count = rows(container).length;
    const message = (visible) => KEY + "shown_count:" + JSON.stringify({ visible, total: count });
    expect(screen.getByText(message(count - 2))).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: KEY + 'moveDown:{"item":"Usage"}' }));
    const order = rows(container);
    await user.click(screen.getByRole("button", { name: KEY + 'showItem:{"item":"Skills"}' }));
    expect(rows(container)).toEqual(order);
    expect(stored().hidden.sort()).toEqual(["usage", "widgets"]);
    expect(screen.getByText(message(count - 1))).toHaveFocus();
    expect(screen.getByRole("switch", { name: KEY + 'showItem:{"item":"Skills"}' })).toHaveAttribute("aria-checked", "true");
  });

  it("moves a page down and up again with the arrows, keeping the choice", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Usage"}` }));
    });

    expect(rows(container).slice(0, 3)).toEqual(["sessions", "usage", "limits"]);
    expect(storedRows(stored()).slice(0, 3)).toEqual(["sessions", "usage", "limits"]);

    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}moveUp:{"item":"Usage"}` }));
    });

    expect(rows(container)).toEqual(DEFAULT_ROWS);
  });

  it("moves a page across a heading with the arrows, one row at a time", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    // Widgets is the first page of Tools; above it is Skills, the last of General.
    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}moveUp:{"item":"Widgets"}` }));
    });

    expect(groupRows(container, "general")).toEqual(["usage", "sessions", "limits", "leaderboard", "widgets"]);
    expect(groupRows(container, "tools")).toEqual(["skills", "pet", "reset-radar", "ip-check", "service-status"]);
    expect(storedRows(stored())).toEqual([
      "usage", "sessions", "limits", "leaderboard", "widgets",
      "skills", "pet", "reset-radar", "ip-check", "service-status",
      "account", "achievements", "settings",
    ]);
  });

  it("stops at the ends: nothing moves above the first page or below the last", () => {
    const { container } = mount();

    expect(screen.getByRole("button", { name: `${KEY}moveUp:{"item":"Usage"}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Settings"}` })).toBeDisabled();
    expect(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Usage"}` })).toBeEnabled();
    expect(rows(container)).toEqual(DEFAULT_ROWS);
  });

  it("hides a page and shows it again, leaving it where it is in the list", async () => {
    const user = userEvent.setup();
    const { container } = mount();

    const showSkills = () => screen.getByRole("switch", { name: `${KEY}showItem:{"item":"Skills"}` });
    await act(async () => {
      await user.click(showSkills());
    });

    expect(showSkills()).toHaveAttribute("aria-checked", "false");
    expect(stored().hidden).toEqual(["skills"]);
    expect(rows(container)).toEqual(DEFAULT_ROWS);

    await act(async () => {
      await user.click(showSkills());
    });

    expect(showSkills()).toHaveAttribute("aria-checked", "true");
    expect(stored().hidden).toEqual([]);
  });

  it("follows the choice that was stored, hidden pages included", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      groups: [
        { id: "account", items: ["settings", "account"] },
        { id: "general", items: ["skills", "usage"] },
        { id: "tools", items: [] },
      ],
      hidden: ["skills", "achievements"],
    }));

    const { container } = mount();

    expect([...container.querySelectorAll("[data-nav-group]")].map((group) => group.getAttribute("data-nav-group")))
      .toEqual(["account", "general", "tools"]);
    expect(groupRows(container, "account")).toEqual(["settings", "account", "achievements"]);
    expect(groupRows(container, "general")).toEqual(["skills", "usage", "sessions", "limits", "leaderboard"]);
    expect(groupRows(container, "tools")).toEqual(["widgets", "pet", "reset-radar", "ip-check", "service-status"]);
    expect(screen.getByRole("switch", { name: `${KEY}showItem:{"item":"Achievements"}` })).toHaveAttribute("aria-checked", "false");
  });

  it("keeps the settings page shown, however the stored choice reads", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ hidden: ["settings", "skills"] }));

    const { container } = mount();

    expect(screen.queryByRole("switch", { name: `${KEY}showItem:{"item":"Settings"}` })).toBeNull();
    const settingsRow = container.querySelector('[data-nav-page="settings"]');
    expect(within(settingsRow).getByText(`${KEY}alwaysShown`)).toBeInTheDocument();
    expect(rows(container)).toContain("settings");
    expect(stored().hidden).toEqual(["skills"]);
  });

  it("brings back the default arrangement once something was changed", async () => {
    const user = userEvent.setup();
    const { container } = mount();
    const reset = () => screen.getByRole("button", { name: `${KEY}reset` });

    await act(async () => {
      await user.click(screen.getByRole("switch", { name: `${KEY}showItem:{"item":"Skills"}` }));
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Usage"}` }));
    });
    expect(reset()).toBeEnabled();

    await act(async () => {
      await user.click(reset());
    });

    expect(rows(container)).toEqual(DEFAULT_ROWS);
    expect(screen.getByRole("switch", { name: `${KEY}showItem:{"item":"Skills"}` })).toHaveAttribute("aria-checked", "true");
    expect(reset()).toBeDisabled();
    expect(stored()).toEqual({
      groups: [
        { id: "general", items: DEFAULT_ROWS.slice(0, 5) },
        { id: "tools", items: DEFAULT_ROWS.slice(5, -3) },
        { id: "account", items: DEFAULT_ROWS.slice(-3) },
      ],
      hidden: [],
    });
  });

  it("includes the desktop widget in the Windows item editor", () => {
    native.windows = true;
    expect(rows(mount().container)).toContain("widgets");
  });

  it("leaves out a page this build cannot open", () => {
    native.linux = true;

    const { container } = mount();

    expect(rows(container)).toEqual(DEFAULT_ROWS.filter((id) => id !== "widgets"));
    expect(screen.queryByText("Widgets")).toBeNull();
    // The pages that remain keep their arrows along the shorter list.
    expect(screen.getByRole("button", { name: `${KEY}moveDown:{"item":"Skills"}` })).toBeEnabled();
  });
});

// The test DOM has neither pointer events nor a layout; these stand in for
// them, so that a drag runs through the same code as on a page.
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends window.MouseEvent {
    constructor(type, init) {
      super(type, init);
      this.pointerId = init?.pointerId ?? 0;
      this.pointerType = init?.pointerType ?? "";
      this.isPrimary = init?.isPrimary ?? false;
    }
  };
}

// The list as a page lays it out: in each group a heading of 20 px with 8 px
// below it, then pages of 52 px, then 8 px; a group's empty space is 56 px.
function measureListElement(element) {
  let top = 100;
  let box = null;
  for (const group of document.querySelectorAll("[data-nav-group]")) {
    const members = [[group.querySelector("[data-nav-group-head]"), 28]];
    for (const row of group.querySelectorAll("[data-nav-page]")) members.push([row, 52]);
    const space = group.querySelector("[data-nav-group-space]");
    if (space) members.push([space, 56]);
    for (const [node, height] of members) {
      if (node === element) box = { top, height };
      top += height;
    }
    top += 8;
  }
  const { top: y, height } = box || { top: 0, height: 0 };
  return { x: 0, y, top: y, left: 0, right: 400, bottom: y + height, width: 400, height };
}

const POINTER = { pointerId: 1, pointerType: "mouse", isPrimary: true };
const rowElement = (container, id) => container.querySelector(`[data-nav-page="${id}"]`);
const middle = (element) => {
  const { top, height } = element.getBoundingClientRect();
  return top + height / 2;
};
let pointerY = 0;
// Takes a page by its handle, and moves eight pixels: past the distance at which a drag begins.
function grab(container, id) {
  const grip = rowElement(container, id).querySelector("button");
  // At the height of the grip, which is the middle of its row.
  pointerY = middle(rowElement(container, id));
  fireEvent.pointerDown(grip, { ...POINTER, button: 0, buttons: 1, clientX: 20, clientY: pointerY });
  carryTo(pointerY + 8);
  // The move that starts the drag carries no distance of its own; one more does.
  carryTo(pointerY + 1);
}
function carryTo(y) {
  pointerY = y;
  fireEvent.pointerMove(document, { ...POINTER, buttons: 1, clientX: 20, clientY: y });
}
function release() {
  fireEvent.pointerUp(document, { ...POINTER, button: 0, clientX: 20, clientY: pointerY });
}

describe("SidebarNavManager drags", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function measured() {
      return measureListElement(this);
    });
  });

  it("follows the pointer into another group, and lands under the page it is dropped on", () => {
    const { container } = mount();
    const start = middle(rowElement(container, "skills"));
    const target = middle(rowElement(container, "pet"));

    act(() => {
      grab(container, "skills");
    });
    expect(rowElement(container, "skills").style.transform).toBe("translate3d(0, 9px, 0)");
    // Nothing is stored before the page is dropped.
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    act(() => {
      carryTo(target);
    });
    expect(rowElement(container, "skills").style.transform).toBe(`translate3d(0, ${target - start}px, 0)`);
    // Tools is where it would land, under Pet: the line says so there.
    expect(rowElement(container, "pet").querySelector("[data-nav-drop-line]")).toHaveAttribute("data-nav-drop-line", "bottom");
    expect(screen.getByText(`${KEY}srOver:{"item":"Skills","target":"Desktop pet"}`)).toBeInTheDocument();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    act(() => {
      release();
    });
    expect(groupRows(container, "general")).toEqual(["usage", "sessions", "limits", "leaderboard"]);
    expect(groupRows(container, "tools")).toEqual(["widgets", "pet", "skills", "reset-radar", "ip-check", "service-status"]);
    expect(rowElement(container, "skills").style.transform).toBe("");
    expect(storedRows(stored())).toEqual([
      "usage", "sessions", "limits", "leaderboard",
      "widgets", "pet", "skills", "reset-radar", "ip-check", "service-status",
      "account", "achievements", "settings",
    ]);
  });

  it("lands over a page it comes at from below", () => {
    const { container } = mount();
    const target = middle(rowElement(container, "sessions"));

    act(() => {
      grab(container, "pet");
      carryTo(target);
    });
    expect(rowElement(container, "sessions").querySelector("[data-nav-drop-line]")).toHaveAttribute("data-nav-drop-line", "top");

    act(() => {
      release();
    });
    expect(groupRows(container, "general")).toEqual(["usage", "pet", "sessions", "limits", "leaderboard", "skills"]);
    expect(groupRows(container, "tools")).toEqual(["widgets", "reset-radar", "ip-check", "service-status"]);
  });

  it("lands next to the page it is dropped on within a group, the same two ways", () => {
    const { container } = mount();

    // Up, onto Limits: over it. The page is let go of in its own step, as a
    // pointer is released after the list has had time to follow it.
    act(() => {
      grab(container, "skills");
      carryTo(middle(rowElement(container, "limits")));
    });
    act(() => {
      release();
    });
    expect(groupRows(container, "general")).toEqual(["usage", "sessions", "skills", "limits", "leaderboard"]);

    // Down, onto Leaderboard: under it.
    act(() => {
      grab(container, "usage");
      carryTo(middle(rowElement(container, "leaderboard")));
    });
    act(() => {
      release();
    });
    expect(groupRows(container, "general")).toEqual(["sessions", "skills", "limits", "leaderboard", "usage"]);
    expect(groupRows(container, "tools")).toEqual(DEFAULT_ROWS.slice(5, -3));
  });

  it("puts a page first in a group when it is dropped on the heading", () => {
    const { container } = mount();
    const account = container.querySelector('[data-nav-group="account"]');

    act(() => {
      grab(container, "skills");
      carryTo(middle(account.querySelector("[data-nav-group-head]")));
    });
    expect(account).toHaveClass("bg-oai-brand-50");
    expect(account.querySelector("[data-nav-group-head] [data-nav-drop-line]")).toHaveAttribute("data-nav-drop-line", "bottom");
    expect(screen.getByText(`${KEY}srOver:{"item":"Skills","target":"Account"}`)).toBeInTheDocument();

    act(() => {
      release();
    });
    expect(groupRows(container, "account")).toEqual(["skills", "account", "achievements", "settings"]);
    expect(groupRows(container, "general")).toEqual(["usage", "sessions", "limits", "leaderboard"]);
    expect(account).not.toHaveClass("bg-oai-brand-50");
  });

  it("drops a page into a group that was left empty", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      groups: [
        { id: "general", items: DEFAULT_ROWS.slice(0, 5).concat(DEFAULT_ROWS.slice(5, -3)) },
        { id: "account", items: DEFAULT_ROWS.slice(-3) },
        { id: "tools", items: [] },
      ],
    }));
    const { container } = mount();
    const space = container.querySelector('[data-nav-group="tools"] [data-nav-group-space]');

    act(() => {
      grab(container, "achievements");
      carryTo(middle(space));
    });
    expect(space).toHaveClass("border-oai-brand-500");

    act(() => {
      release();
    });
    expect(groupRows(container, "tools")).toEqual(["achievements"]);
    expect(groupRows(container, "account")).toEqual(["account", "settings"]);
  });

  it("puts the page back, where nothing is stored, when a drag is called off", () => {
    const { container } = mount();

    act(() => {
      grab(container, "skills");
      carryTo(middle(rowElement(container, "pet")));
    });
    act(() => {
      fireEvent.pointerCancel(document, { ...POINTER });
    });

    expect(rows(container)).toEqual(DEFAULT_ROWS);
    expect(rowElement(container, "skills").style.transform).toBe("");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.getByText(`${KEY}srCancelled:{"item":"Skills"}`)).toBeInTheDocument();
  });
});
