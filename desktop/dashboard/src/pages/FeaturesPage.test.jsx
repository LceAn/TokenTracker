import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeaturesPage } from "./FeaturesPage.jsx";
import { CHOICES, HIGHLIGHTS, PLAN_COLUMNS } from "../lib/plan-comparison";
import { FORK_SITE_URL, LATEST_RELEASE_URL, OFFICIAL_SITE_URL } from "../lib/release-repo";

// This fork: the page anyone can be sent to (/features) — the first screen, the
// highlights and the advice of the guide under About in the app, the three ways
// of running it as cards, and the comparison table; a page of the site, with
// the header and the footer and no sidebar. Below a phone's width the table
// shows one column at a time, picked from the cards.
vi.mock("../lib/copy", () => ({ copy: (key) => key }));
vi.mock("../lib/config", () => ({ siteUrl: (path) => `https://instance.example${path}` }));
// The page's header carries the site's light/dark switch, which reads the theme.
vi.mock("../hooks/useTheme.js", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

const clipboard = vi.hoisted(() => ({ allowed: true, written: [] }));
vi.mock("../lib/safe-browser", () => ({
  safeWriteClipboard: async (text) => {
    clipboard.written.push(text);
    return clipboard.allowed;
  },
}));

// The screen, as the page asks about it: narrow or not, and able to change.
const media = vi.hoisted(() => ({ matches: false, changed: [] }));

beforeEach(() => {
  media.matches = false;
  media.changed = [];
  clipboard.written.length = 0;
  clipboard.allowed = true;
  window.matchMedia = (query) => ({
    // Read when asked, as a real screen's answer is.
    get matches() {
      return media.matches;
    },
    media: query,
    addEventListener(type, listener) {
      media.changed.push(listener);
    },
    removeEventListener(type, listener) {
      media.changed = media.changed.filter((other) => other !== listener);
    },
  });
});

afterEach(() => {
  delete window.matchMedia;
});

function mount() {
  return render(
    <MemoryRouter>
      <FeaturesPage />
    </MemoryRouter>,
  );
}

const ways = () => screen.getByRole("region", { name: "features.web.ways" });
const comparison = () => screen.getByRole("region", { name: "settings.plans.title" });
const shareButton = () => screen.getByRole("button", { name: "features.share" });

// The ways of running it that the table has a column for.
function columnIds() {
  return within(comparison())
    .getAllByRole("columnheader")
    .map(function columnOf(head) {
      return head.getAttribute("data-column");
    })
    .filter(function named(id) {
      return id !== null;
    });
}

// The cards as pickers: pressed for the column the table shows.
const picked = () => within(ways()).getAllByRole("button").map((button) => button.getAttribute("aria-pressed"));

describe("FeaturesPage (this fork)", () => {
  it("opens on what the community edition adds, and sends the visitor on from the first screen", () => {
    mount();
    expect(screen.getByRole("heading", { level: 1, name: "features.web.title" })).toBeInTheDocument();
    expect(screen.getByText("features.web.lead")).toBeInTheDocument();

    const download = screen.getByRole("link", { name: "features.web.cta.download" });
    expect(download.getAttribute("href")).toBe(LATEST_RELEASE_URL);
    expect(download.getAttribute("rel")).toBe("noopener noreferrer");
    const hosted = screen.getByRole("link", { name: "features.web.cta.hosted" });
    expect(hosted.getAttribute("href")).toBe(FORK_SITE_URL);
    expect(hosted.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByRole("link", { name: "features.web.cta.self" }).getAttribute("href")).toBe("/self-host");
  });

  it("switches between consistent views of a fixed seven-day sample", () => {
    mount();
    const sample = within(screen.getByRole("region", {name:"features.demo.label"}));
    expect(sample.getByText("workbench")).toBeVisible();
    fireEvent.click(sample.getByRole("button",{name:"features.demo.composition"}));
    expect(sample.queryByText("workbench")).toBeNull();
    expect(sample.getByText("features.demo.cache")).toBeVisible();
    expect(sample.getByText("15.0M")).toBeVisible();
  });

  it("gives each of the three ways a card: what it costs, who it is for, and where to go", () => {
    mount();
    const cards = within(ways()).getAllByRole("listitem");
    const expected = [
      ["local", "features.web.price.local", "features.web.for.local", LATEST_RELEASE_URL],
      ["community", "features.web.price.hosted", "features.web.for.hosted", FORK_SITE_URL],
      ["official", "features.web.price.official", "features.web.for.official", OFFICIAL_SITE_URL],
    ];
    expect(cards).toHaveLength(expected.length);
    expected.forEach(function held([id, price, whom, href], index) {
      const card = within(cards[index]);
      expect(card.getByRole("heading", { name: `settings.plans.column.${id}` })).toBeInTheDocument();
      expect(card.getByText(price)).toBeInTheDocument();
      expect(card.getByText(whom)).toBeInTheDocument();
      expect(card.getByRole("link").getAttribute("href")).toBe(href);
    });
  });

  it("has the highlights and the advice of the guide under About in the app", () => {
    mount();
    const highlights = screen.getByRole("region", { name: "features.highlights" });
    expect(within(highlights).getAllByRole("listitem")).toHaveLength(HIGHLIGHTS.length);
    const choices = screen.getByRole("region", { name: "features.choose.title" });
    expect(within(choices).getAllByRole("listitem")).toHaveLength(CHOICES.length);
  });

  it("shows the comparison against every way on a wider screen, and does not speak of one column", () => {
    mount();
    expect(columnIds()).toEqual(PLAN_COLUMNS.map((column) => column.id));
    expect(screen.queryByText("features.web.oneColumn")).toBeNull();
    expect(picked()).toEqual(["false", "false", "false"]);
  });

  it("shares its own address from the footer", async () => {
    mount();
    fireEvent.click(shareButton());
    await waitFor(() => expect(clipboard.written).toEqual(["https://instance.example/features"]));
    expect(screen.getByText("features.shareCopied")).toBeInTheDocument();
  });

  it("on a phone shows one column at a time, the community edition's first", () => {
    media.matches = true;
    mount();
    expect(screen.getByText("features.web.oneColumn")).toBeInTheDocument();
    expect(columnIds()).toEqual(["community"]);
    expect(picked()).toEqual(["false", "true", "false"]);
  });

  it("on a phone the cards choose the column the table shows", () => {
    media.matches = true;
    mount();
    fireEvent.click(within(ways()).getByRole("button", { name: "settings.plans.column.official" }));
    expect(columnIds()).toEqual(["official"]);
    expect(picked()).toEqual(["false", "false", "true"]);
  });

  it("follows the screen as it widens: every column again, the pick kept for when it narrows", () => {
    media.matches = true;
    mount();
    fireEvent.click(within(ways()).getByRole("button", { name: "settings.plans.column.local" }));
    act(function widen() {
      media.matches = false;
      media.changed.forEach((listener) => listener());
    });
    expect(columnIds()).toEqual(PLAN_COLUMNS.map((column) => column.id));
    expect(screen.queryByText("features.web.oneColumn")).toBeNull();
    act(function narrowAgain() {
      media.matches = true;
      media.changed.forEach((listener) => listener());
    });
    expect(columnIds()).toEqual(["local"]);
  });
});
