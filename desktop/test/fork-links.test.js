"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Every link that says "this project" — the source, the releases, the issues,
// the star count — must lead to the fork, not to the original project it is
// built on. The dashboard derives its links from one module; the apps and the
// CLI each carry their own literals, so they are read here as they are. A sync
// with upstream that brings an address back fails this test.
//   node --test test/fork-links.test.js

const DESKTOP = path.resolve(__dirname, "..");
const FORK = "https://github.com/LceAn/TokenTracker";
const UPSTREAM = "https://github.com/xiufengsun/TokenTracker";

const read = (relative) => fs.readFileSync(path.join(DESKTOP, relative), "utf8");

function assertLinks(text, file, { must = [], mustNot = [UPSTREAM] } = {}) {
  for (const needle of must) {
    assert.ok(text.includes(needle), `${file} should link to ${needle}`);
  }
  for (const needle of mustNot) {
    assert.ok(!text.includes(needle), `${file} still leads to the original project: ${needle}`);
  }
}

test("the dashboard names the fork's repository in one place", () => {
  const source = read("dashboard/src/lib/release-repo.js");
  assert.match(source, /RELEASE_REPO = import\.meta\.env\.VITE_RELEASE_REPO \|\| "LceAn\/TokenTracker"/);
  assert.ok(source.includes(`export const UPSTREAM_REPO_URL = "${UPSTREAM}"`), "the original project keeps its own address for the credit");
});

test("the dashboard's project links all come from that one place", () => {
  // These carry a literal upstream address on purpose: the update channel that
  // follows the official release, the About page's credit, and mock data.
  const ALLOWED = new Set([
    "dashboard/src/lib/release-repo.js",
    "dashboard/src/lib/update-channel-repo.js",
    "dashboard/src/lib/mock-data.ts",
    "dashboard/src/components/settings/AboutSection.jsx",
  ]);
  const walk = (directory) => fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(?:js|jsx|ts|tsx|mjs)$/.test(entry.name) && !/\.(?:test|d)\.[jt]sx?$/.test(entry.name) ? [full] : [];
  });
  const sources = walk(path.join(DESKTOP, "dashboard/src"))
    .filter((file) => !ALLOWED.has(path.relative(DESKTOP, file).replace(/\\/g, "/")));
  const offending = sources.filter((file) => read(path.relative(DESKTOP, file)).includes(UPSTREAM));
  assert.deepEqual(offending.map((file) => path.relative(DESKTOP, file)), [], "a dashboard source links to the original project as if it were this one");
});

test("the dashboard's pages point their project links at the fork", () => {
  const derived = [
    "dashboard/src/pages/AchievementsPage.jsx",
    "dashboard/src/pages/LeaderboardPage.jsx",
    "dashboard/src/pages/LeaderboardProfilePage.jsx",
    "dashboard/src/pages/SelfHostPage.jsx",
    "dashboard/src/pages/WidgetsPage.jsx",
    "dashboard/src/ui/dashboard/components/MacAppBanner.jsx",
    "dashboard/src/ui/dashboard/components/LinuxTopBarCard.jsx",
    "dashboard/src/ui/components/HeaderGithubStar.jsx",
    "dashboard/src/ui/components/Sidebar.jsx",
    "dashboard/src/ui/components/LegalLinks.jsx",
    "dashboard/src/components/LocalOnlyNotice.jsx",
    "dashboard/src/components/settings/InstancePicker.jsx",
  ];
  for (const file of derived) {
    const text = read(file);
    assertLinks(text, file);
    assert.ok(
      /lib\/config"|lib\/release-repo";/.test(text),
      `${file} should take the address from config or release-repo rather than spell it out`,
    );
    assert.ok(!text.includes("github.com/LceAn/TokenTracker"), `${file} spells the address out instead of taking it from the one place`);
  }
});

test("the config module hands out the fork's addresses", () => {
  const config = read("dashboard/src/lib/config.ts");
  assert.match(config, /from "\.\/release-repo"/);
  assertLinks(config, "dashboard/src/lib/config.ts");
});

test("the CLI asks for its star on the fork", () => {
  assertLinks(read("src/lib/star-cta.js"), "src/lib/star-cta.js", { must: [FORK] });
});

test("the Windows app's About link and installer lead to the fork", () => {
  assertLinks(read("TokenTrackerWin/Constants.cs"), "TokenTrackerWin/Constants.cs", { must: [FORK] });
  assertLinks(read("TokenTrackerWin/installer/TokenTracker.iss"), "TokenTrackerWin/installer/TokenTracker.iss", { must: [FORK] });
});

test("the macOS app's GitHub links, star count and updater lead to the fork", () => {
  for (const file of [
    "TokenTrackerBar/TokenTrackerBar/Services/NativeBridge.swift",
    "TokenTrackerBar/TokenTrackerBar/Services/StatusBarController.swift",
    "TokenTrackerBar/TokenTrackerBar/Views/DynamicIslandView.swift",
    // The app's own update check. Left on the original project's releases it
    // called 2.1.1 the latest version while this fork was on 2.2.0.
    "TokenTrackerBar/TokenTrackerBar/Services/UpdateReleaseClient.swift",
    "TokenTrackerBar/TokenTrackerBar/Services/UpdateChecker.swift",
  ]) {
    assertLinks(read(file), file, { must: [FORK] });
  }
  assert.ok(
    read("TokenTrackerBar/TokenTrackerBar/Views/DynamicIslandView.swift").includes("https://api.github.com/repos/LceAn/TokenTracker"),
    "the star count shown should be the fork's",
  );
});

test("the GNOME extension's home page is the fork", () => {
  const metadata = read("TokenTrackerLinux/gnome-extension/tokentracker@tokentracker.cc/metadata.json");
  assert.equal(JSON.parse(metadata).url, FORK);
});

test("the Wrapped film's end-card links, about dialog and poster lead to the fork", () => {
  const film = read("src/lib/wrapped/film.js");
  assertLinks(film, "src/lib/wrapped/film.js", { must: [FORK, 'const homepage = "https://token.lcean.com/"'] });
  assert.ok(!film.includes("tokentracker.cc"), "the film still names the original site: tokentracker.cc");
  const poster = read("src/lib/wrapped/poster.js");
  assert.ok(poster.includes('"token.lcean.com"'), "the poster signature should carry the fork's site");
  assert.ok(!poster.includes("tokentracker.cc"), "the poster still prints the original site");
  const html = require("../src/lib/wrapped-html").renderWrappedHtml(
    require("../src/lib/wrapped-aggregator").aggregateWrapped([
      { source: "claude", model: "claude-opus-4-6", hour_start: "2026-03-10T02:00:00.000Z",
        input_tokens: 100000, cached_input_tokens: 900000, cache_creation_input_tokens: 50000,
        output_tokens: 20000, reasoning_output_tokens: 5000, total_tokens: 1075000, conversation_count: 4 },
    ], { year: 2026 }),
    { lang: "zh" },
  );
  assert.ok(html.includes(`"https://token.lcean.com/"`), "the rendered Wrapped page should link to the fork's site");
  assert.ok(html.includes(FORK), "the rendered Wrapped page should link to the fork's repository");
  assert.ok(!html.includes("tokentracker.cc"), "the rendered Wrapped page still points at the original site");
  assert.ok(!html.includes(UPSTREAM), "the rendered Wrapped page still points at the original repository");
});
