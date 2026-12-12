import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSidebarNavPrefs } from "./use-sidebar-nav-prefs.js";

const STORAGE_KEY = "tt.sidebarNav.v1";
const EVENT = "tt:sidebar-nav-changed";

const page = (id) => ({ id, to: `/${id}`, label: id.toUpperCase(), icon: null });
const DEFAULTS = [
  { id: "general", label: "General", items: ["usage", "sessions", "skills"].map(page) },
  { id: "tools", label: "Tools", items: ["widgets", "pet"].map(page) },
];
// A choice as plain ids, to compare against.
const shape = (prefs) => prefs.groups.map((group) => [group.id, [...group.items]]);
const DEFAULT_SHAPE = [["general", ["usage", "sessions", "skills"]], ["tools", ["widgets", "pet"]]];
const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY));

function mount() {
  return renderHook(() => useSidebarNavPrefs(DEFAULTS));
}

// Another window changed the choice: storage differs, and this window hears of it.
function storageChanged(value) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue: JSON.stringify(value) }));
  });
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(cleanup);

describe("useSidebarNavPrefs", () => {
  it("starts from the default arrangement and stores nothing until a choice is made", () => {
    const { result } = mount();

    expect(shape(result.current.prefs)).toEqual(DEFAULT_SHAPE);
    expect(result.current.prefs.hidden).toEqual([]);
    expect(result.current.modified).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("reads the choice that was stored, the next time it is asked for", () => {
    const { result } = mount();
    act(() => {
      result.current.dropItem("usage", "pet");
      result.current.setHidden("skills", true);
    });
    const chosen = JSON.parse(JSON.stringify(result.current.prefs));
    cleanup();

    const again = mount();

    expect(shape(again.result.current.prefs)).toEqual(shape(chosen));
    expect(again.result.current.prefs.hidden).toEqual(["skills"]);
    expect(again.result.current.modified).toBe(true);
    expect(stored()).toEqual({ groups: chosen.groups, hidden: ["skills"] });
  });

  it("lays what was stored over the pages this build has, and keeps that in storage", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      groups: [{ id: "tools", items: ["pet", "usage"] }, { id: "gone", items: ["sessions"] }, { id: "general", items: [] }],
      hidden: ["settings", "retired", "skills"],
    }));

    const { result } = mount();

    // Sessions was in the group that is gone, and is back in its own; Widgets
    // was never placed and follows the page it follows by default.
    expect(shape(result.current.prefs)).toEqual([
      ["tools", ["pet", "usage", "widgets"]],
      ["general", ["sessions", "skills"]],
    ]);
    expect(result.current.prefs.hidden).toEqual(["skills"]);
    expect(stored()).toEqual({ groups: result.current.prefs.groups, hidden: ["skills"] });
  });

  it("moves a page, across groups too, and tells the rest of the window", () => {
    const listener = vi.fn();
    window.addEventListener(EVENT, listener);
    const { result } = mount();

    act(() => {
      // Dropped on Widgets, coming from above: under it.
      result.current.dropItem("skills", "widgets");
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", ["usage", "sessions"]],
      ["tools", ["widgets", "skills", "pet"]],
    ]);
    expect(stored()).toEqual({ groups: result.current.prefs.groups, hidden: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(result.current.modified).toBe(true);

    // One step down: Skills changes places with Pet.
    act(() => {
      result.current.shiftItem("skills", 1);
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", ["usage", "sessions"]],
      ["tools", ["widgets", "pet", "skills"]],
    ]);
    expect(listener).toHaveBeenCalledTimes(2);

    // Dropped on the space of a group: the page goes to the end of it.
    act(() => {
      result.current.dropItem("usage", "group-space:tools");
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", ["sessions"]],
      ["tools", ["widgets", "pet", "skills", "usage"]],
    ]);
    expect(listener).toHaveBeenCalledTimes(3);

    // Dropped on the heading of a group: the page goes to the top of it.
    act(() => {
      result.current.dropItem("sessions", "group-head:tools");
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", []],
      ["tools", ["sessions", "widgets", "pet", "skills", "usage"]],
    ]);
    expect(stored()).toEqual({ groups: result.current.prefs.groups, hidden: [] });
    window.removeEventListener(EVENT, listener);
  });

  it("changes nothing, and tells nobody, when asked for what is already so", () => {
    const listener = vi.fn();
    window.addEventListener(EVENT, listener);
    const { result } = mount();

    act(() => {
      result.current.dropItem("usage", "usage");
      result.current.dropItem("usage", "group-head:general");
      result.current.dropItem("retired", "pet");
      result.current.setHidden("settings", true);
      result.current.shiftItem("usage", -1);
      result.current.reset();
    });

    expect(shape(result.current.prefs)).toEqual(DEFAULT_SHAPE);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    expect(result.current.modified).toBe(false);
    window.removeEventListener(EVENT, listener);
  });

  it("brings back the default arrangement", () => {
    const { result } = mount();
    act(() => {
      result.current.dropItem("usage", "pet");
      result.current.setHidden("skills", true);
    });

    act(() => {
      result.current.reset();
    });

    expect(shape(result.current.prefs)).toEqual(DEFAULT_SHAPE);
    expect(result.current.prefs.hidden).toEqual([]);
    expect(result.current.modified).toBe(false);
    expect(stored()).toEqual({
      groups: DEFAULT_SHAPE.map(([id, items]) => ({ id, items })),
      hidden: [],
    });
  });

  it("shows a page that was hidden, and hides it again", () => {
    const { result } = mount();

    act(() => {
      result.current.setHidden("skills", true);
    });
    expect(result.current.prefs.hidden).toEqual(["skills"]);
    expect(stored().hidden).toEqual(["skills"]);

    act(() => {
      result.current.setHidden("skills", false);
    });
    expect(result.current.prefs.hidden).toEqual([]);
    expect(stored().hidden).toEqual([]);
    expect(result.current.modified).toBe(false);
  });

  it("follows a change made elsewhere in the same window", () => {
    const { result } = mount();
    const other = mount();

    act(() => {
      other.result.current.dropItem("usage", "pet");
    });

    expect(shape(result.current.prefs)).toEqual(shape(other.result.current.prefs));
  });

  it("follows a change made in another window", () => {
    const { result } = mount();

    storageChanged({
      groups: [{ id: "tools", items: ["pet"] }, { id: "general", items: ["usage"] }],
      hidden: ["skills", "widgets"],
    });

    expect(shape(result.current.prefs)).toEqual([
      ["tools", ["pet", "widgets"]],
      ["general", ["usage", "sessions", "skills"]],
    ]);
    expect(result.current.prefs.hidden).toEqual(["skills", "widgets"]);
  });
});

// The pages that stand in the account's menu in the community edition's layout
// are not in the list the arrows move along.
describe("useSidebarNavPrefs with pages that stand elsewhere", () => {
  const defaults = [...DEFAULTS, { id: "account", label: "Account", items: ["account", "settings"].map(page) }];
  const omit = new Set(["account", "settings"]);

  it("has the arrows step over them: the last page of the list has nothing below it", () => {
    const { result } = renderHook(() => useSidebarNavPrefs(defaults, { omit }));

    act(() => {
      result.current.shiftItem("pet", 1);
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", ["usage", "sessions", "skills"]],
      ["tools", ["widgets", "pet"]],
      ["account", ["account", "settings"]],
    ]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("moves the others as it always does, past them", () => {
    const { result } = renderHook(() => useSidebarNavPrefs(defaults, { omit }));

    act(() => {
      result.current.shiftItem("widgets", -1);
    });

    expect(shape(result.current.prefs)).toEqual([
      ["general", ["usage", "sessions", "widgets"]],
      ["tools", ["skills", "pet"]],
      ["account", ["account", "settings"]],
    ]);
  });
});
