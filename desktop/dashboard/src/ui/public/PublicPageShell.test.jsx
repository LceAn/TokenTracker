import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PublicPageShell } from "./PublicPageShell.jsx";
import { CHANGELOG_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL, UPSTREAM_REPO_URL } from "../../lib/release-repo";

// This fork: the frame of the site's public pages (/features, /themes). The
// tests hold where its links go, and that the page's address is copied from the
// footer — or laid out to copy by hand where the clipboard is refused.
vi.mock("../../lib/copy", () => ({ copy: (key) => key }));

const clipboard = vi.hoisted(() => ({ allowed: true, written: [] }));
vi.mock("../../lib/safe-browser", () => ({
  safeWriteClipboard: async (text) => {
    clipboard.written.push(text);
    return clipboard.allowed;
  },
}));

// The header carries the site's light/dark switch, which reads the theme.
const theme = vi.hoisted(() => ({ resolvedTheme: "light", setTheme: vi.fn() }));
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => theme }));

const PAGE_TITLE = "the page in hand";
const SHARED = "https://instance.example/features";

function mount(props) {
  return render(
    <MemoryRouter>
      <PublicPageShell {...props}>
        <h1>{PAGE_TITLE}</h1>
      </PublicPageShell>
    </MemoryRouter>,
  );
}

const header = () => screen.getByRole("banner");
const footer = () => screen.getByRole("navigation", { name: "public.footer.label" });

beforeEach(() => {
  clipboard.written.length = 0;
  clipboard.allowed = true;
  theme.resolvedTheme = "light";
  theme.setTheme.mockReset();
});

describe("PublicPageShell (this fork)", () => {
  it("links to the pages of the app by their path, and to the download in a new window", () => {
    mount({ active: "features" });
    expect(within(header()).getByRole("navigation", { name:"public.nav.label" })).toBeInTheDocument();
    const places = [
      ["public.nav.community", "/community"],
      ["public.nav.leaderboard", "/leaderboard"],
      ["public.nav.about", "/about"],
      ["public.nav.features", "/features"],
      ["public.nav.themes", "/themes"],
      ["public.nav.selfhost", "/self-host"],
      ["public.nav.login", "/login"],
    ];
    for (const [label, path] of places) {
      expect(within(header()).getByRole("link", { name: label }).getAttribute("href")).toBe(path);
    }
    const download = within(header()).getByRole("link", { name: "public.nav.download" });
    expect(download.getAttribute("href")).toBe(LATEST_RELEASE_URL);
    expect(download.getAttribute("target")).toBe("_blank");
    expect(download.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("marks the place that is the page in hand, and no other", () => {
    mount({ active: "themes" });
    expect(within(header()).getByRole("link", { name: "public.nav.themes" })).toHaveAttribute("aria-current", "page");
    const marked = within(header()).getAllByRole("link").filter(function markedPlace(link) {
      return link.getAttribute("aria-current") !== null;
    });
    expect(marked).toHaveLength(1);
  });

  it("carries the light/dark switch in its header, which turns a light page to the dark look", () => {
    mount();
    const switcher = within(header()).getByRole("button", { name: "public.theme.toDark" });
    expect(switcher).toHaveAttribute("data-theme-toggle", "light");
    fireEvent.click(switcher);
    expect(theme.setTheme).toHaveBeenCalledWith("dark");
  });

  it("and a dark page to the light one", () => {
    theme.resolvedTheme = "dark";
    mount();
    const switcher = within(header()).getByRole("button", { name: "public.theme.toLight" });
    expect(switcher).toHaveAttribute("data-theme-toggle", "dark");
    fireEvent.click(switcher);
    expect(theme.setTheme).toHaveBeenCalledWith("light");
  });

  it("holds the page in the main landmark", () => {
    mount();
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1, name: PAGE_TITLE })).toBeInTheDocument();
  });

  it("points at the project's notes, its source and the original project, each in a new window", () => {
    mount();
    const places = [
      ["public.footer.notes", CHANGELOG_URL],
      ["public.footer.roadmap", ROADMAP_URL],
      ["public.footer.source", REPO_URL],
      ["public.footer.upstream", UPSTREAM_REPO_URL],
    ];
    for (const [label, href] of places) {
      const link = within(footer()).getByRole("link", { name: label });
      expect(link.getAttribute("href")).toBe(href);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  it("copies the address of the page from the footer, and says so", async () => {
    mount({ share: SHARED });
    fireEvent.click(screen.getByRole("button", { name: "features.share" }));
    await waitFor(() => expect(screen.getByText("features.shareCopied")).toBeInTheDocument());
    expect(clipboard.written).toEqual([SHARED]);
  });

  it("lays the address out to copy by hand where the clipboard is refused", async () => {
    clipboard.allowed = false;
    mount({ share: SHARED });
    fireEvent.click(screen.getByRole("button", { name: "features.share" }));
    await waitFor(() => expect(screen.getByText(SHARED)).toBeInTheDocument());
    expect(screen.queryByText("features.shareCopied")).toBeNull();
  });

  it("offers no share button to a page with no address to share", () => {
    mount();
    expect(screen.queryByRole("button", { name: "features.share" })).toBeNull();
  });
});
