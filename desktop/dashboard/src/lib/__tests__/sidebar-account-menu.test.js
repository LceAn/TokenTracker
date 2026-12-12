import { describe, expect, it } from "vitest";
import { ACCOUNT_MENU_PAGES, accountMenuPages, withoutAccountMenuPages } from "../sidebar-account-menu.js";

const page = (id) => ({ id, to: `/${id}`, label: id.toUpperCase(), icon: null });
// The sidebar's pages as it has them; the account's three are the last group's.
const DEFAULTS = [
  { id: "general", label: "General", items: ["usage", "skills"].map(page) },
  { id: "tools", label: "Tools", items: ["widgets"].map(page) },
  { id: "account", label: "Account", items: ["account", "achievements", "settings"].map(page) },
];
const ids = (items) => items.map((item) => item.id);

describe("accountMenuPages", () => {
  it("are the profile, the achievements and the settings, in that order, each the sidebar's own page", () => {
    const pages = accountMenuPages(DEFAULTS);

    expect(ids(pages)).toEqual(ACCOUNT_MENU_PAGES);
    expect(pages[0]).toBe(DEFAULTS[2].items[0]);
    expect(pages[2]).toHaveProperty("to", "/settings");
  });

  it("are found wherever the sidebar's choice filed them", () => {
    const filed = [
      { id: "tools", label: "Tools", items: ["settings", "usage", "achievements"].map(page) },
      { id: "account", label: "Account", items: ["account"].map(page) },
    ];

    expect(ids(accountMenuPages(filed))).toEqual(["account", "achievements", "settings"]);
  });

  it("leave out a page this build does not have", () => {
    expect(ids(accountMenuPages([{ id: "general", items: [page("usage"), page("achievements")] }]))).toEqual(["achievements"]);
    expect(accountMenuPages(undefined)).toEqual([]);
  });
});

describe("withoutAccountMenuPages", () => {
  it("take those pages out of the sidebar's groups, wherever they are, and a group left with none", () => {
    const groups = [
      { id: "tools", label: "Tools", items: [page("settings"), page("usage")] },
      { id: "account", label: "Account", items: [page("account"), page("achievements"), page("pet")] },
    ];

    expect(withoutAccountMenuPages(groups).map((group) => [group.id, group.label, ids(group.items)]))
      .toEqual([["tools", "Tools", ["usage"]], ["account", "Account", ["pet"]]]);
    expect(withoutAccountMenuPages([{ id: "account", items: [page("settings")] }])).toEqual([]);
  });

  it("leave the groups they were given as they were", () => {
    const groups = [{ id: "general", label: "General", items: [page("usage"), page("settings")] }];
    const before = JSON.stringify(groups);

    const without = withoutAccountMenuPages(groups);

    expect(JSON.stringify(groups)).toBe(before);
    expect(without[0]).not.toBe(groups[0]);
    expect(ids(without[0].items)).toEqual(["usage"]);
  });
});
