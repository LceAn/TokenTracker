import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureGuide } from "./FeatureGuide.jsx";
import { CHOICES, HIGHLIGHTS, PLAN_COLUMNS, PLAN_GROUPS, PLAN_VALUES } from "../../lib/plan-comparison";
import { LATEST_RELEASE_URL } from "../../lib/release-repo";

const clipboard = vi.hoisted(() => ({ allowed: true, written: [] }));
vi.mock("../../lib/copy", () => ({
  copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
}));
vi.mock("../../lib/config", () => ({
  siteUrl: (path) => `https://instance.example${path}`,
}));
vi.mock("../../lib/safe-browser", () => ({
  safeWriteClipboard: async (text) => {
    clipboard.written.push(text);
    return clipboard.allowed;
  },
}));

// The guide has no data fetching of its own: what it shows comes from
// lib/plan-comparison.js. The tests hold the shape — one column per plan, one
// row per capability, a mark and nothing else in a cell unless the row says
// why — and the facts the table is allowed to state, rather than the wording.
const ITEMS = PLAN_GROUPS.flatMap((group) => group.items);
const item = (id) => ITEMS.find((entry) => entry.id === id);

function renderGuide(publicPage = false) {
  return render(
    <MemoryRouter>
      <FeatureGuide publicPage={publicPage} />
    </MemoryRouter>,
  );
}

function rowFor(itemId) {
  return screen.getByRole("rowheader", { name: new RegExp(`^${item(itemId).title}`) }).closest("tr");
}

function cellsOf(itemId) {
  return within(rowFor(itemId)).getAllByRole("cell");
}

const markOf = (cell) => within(cell).getByText(/^settings\.plans\.value\./).textContent;

beforeEach(() => {
  clipboard.written.length = 0;
  clipboard.allowed = true;
});

describe("the comparison data", () => {
  it("gives every capability a mark from the legend in every column", () => {
    for (const entry of ITEMS) {
      expect(entry.note).toBe(`settings.plans.item.${entry.id}.note`);
      for (const column of PLAN_COLUMNS) {
        expect(PLAN_VALUES).toContain(entry.values[column.id]);
      }
      for (const columnId of Object.keys(entry.cells)) {
        expect(PLAN_COLUMNS.map((column) => column.id)).toContain(columnId);
        expect(entry.cells[columnId]).toMatch(/^settings\.plans\.cell\./);
      }
    }
  });

  it("has one row per capability, and each copy key once", () => {
    const ids = ITEMS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const notes = ITEMS.map((entry) => entry.note);
    expect(new Set(notes).size).toBe(notes.length);
    const cells = ITEMS.flatMap((entry) => Object.values(entry.cells));
    expect(new Set(cells).size).toBe(cells.length);
  });

  // Read against the original project's v1.5.57: these are no longer only here.
  it.each(["switch", "test"])("has %s in all three, as the original project has had it since v1.5.56", (itemId) => {
    expect(item(itemId).values).toEqual({ local: "yes", community: "yes", official: "yes" });
  });

  it("no longer claims the release notes as its own: the original project shows what is new now", () => {
    expect(ITEMS.map((entry) => entry.id)).not.toContain("notes");
  });

  it("has the self-host package complete here and a technical preview on the original project's side", () => {
    expect(item("deploy").values).toEqual({ local: "no", community: "yes", official: "partial" });
    expect(item("deploy").cells).toEqual({ official: "settings.plans.cell.deploy.official" });
  });
});

describe("FeatureGuide", () => {
  it("offers the three ways to run it as columns", () => {
    renderGuide();
    for (const column of PLAN_COLUMNS) {
      expect(screen.getByRole("columnheader", { name: new RegExp(column.label) })).toBeInTheDocument();
      expect(screen.getByText(column.hint)).toBeInTheDocument();
    }
  });

  it("lists every capability once, grouped, each saying in one line what it is", () => {
    renderGuide();
    for (const group of PLAN_GROUPS) {
      expect(screen.getByText(group.title)).toBeInTheDocument();
      expect(screen.getByText(group.description)).toBeInTheDocument();
      for (const entry of group.items) {
        const row = rowFor(entry.id);
        expect(within(row).getByText(entry.title)).toBeInTheDocument();
        expect(within(row).getByText(entry.note)).toBeInTheDocument();
      }
    }
  });

  it("puts a mark in every cell, and a word under it only where the row has one", () => {
    renderGuide();
    for (const entry of ITEMS) {
      const cells = cellsOf(entry.id);
      expect(cells).toHaveLength(PLAN_COLUMNS.length);
      PLAN_COLUMNS.forEach((column, index) => {
        expect(markOf(cells[index])).toBe(`settings.plans.value.${entry.values[column.id]}`);
        const said = within(cells[index]).queryByText(/^settings\.plans\.cell\./);
        if (entry.cells[column.id]) expect(said).toHaveTextContent(entry.cells[column.id]);
        else expect(said).toBeNull();
      });
    }
  });

  it("reads from what a person does first to what only this fork adds", () => {
    expect(PLAN_GROUPS.map((group) => group.id)).toEqual(["local", "cloud", "fork"]);
    expect(PLAN_GROUPS[0].items.map((entry) => entry.id)).toEqual(["tools", "pricing", "projects", "limits", "desktop", "offline"]);
    expect(PLAN_GROUPS[1].items.map((entry) => entry.id)).toEqual([
      "account", "sync", "web", "switch", "test", "leaderboard", "profile", "share", "achievements", "avatar",
    ]);
    expect(PLAN_GROUPS[2].items.map((entry) => entry.id)).toEqual([
      "hosted", "deploy", "wizard", "devices", "history", "updates", "channel", "prices", "sidebar", "about",
    ]);
  });

  it("marks the leaderboard in both clouds and says which board each is", () => {
    renderGuide();
    const cells = cellsOf("leaderboard");
    expect(cells.map(markOf)).toEqual(["settings.plans.value.no", "settings.plans.value.yes", "settings.plans.value.yes"]);
    expect(within(cells[1]).getByText("settings.plans.cell.leaderboard.community")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.cell.leaderboard.official")).toBeInTheDocument();
  });

  it("gives the profile a half mark on this fork's instances, saying the README badge is not there yet", () => {
    renderGuide();
    const cells = cellsOf("profile");
    expect(cells.map(markOf)).toEqual(["settings.plans.value.no", "settings.plans.value.partial", "settings.plans.value.yes"]);
    expect(within(cells[1]).getByText("settings.plans.cell.profile.community")).toBeInTheDocument();
  });

  it("gives sharing fully in both clouds, and cards only to the apps on their own", () => {
    renderGuide();
    const cells = cellsOf("share");
    expect(cells.map(markOf)).toEqual(["settings.plans.value.partial", "settings.plans.value.yes", "settings.plans.value.yes"]);
    expect(within(cells[0]).getByText("settings.plans.cell.share.local")).toBeInTheDocument();
  });

  it("gives the badges in both clouds, and only the ones a device works out itself to the apps on their own", () => {
    renderGuide();
    const cells = cellsOf("achievements");
    // Four of the sixteen badges are worked out on the device and follow the
    // account; from 2.2.6 the other twelve are worked out by this fork's
    // instances too, as the official cloud works its own out.
    expect(cells.map(markOf)).toEqual(["settings.plans.value.partial", "settings.plans.value.yes", "settings.plans.value.yes"]);
    expect(within(cells[0]).getByText("settings.plans.cell.achievements.local")).toBeInTheDocument();
    expect(within(cells[1]).getByText("settings.plans.cell.achievements.community")).toBeInTheDocument();
    expect(within(cells[2]).getByText("settings.plans.cell.achievements.official")).toBeInTheDocument();
  });

  it("keeps a custom picture with the account, away from the apps on their own and from the official cloud", () => {
    renderGuide();
    expect(cellsOf("avatar").map(markOf)).toEqual(["settings.plans.value.no", "settings.plans.value.yes", "settings.plans.value.no"]);
  });

  it("keeps the desktop pet and working offline away from both clouds", () => {
    renderGuide();
    for (const itemId of ["desktop", "offline"]) {
      expect(cellsOf(itemId).map(markOf)).toEqual(["settings.plans.value.yes", "settings.plans.value.no", "settings.plans.value.no"]);
    }
  });

  it("keeps the fork's additions to the fork's column, and says the hosted instance by name", () => {
    renderGuide();
    for (const itemId of ["hosted", "wizard", "devices", "history"]) {
      expect(cellsOf(itemId).map(markOf)).toEqual(["settings.plans.value.no", "settings.plans.value.yes", "settings.plans.value.no"]);
    }
    for (const itemId of ["updates", "channel", "prices", "sidebar", "about"]) {
      expect(cellsOf(itemId).map(markOf)).toEqual(["settings.plans.value.yes", "settings.plans.value.yes", "settings.plans.value.no"]);
    }
    expect(within(cellsOf("hosted")[1]).getByText("settings.plans.cell.hosted.community")).toBeInTheDocument();
    expect(within(cellsOf("deploy")[2]).getByText("settings.plans.cell.deploy.official")).toBeInTheDocument();
  });

  it("explains the marks in a legend", () => {
    renderGuide();
    // The legend is the strip that names all three marks; a row of the table
    // names its own marks only.
    const marks = ["settings.plans.value.yes", "settings.plans.value.partial", "settings.plans.value.no"];
    const legend = screen.getAllByText(marks[1])
      .map((node) => node.closest(".border-t"))
      .find((strip) => strip && marks.every((mark) => strip.textContent.includes(mark)));
    expect(legend).not.toBeNull();
    expect(within(legend).getByText("settings.plans.value.yes")).toBeInTheDocument();
    expect(within(legend).getByText("settings.plans.value.no")).toBeInTheDocument();
  });
});

describe("FeatureGuide, the page's other parts", () => {
  it("names each highlight with what it is and the version that brought it", () => {
    renderGuide();
    const section = screen.getByRole("region", { name: "features.highlights" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(HIGHLIGHTS.length);
    for (const entry of HIGHLIGHTS) {
      // Two of them came in the same version, so a card is read on its own.
      const card = within(section).getByRole("heading", { name: `features.highlight.${entry.id}.title` }).closest("li");
      expect(within(card).getByText(`features.highlight.${entry.id}.body`)).toBeInTheDocument();
      expect(within(card).getByText(`features.since:{"version":"${entry.since}"}`)).toBeInTheDocument();
    }
  });

  it("tells which way is for whom, with the step to take for each", () => {
    renderGuide(true);
    const section = screen.getByRole("region", { name: "features.choose.title" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(CHOICES.length);
    for (const choice of CHOICES) {
      expect(within(section).getByRole("heading", { name: `features.choose.${choice.id}.title` })).toBeInTheDocument();
      expect(within(section).getByText(`features.choose.${choice.id}.body`)).toBeInTheDocument();
    }
    const links = within(section).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual([LATEST_RELEASE_URL, "https://token.lcean.com", "/self-host"]);
  });

  it("has no download to offer inside the app, where the app is in hand", () => {
    renderGuide();
    const section = screen.getByRole("region", { name: "features.choose.title" });
    expect(within(section).queryByRole("link", { name: /features\.action\.download/ })).toBeNull();
    expect(within(section).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["https://token.lcean.com", "/self-host"]);
  });

  it("copies the public page's address, from the app the fork's own", async () => {
    renderGuide();
    fireEvent.click(screen.getByRole("button", { name: "features.share" }));
    await waitFor(() => expect(screen.getByText("features.shareCopied")).toBeInTheDocument());
    expect(clipboard.written).toEqual(["https://token.lcean.com/features"]);
  });

  it("copies the address of the site it is on when it is that site's page", async () => {
    renderGuide(true);
    fireEvent.click(screen.getByRole("button", { name: "features.share" }));
    await waitFor(() => expect(screen.getByText("features.shareCopied")).toBeInTheDocument());
    expect(clipboard.written).toEqual(["https://instance.example/features"]);
  });

  it("lays the address out to copy by hand where the clipboard is refused", async () => {
    clipboard.allowed = false;
    try {
      renderGuide(true);
      fireEvent.click(screen.getByRole("button", { name: "features.share" }));
      await waitFor(() => expect(screen.getByText("https://instance.example/features")).toBeInTheDocument());
      expect(screen.queryByText("features.shareCopied")).toBeNull();
    } finally {
      clipboard.allowed = true;
    }
  });
});
