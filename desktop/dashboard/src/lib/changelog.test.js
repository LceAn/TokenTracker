import { describe, expect, it, vi } from "vitest";
import {
  changelogRelease, changelogReleases, mergeReleases, notesOf, parseChangelog, releasesSince,
} from "./changelog.js";
import { summarizeRelease } from "./release-summary.js";
import { splitReleaseNotes } from "./release-notes.js";
import { compareReleaseVersions } from "./release-version.js";

vi.mock("./copy", () => ({ copy: (key) => key, getCopyLocale: () => "en" }));

// The changelog that ships with the build, read as releases.
const PAGE = "https://github.com/LceAn/TokenTracker/releases/tag";
const UNRELEASED = "未发布";
const section = (version, zhGroups, enGroups, { date = "2026-11-30", upstream = "v1.5.34" } = {}) => {
  const groups = (language, names) => names.map(([name, item]) => `#### ${name}\n\n- ${item}\n`).join("\n");
  return [
    `## [${version}]${date ? ` — ${date}` : ""}${upstream ? ` · 上游 ${upstream}` : ""}`,
    "",
    version === UNRELEASED ? "" : `发布页 / Release page: ${PAGE}/v${version}`,
    "",
    "### 这一版有什么",
    "",
    groups("zh", zhGroups),
    "",
    "### 升级",
    "",
    "- 直接更新即可。",
    "",
    "---",
    "",
    "### Changes in this release",
    "",
    groups("en", enGroups),
    "",
    "### Upgrading",
    "",
    "- Just update.",
    "",
  ].filter((line, index, all) => line !== "" || index === 0 || all[index - 1] !== "").join("\n");
};

describe("parseChangelog", () => {
  it("turns each dated section into a release with both halves around their divider", () => {
    const text = [
      "# 更新日志",
      `## [${UNRELEASED}]`,
      "### 这一版有什么",
      "#### 修复",
      "- 还没发布的修复。",
      "---",
      "### Changes in this release",
      "#### Fixed",
      "- Not released yet.",
      section("2.1.0", [["新增", "一个新功能。"]], [["Added", "A new feature."]]),
      section("2.0.0", [["修复", "一个修复。"]], [["Fixed", "A fix."]], { date: "2026-11-28" }),
    ].join("\n\n");
    const entries = parseChangelog(text);
    // The unreleased section describes no release yet, so it is left out.
    expect(entries.map((entry) => entry.version)).toEqual(["2.1.0", "2.0.0"]);
    expect(entries[0]).toMatchObject({ date: "2026-11-30", upstream: "v1.5.34", releaseUrl: `${PAGE}/v2.1.0` });
    expect(entries[0].body).toMatch(/^### 这一版有什么\n\n#### 新增\n\n- 一个新功能。[\s\S]*\n---\n\n### Changes in this release/m);
    expect(entries[0].body).not.toContain("Release page");
  });

  it("reads a release as GitHub would send it, with the tag the repository uses", () => {
    const [entry] = parseChangelog(section("1.5.29-fork.1", [["新增", "x"]], [["Added", "x"]]));
    expect(changelogRelease(entry)).toMatchObject({
      tag: "v1.5.29-fork.1", publishedAt: "2026-11-30T00:00:00Z", htmlUrl: `${PAGE}/v1.5.29-fork.1`, prerelease: false, draft: false, source: "changelog",
    });
  });

  it("leaves out a section that is not a version or has no divider", () => {
    const broken = [
      "## [soon] — 2026-11-30 · 上游 v1.5.34",
      "### 这一版有什么", "#### 修复", "- x", "---", "### Changes in this release", "#### Fixed", "- x",
      "## [2.0.0] — 2026-11-28 · 上游 v1.5.34",
      "### 这一版有什么", "#### 修复", "- 只有中文。",
    ].join("\n\n");
    expect(parseChangelog(broken)).toEqual([]);
  });
});

describe("the changelog the build carries", () => {
  it("holds the fork's releases, newest first, each with notes in both languages", () => {
    const releases = changelogReleases();
    // The list grows with every release, so what is pinned is its order and
    // its end: the fork's first two releases stay the oldest ones in it.
    const tags = releases.map((release) => release.tag);
    expect(tags.slice(-2)).toEqual(["v2.0.0", "v1.5.29-fork.1"]);
    expect(tags).not.toContain(`v${UNRELEASED}`);
    for (let index = 1; index < tags.length; index += 1) {
      expect(compareReleaseVersions(tags[index - 1], tags[index]), `${tags[index - 1]} is newer than ${tags[index]}`).toBeGreaterThan(0);
    }
    for (const release of releases) {
      expect(release.htmlUrl).toBe(`${PAGE}/${release.tag}`);
      expect(splitReleaseNotes(release.body, "zh")).toContain("这一版有什么");
      expect(splitReleaseNotes(release.body, "en")).toContain("Changes in this release");
    }
  });

  // What the What's new page relies on: every release's notes fall into the
  // three groups by their own headings, in both halves.
  it.each(changelogReleases().map((release) => [release.tag, release]))("%s summarizes into named groups in both languages", (_tag, release) => {
    for (const locale of ["zh", "en"]) {
      const summary = summarizeRelease(notesOf(release, locale));
      expect(summary.labelled, locale).toBe(true);
      expect(summary.hasSummary, locale).toBe(true);
    }
  });
});

describe("mergeReleases", () => {
  const live = (tag, body) => ({ tag, name: tag, publishedAt: "2026-11-01T00:00:00Z", htmlUrl: `${PAGE}/${tag}`, body, prerelease: false, draft: false });
  const [entry] = parseChangelog(section("2.1.0", [["新增", "一个新功能。"]], [["Added", "A new feature."]]));
  const fromBuild = changelogRelease(entry);

  it("prefers the changelog's notes where both have a version, and keeps what GitHub knows of it", () => {
    const [merged] = mergeReleases([fromBuild], [live("v2.1.0", "Notes of v2.1.0")]);
    expect(merged.body).toBe(fromBuild.body);
    expect(merged).toMatchObject({ publishedAt: "2026-11-01T00:00:00Z", htmlUrl: `${PAGE}/v2.1.0`, source: "changelog" });
  });

  it("lists a version only GitHub knows, and one only the build knows, newest first", () => {
    const tags = mergeReleases([fromBuild, changelogRelease({ version: "1.5.29-fork.1", body: "a\n\n---\n\nb" })], [live("v2.1.1", "newer")]).map((release) => release.tag);
    expect(tags).toEqual(["v2.1.1", "v2.1.0", "v1.5.29-fork.1"]);
  });

  it("says nothing when neither source does", () => {
    expect(mergeReleases([], [])).toEqual([]);
    expect(mergeReleases(null, undefined)).toEqual([]);
  });
});

describe("releasesSince", () => {
  const releases = ["v2.1.0", "v2.0.2", "v2.0.1", "v2.0.0", "v1.5.29-fork.1"].map((tag) => ({ tag, draft: false, prerelease: false }));

  it("is every published release newer than the version running", () => {
    expect(releasesSince(releases, "2.0.0").map((release) => release.tag)).toEqual(["v2.1.0", "v2.0.2", "v2.0.1"]);
    expect(releasesSince(releases, "v2.1.0")).toEqual([]);
    expect(releasesSince(releases, "")).toEqual([]);
  });

  it("passes over pre-releases and drafts", () => {
    const list = [{ tag: "v2.2.0-beta", prerelease: true }, { tag: "v2.1.5", draft: true }, { tag: "v2.1.1" }];
    expect(releasesSince(list, "2.1.0").map((release) => release.tag)).toEqual(["v2.1.1"]);
  });
});

describe("notesOf", () => {
  it("gives the half the reader's language asks for, and nothing for a release without notes", () => {
    expect(notesOf({ body: "中文\n\n---\n\nEnglish" }, "zh-CN")).toBe("中文");
    expect(notesOf({ body: "中文\n\n---\n\nEnglish" }, "en")).toBe("English");
    expect(notesOf({ body: "" }, "en")).toBe("");
    expect(notesOf(null, "en")).toBe("");
  });
});
