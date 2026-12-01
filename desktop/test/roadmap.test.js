"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { compareVersions } = require("../scripts/ops/changelog.cjs");

// ROADMAP.md is what users read to see what the next version will hold; the
// app's About page reads the same file. This pins the little structure that
// relies on: two halves that say the same thing, a fixed set of states, and
// a next version that is not behind the one the tree carries.
//   node --test test/roadmap.test.js

const text = fs.readFileSync(path.join(__dirname, "..", "..", "ROADMAP.md"), "utf8").replace(/\r\n/g, "\n");
const forkVersion = fs.readFileSync(path.join(__dirname, "..", "FORK_VERSION"), "utf8").trim();

// The title and the navigation line come first, then the Chinese half, the
// divider, and the English half.
const parts = text.split("\n---\n");
const zh = (parts[0] || "").slice(text.indexOf("## 中文"));
const en = parts[1] || "";

// The rows of every Markdown table in a piece of text, as cells.
function tables(section) {
  const rows = [];
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    rows.push(cells);
  }
  return rows;
}

// The text from one heading up to the next heading of the same or a higher level.
function sectionOf(source, heading) {
  const start = source.indexOf(heading);
  assert.ok(start >= 0, `ROADMAP.md has no "${heading}"`);
  const level = heading.match(/^#+/)[0].length;
  const rest = source.slice(start + heading.length);
  const next = new RegExp(`\\n#{1,${level}} `).exec(rest);
  return rest.slice(0, next ? next.index : rest.length);
}

const STATES = { zh: ["计划中", "进行中", "已完成，等发布"], en: ["Planned", "In progress", "Done, waiting for release"] };

test("the roadmap is bilingual, Chinese first, with one divider between the halves", () => {
  assert.match(text, /^## 中文$/m);
  assert.match(text, /^## English$/m);
  assert.ok(text.indexOf("## 中文") < text.indexOf("## English"));
  assert.equal(parts.length, 2, "exactly one line holding only --- separates the two halves");
  assert.doesNotMatch(text, /\{\{/);
});

test("it names the version the tree carries, and a next version that is not behind it", () => {
  const current = sectionOf(zh, "### 现在的版本");
  assert.ok(current.includes(forkVersion), `"现在的版本" should name ${forkVersion}`);
  const nextZh = /^### 下一个版本：(\S+)/m.exec(zh);
  const nextEn = /^### Next version: (\S+)/m.exec(en);
  assert.ok(nextZh && nextEn, "both halves name the next version in a heading");
  assert.equal(nextZh[1], nextEn[1], "both halves name the same next version");
  const order = compareVersions(nextZh[1], forkVersion);
  assert.ok(order !== null && order >= 0, `the next version (${nextZh[1]}) is behind desktop/FORK_VERSION (${forkVersion})`);
});

test("every planned item has one of the three states, and both halves list the same items", () => {
  const nextZh = sectionOf(zh, "### 下一个版本：");
  const nextEn = sectionOf(en, "### Next version: ");
  for (const [language, section] of [["zh", nextZh], ["en", nextEn]]) {
    const rows = tables(section).filter((cells) => cells.length === 5);
    assert.ok(rows.length >= 2, `${language}: the next version has a table of planned items`);
    const [header, ...items] = rows;
    const stateColumn = header.findIndex((cell) => (language === "zh" ? cell === "状态" : cell === "State"));
    assert.ok(stateColumn >= 0, `${language}: the table has a state column`);
    for (const item of items) {
      assert.ok(STATES[language].includes(item[stateColumn]), `${language}: "${item[stateColumn]}" is not one of ${STATES[language].join(" / ")}`);
    }
  }
  const count = (section) => tables(section).filter((cells) => cells.length === 5).length;
  assert.equal(count(nextZh), count(nextEn), "the two halves list the same number of planned items");
});

test("its links lead to this fork, to upstream, or to files in the repository", () => {
  const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]).filter((href) => !href.startsWith("#"));
  for (const href of links) {
    if (/^https:\/\//.test(href)) {
      assert.ok(
        href.startsWith("https://github.com/LceAn/TokenTracker/") || href.startsWith("https://github.com/xiufengsun/TokenTracker/"),
        `${href} is neither this fork nor upstream`,
      );
      continue;
    }
    assert.ok(fs.existsSync(path.join(__dirname, "..", "..", href.split("#")[0])), `${href} does not exist`);
  }
});
