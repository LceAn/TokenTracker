import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Link, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "../../lib/copy";
import { SidebarAccountMenu } from "./SidebarAccountMenu.jsx";

const mocks = vi.hoisted(() => ({ auth: null, request: vi.fn(), login: vi.fn() }));
vi.mock("../../contexts/InsforgeAuthContext.jsx", () => ({ useInsforgeAuth: () => mocks.auth }));
vi.mock("../../contexts/LoginModalContext.jsx", () => ({ useLoginModal: () => ({ openLoginModal: mocks.login }) }));
vi.mock("../../hooks/useLocale.js", () => ({ useLocale: () => ({ resolvedLocale: "en" }) }));
vi.mock("../../lib/native-bridge.js", () => ({ isNativeApp: () => false, isNativeEmbed: () => false, isNativeWindowsApp: () => false, isNativeLinuxApp: () => false }));
vi.mock("../../lib/cloud-billing", () => ({ cloudBillingRequest: mocks.request }));
vi.mock("../../lib/insforge-config", () => ({
  getInsforgeInstanceFingerprint: () => "hosted-instance",
  getInsforgeConnectionHost: () => null,
  isOfficialInsforgeInstance: () => false,
  INSFORGE_INSTANCE_CHANGED_EVENT: "tt.insforgeInstanceChanged",
}));
// The sidebar's own module carries the list of pages; its other parts are not drawn here.
vi.mock("../../contexts/UpdatesContext.jsx", () => ({ useUpdates: () => ({ update: null, openUpdates: vi.fn() }) }));
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: vi.fn() }) }));
vi.mock("../dashboard/util/should-fetch-github-stars.js", () => ({ shouldFetchGithubStars: () => false }));

const signedIn = { enabled: true, loading: false, signedIn: true, user: { id: "reader" }, displayName: "Ada Lovelace", getAccessToken: vi.fn() };
const signedOut = { enabled: true, loading: false, signedIn: false, user: null, displayName: "" };
const noAccount = { enabled: false, loading: false, signedIn: false, user: null, displayName: "" };

const PROFILE = copy("nav.account_menu.profile");
const ACHIEVEMENTS = copy("nav.achievements");
const SETTINGS = copy("nav.settings");
const SIGN_IN = copy("header.auth.sign_in_aria");
const ACCOUNT = copy("nav.account");
const LIT = "bg-oai-gray-200/70";

// Says where the router is, so that the test sees which page a chosen entry opens.
function Where() {
  const { pathname, search } = useLocation();
  return <p>{`at ${pathname}${search}`}</p>;
}

// The menu with a page beside it, and one after it to go on to, so that the
// test sees where a chosen page opens and where the focus goes.
function mount({ route = "/limits", collapsed = false } = {}) {
  const onNavigate = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <SidebarAccountMenu collapsed={collapsed} onNavigate={onNavigate} />
      <button type="button">{"after the account"}</button>
      <Where />
      <Link to="/settings?section=account">{"somewhere else"}</Link>
    </MemoryRouter>,
  );
  const control = () => view.container.querySelector("button");
  // The account as a whole: the control, and the page it has open lights it.
  const account = () => view.container.querySelector(".tt-sidebar-account");
  const open = async (user) => {
    await act(async () => { await user.click(control()); });
    return screen.getByRole("menu", { name: ACCOUNT });
  };
  return { ...view, onNavigate, control, account, open };
}

const at = (page) => screen.getByText(`at ${page}`);

beforeEach(() => {
  mocks.auth = { ...signedIn };
  mocks.request.mockReset().mockResolvedValue({ environment: "live", membership: { status: "free" } });
  mocks.login.mockReset();
});

afterEach(cleanup);

describe("SidebarAccountMenu, signed in", () => {
  it("opens from the account, which is called the account's and says it has a menu", async () => {
    const user = userEvent.setup();
    const { control, open } = mount();

    expect(control()).toHaveAccessibleName(ACCOUNT);
    expect(control()).toHaveAttribute("aria-haspopup", "menu");
    expect(control()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).toBeNull();

    const menu = await open(user);

    expect(control()).toHaveAttribute("aria-expanded", "true");
    expect(menu).toHaveTextContent("Ada Lovelace");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual([PROFILE, ACHIEVEMENTS, SETTINGS]);
  });

  it("goes to the page chosen — the profile being the account's page of the settings — and closes, back on the account", async () => {
    const user = userEvent.setup();
    const { control, open } = mount();

    await user.click(within(await open(user)).getByRole("menuitem", { name: PROFILE }));

    expect(at("/settings?section=account")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(control()).toHaveAttribute("aria-expanded", "false");
    expect(control()).toHaveFocus();
  });

  it("opens the achievements page from its entry, and tells whoever gave the menu that a page was gone to", async () => {
    const user = userEvent.setup();
    const { onNavigate, open } = mount({ route: "/settings?section=account" });

    await user.click(within(await open(user)).getByRole("menuitem", { name: ACHIEVEMENTS }));

    expect(at("/achievements")).toBeInTheDocument();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("marks the page that is open, in the menu and on the account", async () => {
    const user = userEvent.setup();
    const onAchievements = mount({ route: "/achievements" });
    const menu = await onAchievements.open(user);

    expect(within(menu).getByRole("menuitem", { name: ACHIEVEMENTS })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByRole("menuitem", { name: SETTINGS })).not.toHaveAttribute("aria-current");
    expect(onAchievements.account()).toHaveClass(LIT);
    act(() => onAchievements.unmount());

    const onAccount = mount({ route: "/settings?section=account" });
    expect(within(await onAccount.open(user)).getByRole("menuitem", { name: PROFILE })).toHaveAttribute("aria-current", "page");
    act(() => onAccount.unmount());

    const elsewhere = mount({ route: "/limits" });
    const none = await elsewhere.open(user);
    for (const item of within(none).getAllByRole("menuitem")) expect(item).not.toHaveAttribute("aria-current");
    expect(elsewhere.account()).not.toHaveClass(LIT);
  });

  it("closes when the page changes by something else than the menu", async () => {
    const user = userEvent.setup();
    const { open } = mount();

    await open(user);
    await user.click(screen.getByRole("link", { name: "somewhere else" }));

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes on a press outside, and leaves the focus where that press went", async () => {
    const user = userEvent.setup();
    const { open } = mount();

    await open(user);
    const outside = screen.getByRole("button", { name: "after the account" });
    await user.click(outside);

    expect(screen.queryByRole("menu")).toBeNull();
    expect(outside).toHaveFocus();
  });

  it("is the same from the collapsed sidebar", async () => {
    const user = userEvent.setup();
    const { control, open } = mount({ collapsed: true });

    expect(control()).toHaveClass("w-9");
    const menu = await open(user);
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual([PROFILE, ACHIEVEMENTS, SETTINGS]);
  });
});

describe("SidebarAccountMenu by keyboard", () => {
  it("lands on the first entry when opened from the keys, and the arrows and the home and end keys walk the entries", async () => {
    const user = userEvent.setup();
    const { control, open } = mount();

    await user.tab();
    expect(control()).toHaveFocus();
    await user.keyboard("{Enter}");

    const menu = screen.getByRole("menu", { name: ACCOUNT });
    const entry = (name) => within(menu).getByRole("menuitem", { name });
    expect(entry(PROFILE)).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(entry(ACHIEVEMENTS)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(entry(SETTINGS)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(entry(PROFILE)).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(entry(SETTINGS)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(entry(PROFILE)).toHaveFocus();
    await user.keyboard("{End}");
    expect(entry(SETTINGS)).toHaveFocus();
  });

  it("closes on Escape, which goes no further than the menu, and comes back to the account", async () => {
    const user = userEvent.setup();
    const { control, open } = mount();

    await open(user);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: PROFILE })).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(control()).toHaveAttribute("aria-expanded", "false");
    expect(control()).toHaveFocus();
  });

  it("closes on Tab, with the focus back on the account: the tab goes on from there, not from an entry that is gone", async () => {
    const user = userEvent.setup();
    const { control, open } = mount();

    await open(user);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: PROFILE })).toHaveFocus();

    // The key by itself: what the tab then does with the focus is the browser's, from the element left focused.
    fireEvent.keyDown(document.activeElement, { key: "Tab" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(control()).toHaveAttribute("aria-expanded", "false");
    expect(control()).toHaveFocus();
  });

  it("goes to the page of the entry that has the focus when it is chosen with the keys", async () => {
    const user = userEvent.setup();
    const { open } = mount();

    await open(user);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    // From the account, two steps down is the achievements.
    expect(at("/achievements")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

// Where the menu opens depends on the room around the account, not on a fixed
// side: the account stands at the top in Community V1 and at the bottom in
// the other layouts. These below the existing keyboard tests are about the
// direction the menu is given.
describe("SidebarAccountMenu placement", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Give the account control a position in a window this tall, and the menu a height.
  function layOutAccount({ top, bottom, height = 900, menuHeight = 120 }) {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(height);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function measured() {
      if (this.classList && this.classList.contains("tt-sidebar-account")) {
        return { top, bottom, left: 0, right: 180, width: 180, height: bottom - top, x: 0, y: top };
      }
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function measured() {
      return this.getAttribute("role") === "menu" ? menuHeight : 0;
    });
  }

  it("opens downward when the account is at the top and there is room below it, as in Community V1", async () => {
    const user = userEvent.setup();
    layOutAccount({ top: 12, bottom: 44 });
    const { open } = mount();

    const menu = await open(user);

    expect(menu).toHaveClass("top-full");
    expect(menu).not.toHaveClass("bottom-full");
  });

  it("opens upward when the account is at the bottom and there is room above it, as in Community V2", async () => {
    const user = userEvent.setup();
    layOutAccount({ top: 840, bottom: 872 });
    const { open } = mount();

    const menu = await open(user);

    expect(menu).toHaveClass("bottom-full");
    expect(menu).not.toHaveClass("top-full");
  });

  it("opens upward when only the space above the account can hold the menu, wherever the account stands", async () => {
    const user = userEvent.setup();
    // The account is near the top, but the window is short: below it is 60px, above it 120px.
    layOutAccount({ top: 120, bottom: 152, height: 220, menuHeight: 120 });
    const { open } = mount();

    const menu = await open(user);

    expect(menu).toHaveClass("bottom-full");
    expect(menu).not.toHaveClass("top-full");
  });
});

describe("SidebarAccountMenu without an account", () => {
  it("signed out: the way in is the first entry, and the profile is not there before it", async () => {
    const user = userEvent.setup();
    mocks.auth = { ...signedOut };
    const { control, onNavigate, open } = mount();

    expect(control()).toHaveAccessibleName(SIGN_IN);
    expect(control()).toHaveAttribute("aria-haspopup", "menu");
    const menu = await open(user);
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual([SIGN_IN, ACHIEVEMENTS, SETTINGS]);

    await user.click(within(menu).getByRole("menuitem", { name: SIGN_IN }));

    expect(mocks.login).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("where nobody can sign in: no way in, and the achievements and the settings still", async () => {
    const user = userEvent.setup();
    mocks.auth = { ...noAccount };
    const { control, open } = mount();

    expect(control()).toHaveAccessibleName(ACCOUNT);
    const menu = await open(user);
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent.trim())).toEqual([ACHIEVEMENTS, SETTINGS]);

    await user.click(within(menu).getByRole("menuitem", { name: ACHIEVEMENTS }));
    expect(at("/achievements")).toBeInTheDocument();
  });
});
