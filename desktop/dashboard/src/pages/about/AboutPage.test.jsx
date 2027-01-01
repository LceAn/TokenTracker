import React from "react";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AboutPage } from "./AboutPage.jsx";
import { changelogReleases } from "../../lib/changelog";
import { CHANGELOG_URL, ISSUES_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL, UPSTREAM_REPO_URL } from "../../lib/release-repo";

// This fork: the site's About page. The tests hold what it says — the version
// and which upstream version it carries, the changes of the current version
// read from the notes that came with the build, the highlights and the
// comparison, and the versions before — and where it sends people: the
// release page, the whole changelog, the roadmap and the original project.
vi.mock("../../lib/copy", () => ({ copy: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key), getCopyLocale: () => "en" }));
vi.mock("../../lib/config", () => ({ siteUrl: (path) => `https://instance.example${path}` }));
// The page's header carries the site's light/dark switch, which reads the theme.
vi.mock("../../hooks/useTheme.js", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

function mount() {
  return render(
    <MemoryRouter>
      <AboutPage />
    </MemoryRouter>,
  );
}

// The notes that came with the build: the current release first.
const releases = changelogReleases();
const current = releases[0];

describe("AboutPage (this fork)", () => {
  it("says what it is, and which version is out, when, and on which version of the original project", () => {
    mount();
    expect(screen.getByRole("heading", { level: 1, name: "about.title" })).toBeInTheDocument();
    expect(screen.getByText("about.lead")).toBeInTheDocument();
    const facts = document.querySelector("dl");
    // The build's version where it has one; otherwise the newest release the notes know.
    const versionSaid = import.meta.env.VITE_APP_VERSION || current.tag;
    const said = [...facts.querySelectorAll("dt, dd")].map((node) => node.textContent.trim());
    expect(said).toEqual(expect.arrayContaining(["about.facts.version", versionSaid, "about.facts.released", current.publishedAt.slice(0, 10), "about.facts.upstream", current.upstream]));
    expect(within(facts).getByRole("link", { name: current.upstream }).getAttribute("href")).toBe(UPSTREAM_REPO_URL);
    expect(within(facts).getByText("settings.about.intro.licenseMit")).toBeInTheDocument();
  });

  it("offers the download and the self-hosting guide", () => {
    mount();
    const download = screen.getByRole("link", { name: "features.web.cta.download" });
    expect(download.getAttribute("href")).toBe(LATEST_RELEASE_URL);
    expect(screen.getByRole("link", { name: "features.web.cta.self" }).getAttribute("href")).toBe("/self-host");
  });

  it("tells of the current version: its changes in groups, its release page and the whole changelog", () => {
    mount();
    const part = document.getElementById("tt-about-version");
    expect(part).not.toBeNull();
    expect(within(part).getByRole("heading", { level: 2, name: "about.version.title" })).toBeInTheDocument();
    expect(part.textContent).toContain(current.tag.replace(/^v/, ""));
    expect(part.textContent).toContain(current.publishedAt.slice(0, 10));
    // The notes of the current release name their groups; each is shown with its count of changes.
    const groups = within(part).getAllByRole("heading", { level: 3 });
    expect(groups.length).toBeGreaterThan(0);
    expect(within(part).getByRole("link", { name: "about.version.releasePage" }).getAttribute("href")).toBe(current.htmlUrl);
    expect(within(part).getByRole("link", { name: "about.version.full" }).getAttribute("href")).toBe(CHANGELOG_URL);
    // Nothing from the sections about upgrading or about known limits is among the changes.
    expect(within(part).queryByText(/known limitations/i)).toBeNull();
  });

  it("lets a reader jump to each part of the page", () => {
    mount();
    for (const [id, name] of [["tt-about-version", "about.version.title"], ["tt-about-diff", "about.diff.title"], ["tt-about-earlier", "about.earlier.title"]]) {
      const link = screen.getByRole("link", { name });
      expect(link.getAttribute("href")).toBe(`#${id}`);
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it("credits the upstream project, explains the principles and keeps the comparison on the product page", () => {
    mount();
    const story = within(document.getElementById("tt-about-diff"));
    expect(story.getByRole("link", { name: "public.footer.upstream" })).toHaveAttribute("href", UPSTREAM_REPO_URL);
    const values = within(document.getElementById("tt-about-values"));
    expect(values.getAllByRole("article")).toHaveLength(3);
    expect(values.getByRole("link", { name: "about.join" })).toHaveAttribute("href", "/community");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "about.diff.more" }).getAttribute("href")).toBe("/features");
  });

  it("lists the versions before the current one, each with its date, its upstream version and its release page", () => {
    mount();
    const part = document.getElementById("tt-about-earlier");
    const rows = within(part).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows.length).toBe(releases.length - 1);
    for (const release of releases.slice(1)) {
      const link = within(part).getByRole("link", { name: release.tag });
      expect(link.getAttribute("href")).toBe(release.htmlUrl);
      expect(link.closest("li").textContent).toContain(release.publishedAt.slice(0, 10));
    }
    expect(within(part).queryByRole("link", { name: current.tag })).toBeNull();
    expect(within(part).getByRole("link", { name: "public.footer.notes" }).getAttribute("href")).toBe(CHANGELOG_URL);
    expect(within(part).getByRole("link", { name: "public.footer.roadmap" }).getAttribute("href")).toBe(ROADMAP_URL);
    expect(within(part).getByRole("link", { name: "public.footer.feedback" }).getAttribute("href")).toBe(ISSUES_URL);
  });

  it("is a page of the site: its header holds About as the page in hand, and the project's source in the footer", () => {
    mount();
    const header = screen.getByRole("navigation", { name: "public.nav.label" });
    expect(within(header).getByRole("link", { name: "public.nav.about" })).toHaveAttribute("aria-current", "page");
    const footer = screen.getByRole("navigation", { name: "public.footer.label" });
    expect(within(footer).getByRole("link", { name: "public.footer.source" }).getAttribute("href")).toBe(REPO_URL);
  });
});
