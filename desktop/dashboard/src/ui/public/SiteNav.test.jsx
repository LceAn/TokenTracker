import React from "react";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SiteFooterNav, SiteHeaderLinks } from "./SiteNav.jsx";
import { CHANGELOG_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL } from "../../lib/release-repo";

// This fork: the links the home page gained to the rest of the site. The
// tests hold where each goes — the site's pages by their path, the rest by
// their address in a window of its own — and that the footer lists every page
// the fork made, where a phone finds them too.
vi.mock("../../lib/copy", () => ({ copy: (key) => key }));

function mount() {
  return render(
    <MemoryRouter>
      <SiteHeaderLinks />
      <SiteFooterNav />
    </MemoryRouter>,
  );
}

describe("SiteNav (this fork)", () => {
  it("leads from the home page's header to the About page and to the comparison", () => {
    mount();
    const about = screen.getAllByRole("link", { name: "public.nav.about" });
    expect(about.length).toBe(2);
    for (const link of about) expect(link.getAttribute("href")).toBe("/about");
    const themes = screen.getAllByRole("link", { name: "public.nav.themes" });
    expect(themes.length).toBe(2);
    for (const link of themes) expect(link.getAttribute("href")).toBe("/themes");
    // Once in the header and once in the footer.
    const comparison = screen.getAllByRole("link", { name: "public.nav.features" });
    expect(comparison.length).toBe(2);
    for (const link of comparison) expect(link.getAttribute("href")).toBe("/features");
  });

  it("lists the product in the footer: the comparison, the themes, self-hosting and the download", () => {
    mount();
    const footer = screen.getByRole("navigation", { name: "landing.site.label" });
    const product = within(footer).getByRole("heading", { name: "landing.site.product" }).closest("div");
    expect(within(product).getByRole("link", { name: "public.nav.features" }).getAttribute("href")).toBe("/features");
    expect(within(product).getByRole("link", { name: "public.nav.themes" }).getAttribute("href")).toBe("/themes");
    expect(within(product).getByRole("link", { name: "public.nav.selfhost" }).getAttribute("href")).toBe("/self-host");
    expect(within(product).getByRole("link", { name: "public.nav.download" }).getAttribute("href")).toBe(LATEST_RELEASE_URL);
  });

  it("lists the community: the board and the cloud (where to report an issue is in the row under the columns, as before)", () => {
    mount();
    const footer = screen.getByRole("navigation", { name: "landing.site.label" });
    const community = within(footer).getByRole("heading", { name: "landing.site.community" }).closest("div");
    expect(within(community).getByRole("link", { name: "public.nav.leaderboard" }).getAttribute("href")).toBe("/leaderboard");
    expect(within(community).getByRole("link", { name: "cloud.nav" }).getAttribute("href")).toBe("/cloud");
    expect(within(community).queryByRole("link", { name: "public.footer.feedback" })).toBeNull();
  });

  it("lists the project: About, the changelog, the roadmap and the source", () => {
    mount();
    const footer = screen.getByRole("navigation", { name: "landing.site.label" });
    const project = within(footer).getByRole("heading", { name: "landing.site.project" }).closest("div");
    expect(within(project).getByRole("link", { name: "public.nav.about" }).getAttribute("href")).toBe("/about");
    expect(within(project).getByRole("link", { name: "public.footer.notes" }).getAttribute("href")).toBe(CHANGELOG_URL);
    expect(within(project).getByRole("link", { name: "public.footer.roadmap" }).getAttribute("href")).toBe(ROADMAP_URL);
    expect(within(project).getByRole("link", { name: "public.footer.source" }).getAttribute("href")).toBe(REPO_URL);
  });

  it("opens every address that leaves the site in a window of its own, and no page of the site that way", () => {
    mount();
    const links = [...screen.getAllByRole("link")];
    const leaving = links.filter((link) => /^https?:\/\//.test(link.getAttribute("href") || ""));
    expect(leaving.length).toBeGreaterThan(0);
    for (const link of leaving) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
    for (const link of links.filter((one) => !leaving.includes(one))) {
      expect(link.getAttribute("href").startsWith("/")).toBe(true);
      expect(link.hasAttribute("target")).toBe(false);
    }
  });
});
