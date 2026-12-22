const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const repoRoot = path.join(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
}

// Guards the SEO fix that makes /ip-check and /leaderboard independently
// indexable. The dashboard is a single-page app: Vercel rewrites every route to
// index.html, whose canonical is the homepage. Without per-route static HTML
// (self-referential canonical + route-specific copy) Google collapses these
// routes into the homepage and drops them from the index — which is exactly the
// organic traffic these tests protect.
const ROUTE_PAGES = [
  { route: "/ip-check", file: "/ip-check.html", canonical: "https://www.tokentracker.cc/ip-check" },
  { route: "/leaderboard", file: "/leaderboard.html", canonical: "https://www.tokentracker.cc/leaderboard" },
  // This fork: the page of what the community edition adds, the themes page, and the About page.
  { route: "/features", file: "/features.html", canonical: "https://www.tokentracker.cc/features" },
  { route: "/themes", file: "/themes.html", canonical: "https://www.tokentracker.cc/themes" },
  { route: "/about", file: "/about.html", canonical: "https://www.tokentracker.cc/about" },
];

// The route pages and the files Vite copies verbatim are authored against the
// original site's origin. At build time they are rewritten to the origin of
// the deployment being built (VITE_TOKENTRACKER_SITE_URL), so no build sends
// its visitors to another operator's site; without the variable the build
// names this fork's hosted instance.
const SITE_ORIGIN_PLACEHOLDER = "__TOKENTRACKER_SITE_ORIGIN__";

test("vercel.json rewrites map route SEO pages before the SPA catch-all", () => {
  const config = JSON.parse(read("dashboard/vercel.json"));
  const rewrites = (config.routes || config.rewrites || []).map((route) => ({
    source: route.src || route.source,
    destination: route.dest || route.destination,
  }));
  const catchAllIndex = rewrites.findIndex((r) => r.destination === "/index.html");
  assert.ok(catchAllIndex >= 0, "expected SPA catch-all rewrite to exist");

  for (const { route, file } of ROUTE_PAGES) {
    const index = rewrites.findIndex((r) => r.destination === file && new RegExp(r.source).test(route));
    assert.ok(index >= 0, `expected rewrite ${route} -> ${file}`);
    assert.ok(index < catchAllIndex, `${route} rewrite must precede the SPA fallback`);
  }
});

test("vite.config.js registers the route SEO plugin and defines each route page", () => {
  const config = read("dashboard/vite.config.js");
  assert.ok(config.includes("routeSeoPagesPlugin(siteOrigin)"), "route SEO plugin should be registered with the build's site origin");
  assert.ok(config.includes("ROUTE_SEO_PAGES"), "ROUTE_SEO_PAGES config should exist");

  for (const { file, canonical } of ROUTE_PAGES) {
    assert.ok(config.includes(`"${file.replace(/^\//, "")}"`), `ROUTE_SEO_PAGES should define ${file}`);
    assert.ok(config.includes(`"${canonical}"`), `ROUTE_SEO_PAGES should set canonical ${canonical}`);
  }
  // The files Vite copies as they are cannot go through the HTML transform,
  // so they get a plugin of their own for the same rewrite.
  assert.ok(config.includes("instancePublicFilesPlugin(siteOrigin)"), "the copied public files should be rewritten to the site origin too");
});

test("sitemap.xml lists the indexable route pages", () => {
  const sitemap = read("dashboard/public/sitemap.xml");
  for (const { route } of ROUTE_PAGES) {
    assert.ok(sitemap.includes(`<loc>${SITE_ORIGIN_PLACEHOLDER}${route}</loc>`), `sitemap should include ${route}`);
  }
  assert.ok(!sitemap.includes("tokentracker.cc"), "the sitemap should not name the original site");
});
