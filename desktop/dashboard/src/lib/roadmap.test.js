import { describe, expect, it, vi } from "vitest";
import { roadmap, roadmapSections, resolveLinks, splitRoadmap } from "./roadmap.js";

vi.mock("./copy", () => ({ copy: (key) => key, getCopyLocale: () => "zh-CN" }));
vi.mock("./release-repo", () => ({ REPO_URL: "https://github.com/example/fork" }));

const FILE = [
  "# 路线图 · Roadmap",
  "",
  "[中文](#中文) · [English](#english)",
  "",
  "## 中文",
  "",
  "### 现在的版本",
  "",
  "2.1.1，还没有发布。",
  "",
  "### 下一个版本：2.1.1",
  "",
  "这一版把界面收拾一遍。",
  "",
  "| 项目 | 用户会看到什么 | 规模 | 状态 | 相关 |",
  "| --- | --- | --- | --- | --- |",
  "| 界面整理 | 设置页分组 | 中 | 已完成，等发布 | — |",
  "",
  "#### 等外部条件",
  "",
  "| 项目 | 卡在哪里 | 相关 |",
  "| --- | --- | --- |",
  "| 同步到官方云 | 等官方云 | #1119 |",
  "",
  "### 之后的想法",
  "",
  "- macOS 和 Linux 的更新渠道。",
  "",
  "### 怎么参与",
  "",
  "- 在 issue 里说一声。",
  "",
  "---",
  "",
  "## English",
  "",
  "### Current version",
  "",
  "2.1.1, not released yet.",
  "",
  "### Next version: 2.1.1",
  "",
  "This version tidies the interface.",
  "",
  "| Item | What you will see | Size | State | Related |",
  "| --- | --- | --- | --- | --- |",
  "| A tidier interface | Settings groups | M | Done, waiting for release | — |",
  "",
  "#### Waiting on something else",
  "",
  "| Item | What it waits for | Related |",
  "| --- | --- | --- |",
  "| Sync to the official cloud | The official cloud | #1119 |",
  "",
  "### Later",
  "",
  "- An update channel on macOS and Linux.",
  "",
  "### How to take part",
  "",
  "- Say so in an issue.",
].join("\n");

describe("splitRoadmap", () => {
  it("gives the two halves, the Chinese one from its heading", () => {
    const { zh, en } = splitRoadmap(FILE);
    expect(zh.startsWith("## 中文")).toBe(true);
    expect(zh).not.toContain("## English");
    expect(zh).not.toContain("A tidier interface");
    expect(en.startsWith("## English")).toBe(true);
    expect(en).not.toContain("界面整理");
  });

  it("keeps a file with no divider as Chinese only", () => {
    expect(splitRoadmap("## 中文\n\n- 只有中文。")).toEqual({ zh: "## 中文\n\n- 只有中文。", en: "" });
  });
});

describe("roadmapSections", () => {
  it("gives the next version with its plan up to the next section, in the reader's language", () => {
    const zh = roadmapSections(FILE, "zh-TW");
    expect(zh.version).toBe("2.1.1");
    expect(zh.body).toContain("| 界面整理 | 设置页分组 | 中 | 已完成，等发布 | — |");
    expect(zh.body).toContain("#### 等外部条件");
    expect(zh.body).not.toContain("怎么参与");
    expect(zh.body).not.toContain("2.1.1"); // the version is the heading's, not the body's
    expect(zh.later).toBe("- macOS 和 Linux 的更新渠道。");

    const en = roadmapSections(FILE, "en");
    expect(en.version).toBe("2.1.1");
    expect(en.body).toContain("| A tidier interface | Settings groups | M | Done, waiting for release | — |");
    expect(en.later).toBe("- An update channel on macOS and Linux.");
  });

  it("has no later section to give when the file has none", () => {
    const noLater = FILE.replace("### 之后的想法\n\n- macOS 和 Linux 的更新渠道。\n\n", "");
    expect(roadmapSections(noLater, "zh").later).toBeNull();
  });

  it("says so when the file has no next version", () => {
    expect(roadmapSections("# 路线图\n", "zh")).toBeNull();
    expect(roadmapSections("", "en")).toBeNull();
  });
});

describe("resolveLinks", () => {
  it("leads a file's relative links to that file on GitHub, and keeps web addresses as they are", () => {
    const repo = "https://github.com/example/fork";
    expect(resolveLinks("见 [更新日志](CHANGELOG.md) 和 [指南](server/README.md)。", repo))
      .toBe(`见 [更新日志](${repo}/blob/main/CHANGELOG.md) 和 [指南](${repo}/blob/main/server/README.md)。`);
    expect(resolveLinks("[上游](https://github.com/xiufengsun/TokenTracker/pull/1084)", repo))
      .toBe("[上游](https://github.com/xiufengsun/TokenTracker/pull/1084)");
  });

  it("keeps the words of a link within the page, which has no page to be within", () => {
    expect(resolveLinks("[中文](#中文)", "https://github.com/example/fork")).toBe("中文");
    expect(resolveLinks("", "https://github.com/example/fork")).toBe("");
  });
});

describe("the roadmap the build carries", () => {
  it("has a next version with a plan and ideas after it, in both languages", () => {
    for (const locale of ["zh-CN", "en"]) {
      const plan = roadmap(locale);
      expect(plan, locale).not.toBeNull();
      expect(plan.version, locale).toMatch(/^\d+\.\d+\.\d+$/);
      expect(plan.body, locale).toContain("|");
      expect(plan.later, locale).toBeTruthy();
    }
  });
});
