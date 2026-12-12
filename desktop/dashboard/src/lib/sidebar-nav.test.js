import { describe, expect, it } from "vitest";
import {
  ALWAYS_SHOWN,
  GROUP_HEAD,
  GROUP_SPACE,
  dropSidebarNavItem,
  groupHeadTarget,
  groupSpaceTarget,
  insertSidebarNavItem,
  isGroupTarget,
  listSidebarNavGroups,
  mergeSidebarNavPrefs,
  moveSidebarNavItem,
  sameSidebarNavPrefs,
  setSidebarNavItemHidden,
  shiftSidebarNavItem,
} from "./sidebar-nav.js";

const page = (id) => ({ id, to: `/${id}`, label: id.toUpperCase(), icon: null });
// Two pages that will be moved around, in three groups.
const DEFAULTS = [
  { id: "general", label: "General", items: ["usage", "sessions", "skills"].map(page) },
  { id: "tools", label: "Tools", items: ["widgets", "pet"].map(page) },
  { id: "account", label: "Account", items: ["account", "settings"].map(page) },
];
// A group list as plain ids, to compare against.
const shape = (groups) => groups.map((group) => [group.id, [...group.items]]);
const DEFAULT_SHAPE = [["general", ["usage", "sessions", "skills"]], ["tools", ["widgets", "pet"]], ["account", ["account", "settings"]]];

const withPrefs = (prefs) => mergeSidebarNavPrefs(prefs, DEFAULTS);

describe("mergeSidebarNavPrefs", () => {
  it("is the default arrangement when nothing is stored or what is cannot be read", () => {
    expect(shape(withPrefs(null).groups)).toEqual(DEFAULT_SHAPE);
    for (const unreadable of ["", 42, [], "nonsense"]) {
      expect(shape(withPrefs(unreadable).groups)).toEqual(DEFAULT_SHAPE);
    }
    expect(withPrefs(null).hidden).toEqual([]);
    expect(withPrefs({ hidden: "skills" }).hidden).toEqual([]);
  });

  it("keeps the stored order of groups and pages, wherever a page was put", () => {
    const stored = {
      groups: [
        { id: "tools", items: ["pet", "usage"] },
        { id: "general", items: ["skills"] },
        { id: "account", items: ["settings", "sessions", "account", "widgets"] },
      ],
      hidden: ["skills"],
    };

    const prefs = withPrefs(stored);

    expect(shape(prefs.groups)).toEqual(stored.groups.map((group) => [group.id, group.items]));
    expect(prefs.hidden).toEqual(["skills"]);
  });

  it("puts a page that is new after the ones that were stored, in its own group", () => {
    const defaults = DEFAULTS.map((group) => ({
      ...group,
      items: [...group.items, ...(group.id === "general" ? [page("insights")] : [])],
    }));

    const prefs = mergeSidebarNavPrefs({ groups: [{ id: "general", items: ["skills", "usage"] }] }, defaults);

    expect(shape(prefs.groups)).toEqual([
      ["general", ["skills", "usage", "sessions", "insights"]],
      ["tools", ["widgets", "pet"]],
      ["account", ["account", "settings"]],
    ]);
  });

  it("adds a group that is new at the end, and drops one that no longer exists", () => {
    const prefs = mergeSidebarNavPrefs(
      {
        groups: [
          { id: "gone", items: ["usage"] },
          { id: "tools", items: [] },
          { id: "account", items: ["settings"] },
        ],
      },
      [...DEFAULTS, { id: "labs", label: "Labs", items: [page("playground")] }],
    );

    expect(shape(prefs.groups)).toEqual([
      ["tools", ["widgets", "pet"]],
      // The page that was in the group that is gone is back where it is by default.
      ["account", ["settings", "account"]],
      ["general", ["usage", "sessions", "skills"]],
      ["labs", ["playground"]],
    ]);
  });

  it("drops pages that no longer exist, and a page listed twice", () => {
    const prefs = withPrefs({ groups: [{ id: "general", items: ["skills", "skills", "retired", "usage"] }] });

    expect(shape(prefs.groups)).toEqual([
      ["general", ["skills", "usage", "sessions"]],
      ["tools", ["widgets", "pet"]],
      ["account", ["account", "settings"]],
    ]);
  });

  it("never hides the settings page, and keeps only pages that exist among the hidden", () => {
    const prefs = withPrefs({ groups: [], hidden: ["settings", "retired", "skills", "skills"] });

    expect(prefs.hidden).toEqual(["skills"]);
  });
});

describe("listSidebarNavGroups", () => {
  // A complete choice: every page has its place, so nothing is added to it.
  const prefs = withPrefs({
    groups: [
      { id: "tools", items: ["pet", "usage"] },
      { id: "general", items: ["skills"] },
      { id: "account", items: ["settings", "widgets", "account", "sessions"] },
    ],
    hidden: ["skills", "widgets"],
  });

  it("gives the groups in the chosen order with their pages, leaving out the hidden ones and a group left empty", () => {
    const groups = listSidebarNavGroups(DEFAULTS, prefs);

    expect(groups.map((group) => [group.id, group.label, group.items.map((item) => item.id)])).toEqual([
      ["tools", "Tools", ["pet", "usage"]],
      ["account", "Account", ["settings", "account", "sessions"]],
    ]);
  });

  it("keeps the hidden pages in place for the list that edits them", () => {
    const groups = listSidebarNavGroups(DEFAULTS, prefs, { includeHidden: true });

    expect(groups.map((group) => [group.id, group.items.map((item) => item.id)])).toEqual([
      ["tools", ["pet", "usage"]],
      ["general", ["skills"]],
      ["account", ["settings", "widgets", "account", "sessions"]],
    ]);
  });

  it("leaves out the pages said to stand elsewhere, wherever the choice files them, and a heading left over none", () => {
    const omit = new Set(["account", "settings", "sessions"]);
    const ids = (groups) => groups.map((group) => [group.id, group.items.map((item) => item.id)]);

    expect(ids(listSidebarNavGroups(DEFAULTS, prefs, { omit }))).toEqual([["tools", ["pet", "usage"]]]);
    // They are out of the list that edits the choice too, the hidden ones among the rest.
    expect(ids(listSidebarNavGroups(DEFAULTS, prefs, { includeHidden: true, omit }))).toEqual([
      ["tools", ["pet", "usage"]],
      ["general", ["skills"]],
      ["account", ["widgets"]],
    ]);
  });
});

// The groups that are left as they are in the tests below.
const TOOLS = ["tools", ["widgets", "pet"]];
const ACCOUNT = ["account", ["account", "settings"]];

describe("moveSidebarNavItem", () => {
  it("lands next to the page it is dropped on, within its group, and closes the gap it leaves", () => {
    const prefs = withPrefs({ groups: [{ id: "general", items: ["usage", "sessions", "skills"] }] });

    // Down, onto the next page and onto the last one: under the page it is dropped on.
    expect(shape(moveSidebarNavItem(prefs, "usage", "skills").groups)).toEqual([
      ["general", ["sessions", "skills", "usage"]], ["tools", ["widgets", "pet"]], ["account", ["account", "settings"]],
    ]);
    expect(shape(moveSidebarNavItem(prefs, "usage", "sessions").groups)).toEqual([
      ["general", ["sessions", "usage", "skills"]], ["tools", ["widgets", "pet"]], ["account", ["account", "settings"]],
    ]);
    // Up, onto the next page and onto the first one: over it.
    expect(shape(moveSidebarNavItem(prefs, "skills", "usage").groups)).toEqual([
      ["general", ["skills", "usage", "sessions"]], ["tools", ["widgets", "pet"]], ["account", ["account", "settings"]],
    ]);
    expect(shape(moveSidebarNavItem(prefs, "skills", "sessions").groups)).toEqual([
      ["general", ["usage", "skills", "sessions"]], ["tools", ["widgets", "pet"]], ["account", ["account", "settings"]],
    ]);
  });

  it("lands next to the page it is dropped on in another group, coming from above", () => {
    const prefs = withPrefs(null);

    expect(shape(moveSidebarNavItem(prefs, "skills", "widgets").groups)).toEqual([
      ["general", ["usage", "sessions"]], ["tools", ["widgets", "skills", "pet"]], ACCOUNT,
    ]);
    expect(shape(moveSidebarNavItem(prefs, "skills", "pet").groups)).toEqual([
      ["general", ["usage", "sessions"]], ["tools", ["widgets", "pet", "skills"]], ACCOUNT,
    ]);
    expect(shape(moveSidebarNavItem(prefs, "usage", "settings").groups)).toEqual([
      ["general", ["sessions", "skills"]], TOOLS, ["account", ["account", "settings", "usage"]],
    ]);
  });

  it("lands next to the page it is dropped on in another group, coming from below", () => {
    const prefs = withPrefs(null);

    expect(shape(moveSidebarNavItem(prefs, "settings", "skills").groups)).toEqual([
      ["general", ["usage", "sessions", "settings", "skills"]], TOOLS, ["account", ["account"]],
    ]);
    expect(shape(moveSidebarNavItem(prefs, "pet", "usage").groups)).toEqual([
      ["general", ["pet", "usage", "sessions", "skills"]], ["tools", ["widgets"]], ACCOUNT,
    ]);
  });

  it("goes by the order of the whole list, whichever group comes first", () => {
    // Tools is listed above General here, so Skills is below Widgets: dropped on
    // Widgets, it goes over it, and Widgets dropped on Skills goes under it.
    const prefs = withPrefs({ groups: [{ id: "tools", items: ["widgets", "pet"] }, { id: "general", items: ["usage", "sessions", "skills"] }] });

    expect(shape(moveSidebarNavItem(prefs, "skills", "widgets").groups)).toEqual([
      ["tools", ["skills", "widgets", "pet"]], ["general", ["usage", "sessions"]], ACCOUNT,
    ]);
    expect(shape(moveSidebarNavItem(prefs, "widgets", "skills").groups)).toEqual([
      ["tools", ["pet"]], ["general", ["usage", "sessions", "skills", "widgets"]], ACCOUNT,
    ]);
  });

  it("changes nothing when asked for the same page, an unknown one, or nothing", () => {
    const prefs = withPrefs(null);

    expect(moveSidebarNavItem(prefs, "usage", "usage")).toBe(prefs);
    expect(moveSidebarNavItem(prefs, "usage", "retired")).toBe(prefs);
    expect(moveSidebarNavItem(prefs, "retired", "usage")).toBe(prefs);
    expect(moveSidebarNavItem(prefs, null, "usage")).toBe(prefs);
  });

  it("leaves the choice it was given as it was", () => {
    const prefs = withPrefs(null);
    const before = JSON.stringify(prefs);

    moveSidebarNavItem(prefs, "usage", "pet");

    expect(JSON.stringify(prefs)).toBe(before);
  });
});

describe("insertSidebarNavItem", () => {
  it("puts a page first or last in a group, wherever the page was", () => {
    const prefs = withPrefs(null);

    expect(shape(insertSidebarNavItem(prefs, "usage", "tools", "end").groups)).toEqual([
      ["general", ["sessions", "skills"]], ["tools", ["widgets", "pet", "usage"]], ACCOUNT,
    ]);
    expect(shape(insertSidebarNavItem(prefs, "usage", "tools", "start").groups)).toEqual([
      ["general", ["sessions", "skills"]], ["tools", ["usage", "widgets", "pet"]], ACCOUNT,
    ]);
    // A page that is in the group already moves within it.
    expect(shape(insertSidebarNavItem(prefs, "pet", "tools", "start").groups)).toEqual([
      ["general", ["usage", "sessions", "skills"]], ["tools", ["pet", "widgets"]], ACCOUNT,
    ]);
  });

  it("changes nothing for a page or a group it does not have, and without a group", () => {
    const prefs = withPrefs(null);

    expect(insertSidebarNavItem(prefs, "usage", "gone", "end")).toBe(prefs);
    expect(insertSidebarNavItem(prefs, "retired", "tools", "end")).toBe(prefs);
    expect(insertSidebarNavItem(prefs, null, "tools", "end")).toBe(prefs);
    // Asked for an edge that is neither: the end of the group.
    expect(shape(insertSidebarNavItem(prefs, "usage", "tools", "sideways").groups)).toEqual([
      ["general", ["sessions", "skills"]], ["tools", ["widgets", "pet", "usage"]], ACCOUNT,
    ]);
  });
});

describe("drop targets", () => {
  it("are told from pages by their ids", () => {
    expect(groupHeadTarget("tools")).toBe("group-head:tools");
    expect(groupSpaceTarget("tools")).toBe("group-space:tools");
    expect(GROUP_HEAD + "tools").toBe(groupHeadTarget("tools"));
    expect(GROUP_SPACE + "tools").toBe(groupSpaceTarget("tools"));

    expect(isGroupTarget(groupHeadTarget("tools"))).toBe(true);
    expect(isGroupTarget(groupSpaceTarget("tools"))).toBe(true);
    for (const notATarget of ["usage", "group", "tools", "group-head", "", null, undefined, 3, {}]) {
      expect(isGroupTarget(notATarget)).toBe(false);
    }
  });

  it("drop a page on another page, at the top of a group, or at the end of one", () => {
    const prefs = withPrefs(null);

    expect(shape(dropSidebarNavItem(prefs, "skills", "widgets").groups)).toEqual([
      ["general", ["usage", "sessions"]], ["tools", ["widgets", "skills", "pet"]], ACCOUNT,
    ]);
    expect(shape(dropSidebarNavItem(prefs, "skills", groupHeadTarget("account")).groups)).toEqual([
      ["general", ["usage", "sessions"]], TOOLS, ["account", ["skills", "account", "settings"]],
    ]);
    expect(shape(dropSidebarNavItem(prefs, "skills", groupSpaceTarget("account")).groups)).toEqual([
      ["general", ["usage", "sessions"]], TOOLS, ["account", ["account", "settings", "skills"]],
    ]);
  });

  it("leave the choice as it is when nothing was dropped on, or a group that is gone", () => {
    const prefs = withPrefs(null);

    expect(dropSidebarNavItem(prefs, "skills", null)).toBe(prefs);
    expect(dropSidebarNavItem(prefs, "skills", "retired")).toBe(prefs);
    expect(dropSidebarNavItem(prefs, "skills", groupSpaceTarget("gone"))).toBe(prefs);
    expect(dropSidebarNavItem(prefs, null, "usage")).toBe(prefs);
  });
});

describe("shiftSidebarNavItem", () => {
  it("moves a page one step down or up within its group", () => {
    const prefs = withPrefs(null);

    expect(shape(shiftSidebarNavItem(prefs, "usage", 1).groups)[0]).toEqual(["general", ["sessions", "usage", "skills"]]);
    expect(shape(shiftSidebarNavItem(prefs, "sessions", -1).groups)[0]).toEqual(["general", ["sessions", "usage", "skills"]]);
  });

  it("swaps a page with its neighbour across a heading; each group keeps its size", () => {
    const prefs = withPrefs(null);

    // Skills is the last page of General; Widgets the first of Tools.
    expect(shape(shiftSidebarNavItem(prefs, "skills", 1).groups)).toEqual([
      ["general", ["usage", "sessions", "widgets"]],
      ["tools", ["skills", "pet"]],
      ["account", ["account", "settings"]],
    ]);
    expect(shape(shiftSidebarNavItem(prefs, "widgets", -1).groups)).toEqual([
      ["general", ["usage", "sessions", "widgets"]],
      ["tools", ["skills", "pet"]],
      ["account", ["account", "settings"]],
    ]);
    // Above the first page of Account is the last of Tools: the two rows swap,
    // and each group keeps its size.
    expect(shape(shiftSidebarNavItem(prefs, "account", -1).groups)).toEqual([
      ["general", ["usage", "sessions", "skills"]],
      ["tools", ["widgets", "account"]],
      ["account", ["pet", "settings"]],
    ]);
  });

  it("changes nothing at either end of the list, or for a page it does not have", () => {
    const prefs = withPrefs(null);

    expect(shiftSidebarNavItem(prefs, "usage", -1)).toBe(prefs);
    expect(shiftSidebarNavItem(prefs, "settings", 1)).toBe(prefs);
    expect(shiftSidebarNavItem(prefs, "retired", 1)).toBe(prefs);
  });

  it("leaves the choice it was given as it was", () => {
    const prefs = withPrefs(null);
    const before = JSON.stringify(prefs);

    shiftSidebarNavItem(prefs, "skills", 1);

    expect(JSON.stringify(prefs)).toBe(before);
  });

  it("steps over the pages said to stand elsewhere, which keep the place the choice gave them", () => {
    const prefs = withPrefs(null);
    const omit = new Set(["account", "settings"]);

    // Below Pet, the last of Tools, is the first of Account: stepped over, and nothing is below it.
    expect(shiftSidebarNavItem(prefs, "pet", 1, omit)).toBe(prefs);
    // Above Widgets is the last of General, as if the account's pages were not in the list.
    expect(shape(shiftSidebarNavItem(prefs, "widgets", -1, omit).groups)).toEqual([
      ["general", ["usage", "sessions", "widgets"]],
      ["tools", ["skills", "pet"]],
      ["account", ["account", "settings"]],
    ]);
    // A page that stands elsewhere is not moved.
    expect(shiftSidebarNavItem(prefs, "account", -1, omit)).toBe(prefs);

    // One filed in the middle of a group stays between its neighbours as the others step past it.
    const filed = withPrefs({
      groups: [
        { id: "general", items: ["usage", "account", "sessions", "skills"] },
        { id: "tools", items: ["widgets", "pet"] },
        { id: "account", items: ["settings"] },
      ],
    });
    expect(shape(shiftSidebarNavItem(filed, "usage", 1, omit).groups)).toEqual([
      ["general", ["sessions", "account", "usage", "skills"]],
      ["tools", ["widgets", "pet"]],
      ["account", ["settings"]],
    ]);
  });
});

describe("setSidebarNavItemHidden", () => {
  it("hides a page and shows it again", () => {
    const shown = withPrefs(null);

    const hidden = setSidebarNavItemHidden(shown, "skills", true);
    expect(hidden.hidden).toEqual(["skills"]);
    expect(shown.hidden).toEqual([]);

    const back = setSidebarNavItemHidden(hidden, "skills", false);
    expect(back.hidden).toEqual([]);
  });

  it("does what is asked of it only once, and never hides the settings page", () => {
    const prefs = withPrefs({ hidden: ["skills"] });

    expect(setSidebarNavItemHidden(prefs, "skills", true)).toBe(prefs);
    expect(setSidebarNavItemHidden(prefs, "usage", false)).toBe(prefs);
    expect(setSidebarNavItemHidden(prefs, ALWAYS_SHOWN, true)).toBe(prefs);
    expect(setSidebarNavItemHidden(prefs, null, true)).toBe(prefs);
  });
});

describe("sameSidebarNavPrefs", () => {
  it("tells two choices apart by their groups, their pages or their hidden pages", () => {
    const prefs = withPrefs(null);

    expect(sameSidebarNavPrefs(prefs, withPrefs(null))).toBe(true);
    expect(sameSidebarNavPrefs(prefs, moveSidebarNavItem(prefs, "usage", "skills"))).toBe(false);
    expect(sameSidebarNavPrefs(prefs, setSidebarNavItemHidden(prefs, "skills", true))).toBe(false);
    // The hidden pages are a set: their order is not part of the choice.
    const hidden = withPrefs({ hidden: ["skills", "usage"] });
    expect(sameSidebarNavPrefs(hidden, { ...hidden, hidden: ["usage", "skills"] })).toBe(true);
  });
});
