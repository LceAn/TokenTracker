"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  parseChangelog, checkChangelog, releaseBody, compareVersions, promoteHeadings, UNRELEASED,
} = require("../scripts/ops/changelog.cjs");

// The release notes are written once, in CHANGELOG.md: the release page is
// generated from it and the dashboard's What's new page reads it. This pins
// the shape both readers depend on, and the generator that turns a section
// into a GitHub Release body.
//   node --test test/changelog.test.js

const FORK = "https://github.com/LceAn/TokenTracker/releases/tag";
const forkVersion = fs.readFileSync(path.join(__dirname, "..", "FORK_VERSION"), "utf8").trim();

// A small file with everything the rules are about: the unreleased section
// on top, two releases below it in order, a fenced block that must not be
// read as structure.
function fixture() {
  return [
    "# 更新日志 · Changelog",
    "",
    `## [${UNRELEASED}]`,
    "",
    "### 这一版有什么",
    "",
    "#### 修复",
    "",
    "- 修好了一个问题。",
    "",
    "---",
    "",
    "### Changes in this release",
    "",
    "#### Fixed",
    "",
    "- Fixed a problem.",
    "",
    `## [2.1.0] — 2026-11-30 · 上游 v1.5.34`,
    "",
    `发布页 / Release page: ${FORK}/v2.1.0`,
    "",
    "### 这一版有什么",
    "",
    "#### 新增",
    "",
    "- 甲：一个新功能。",
    "- 乙：另一个新功能。",
    "",
    "#### 修复",
    "",
    "- 修好了一个问题。",
    "",
    "### 升级",
    "",
    "- 直接更新即可。",
    "",
    "---",
    "",
    "### Changes in this release",
    "",
    "#### Added",
    "",
    "- A: a new feature.",
    "- B: another new feature.",
    "",
    "#### Fixed",
    "",
    "- Fixed a problem.",
    "",
    "### Upgrading",
    "",
    "- Just update.",
    "",
    `## [2.0.0] — 2026-11-28 · 上游 v1.5.34`,
    "",
    `发布页 / Release page: ${FORK}/v2.0.0`,
    "",
    "### 这一版有什么",
    "",
    "#### 新增",
    "",
    "```sh",
    "## [not an entry]",
    "---",
    "```",
    "",
    "- 丙：一个新功能。",
    "",
    "---",
    "",
    "### Changes in this release",
    "",
    "#### Added",
    "",
    "- C: a new feature.",
    "",
  ].join("\n");
}

test("the repository's CHANGELOG.md is in order", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", "..", "CHANGELOG.md"), "utf8");
  assert.deepEqual(checkChangelog(text, { forkVersion }), []);
});

test("a section is split into its halves, its date, its upstream version and its release page", () => {
  const entries = parseChangelog(fixture());
  assert.deepEqual(entries.map((entry) => entry.version), [UNRELEASED, "2.1.0", "2.0.0"]);
  const release = entries[1];
  assert.equal(release.date, "2026-11-30");
  assert.equal(release.upstream, "v1.5.34");
  assert.equal(release.releaseUrl, `${FORK}/v2.1.0`);
  // The release page line is metadata: it belongs to the section, not to
  // either half.
  assert.match(release.zh, /^### 这一版有什么\n\n#### 新增\n\n- 甲/m);
  assert.doesNotMatch(release.zh, /Release page/);
  assert.match(release.en, /^### Changes in this release\n\n#### Added\n\n- A: a new feature\./m);
  assert.doesNotMatch(release.en, /甲/);
});

test("a fenced code block is never read as a heading or a divider", () => {
  const entries = parseChangelog(fixture());
  // The `## [not an entry]` and `---` inside the fence of 2.0.0 did not
  // start an entry or split the section early.
  assert.equal(entries.length, 3);
  assert.equal(entries[2].divider, entries[2].zh.split("\n").length + 4);
  assert.match(entries[2].zh, /```sh\n## \[not an entry\]\n---\n```/);
  assert.deepEqual(checkChangelog(fixture(), { forkVersion: "2.1.0" }), []);
});

test("versions compare the way the updater compares them", () => {
  assert.equal(compareVersions("2.0.0", "2.1.0") < 0, true);
  assert.equal(compareVersions("2.1.0", "2.1.0"), 0);
  assert.equal(compareVersions("2.1.0", "2.1.1") > 0, false);
  // The fork's old numbering sorts below the fork's own 2.0.0.
  assert.equal(compareVersions("1.5.29-fork.1", "2.0.0") < 0, true);
  assert.equal(compareVersions("1.5.29-fork.1", "1.5.29-fork.2") < 0, true);
  assert.equal(compareVersions("nonsense", "2.0.0"), null);
});

test("check names what is wrong with a section", () => {
  const text = fixture();
  const replace = (from, to) => text.replace(from, to);
  const problems = (changed) => checkChangelog(changed, { forkVersion: "2.1.0" }).join("\n");

  assert.match(problems(replace(`## [${UNRELEASED}]\n`, "")), /first section should be `## \[未发布\]`/);
  assert.match(problems(replace(" — 2026-11-30", "")), /\[2\.1\.0\]: the heading has no date/);
  assert.match(problems(replace(" · 上游 v1.5.34\n\n发布页", "\n\n发布页")), /\[2\.1\.0\]: the heading does not name the upstream version/);
  assert.match(problems(replace(`${FORK}/v2.1.0`, `${FORK}/v2.0.0`)), /\[2\.1\.0\]: the release page line should be/);
  assert.match(problems(`${text}\n## [9.9.9] — 2026-12-01 · 上游 v1.5.34\n\n### 这一版有什么\n\n#### 修复\n\n- x\n\n---\n\n### Changes in this release\n\n#### Fixed\n\n- x\n`), /\[9\.9\.9\]: released, but desktop\/FORK_VERSION is still 2\.1\.0/);
  assert.match(problems(replace("#### 修复", "#### 修复\n\n- 多出来的一条\n\n---")), /exactly one line holding only `---`/);
  assert.match(problems(replace("#### Fixed", "#### Changed")), /the en half lists nothing under/);
  assert.match(problems(replace("#### Fixed\n\n- Fixed a problem.", "#### Improved\n\n- Made it better.")), /name different groups/);
  assert.match(problems(replace("- Fixed a problem.", "- Fixed a problem. {{SIZE}}")), /a \{\{placeholder\}\} is left/);
  assert.match(problems(replace("- Fixed a problem.", "- Fixed a problem. http://example.com")), /a link uses http:\/\//);
  // A section out of order is named by the section that follows it.
  assert.match(problems(replace("## [2.0.0] — 2026-11-28", "## [2.2.0] — 2026-11-28").replace("v2.0.0", "v2.2.0")), /sections must go from newest to oldest/);
});

test("the unreleased section may be empty and is never mistaken for a release", () => {
  const text = `# 更新日志\n\n## [${UNRELEASED}]\n\n## [2.1.0] — 2026-11-30 · 上游 v1.5.34\n\n发布页 / Release page: ${FORK}/v2.1.0\n\n### 这一版有什么\n\n#### 修复\n\n- x\n\n---\n\n### Changes in this release\n\n#### Fixed\n\n- x\n`;
  assert.deepEqual(checkChangelog(text, { forkVersion: "2.1.0" }), []);
  assert.equal(parseChangelog(text)[0].empty, true);
});

test("a section becomes a release body: sections move up a level, downloads and credit are added", () => {
  const release = parseChangelog(fixture())[1];
  const body = releaseBody(release);
  const lines = body.split("\n");
  assert.equal(lines[0], "> **中英双语，中文在前，英文见分割线之后。**");
  assert.match(body, /\*\*2\.1\.0\*\* 基于上游 v1\.5\.34。/);
  // H3 and H4 in the file are H2 and H3 on the release page.
  assert.match(body, /^## 这一版有什么$/m);
  assert.match(body, /^### 新增$/m);
  assert.doesNotMatch(body, /^#### /m);
  // One divider, between the halves; each half ends in its own downloads
  // and credit, with the sizes left for whatever uploads the files.
  assert.equal(lines.filter((line) => line === "---").length, 1);
  const dividerAt = body.indexOf("\n---\n");
  assert.match(body, /## 下载\n\n\| 文件 \| 用途 \|[\s\S]*\{\{DMG_MB\}\}[\s\S]*`TokenTracker-server-2\.1\.0\.zip`/);
  assert.match(body, /## Download\n\n\| File \| Use \|[\s\S]*\{\{RPM_MB\}\}/);
  // Each half ends in its own downloads and credit, both before the divider
  // on the Chinese side and both after it on the English side.
  assert.ok(body.indexOf("## 致谢与许可") < dividerAt);
  assert.ok(body.indexOf("## 下载") < dividerAt);
  assert.ok(body.indexOf("## Thanks and license") > dividerAt);
  assert.ok(body.indexOf("## Download") > dividerAt);
});

test("headings move up a level outside fenced code only", () => {
  const text = "#### 新增\n\n- a\n\n```sh\n## stays\n### stays too\n```\n\n### 这一版有什么";
  assert.equal(promoteHeadings(text), "### 新增\n\n- a\n\n```sh\n## stays\n### stays too\n```\n\n## 这一版有什么");
});

test("the command line gates a release build on a dated section", () => {
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "..", "scripts", "ops", "changelog.cjs"), ...args], { encoding: "utf8" });
  const latest = parseChangelog(fs.readFileSync(path.join(__dirname, "..", "..", "CHANGELOG.md"), "utf8")).find((entry) => entry.date);
  const dated = run("released", latest.version);
  assert.equal(dated.status, 0, dated.stderr);
  const pending = run("released", UNRELEASED);
  assert.equal(pending.status, 1);
  assert.match(pending.stderr, /rename `## \[未发布\]` to/);
  const preview = run("release-body", UNRELEASED);
  assert.equal(preview.status, 1, "the unreleased section is not a release");
  const check = run("check");
  assert.equal(check.status, 0, check.stderr);
});
