import { describe, expect, it } from "vitest";
import { classifyItem, summarizeRelease, summaryCount, summarySections } from "./release-summary";

const labelled = [
  "## 更新要点",
  "",
  "### 新增",
  "",
  "- 设置里可以切换云端后端",
  "- 更新说明按新增、改进、修复分组",
  "",
  "### 修复",
  "",
  "- Windows 上最大化时仪表盘被任务栏挡住",
  "",
];

const plain = [
  "## What's changed",
  "",
  "- Add a server picker to the cloud card",
  "- Fix the heatmap losing its last row",
  "- Keep the last check time readable",
  "",
  "## Downloads",
  "",
  "- TokenTracker-Setup.exe",
  "",
];

describe("summarizeRelease", () => {
  it("takes the groups a note labels itself", () => {
    const summary = summarizeRelease(labelled.join("\n"));
    expect(summary.labelled).toBe(true);
    expect(summary.groups.added).toEqual(["设置里可以切换云端后端", "更新说明按新增、改进、修复分组"]);
    expect(summary.groups.fixed).toEqual(["Windows 上最大化时仪表盘被任务栏挡住"]);
    expect(summary.groups.improved).toEqual([]);
    expect(summaryCount(summary, "added")).toBe(2);
  });

  it("classifies plain bullets by what they say", () => {
    const summary = summarizeRelease(plain.join("\n"));
    expect(summary.labelled).toBe(false);
    expect(summary.groups.added).toEqual(["Add a server picker to the cloud card"]);
    expect(summary.groups.fixed).toEqual(["Fix the heatmap losing its last row"]);
    expect(summary.groups.improved).toEqual(["Keep the last check time readable"]);
  });

  it("stays inside the section that introduces the changes", () => {
    const summary = summarizeRelease(plain.join("\n"));
    const items = summarySections(summary).flatMap((section) => section.items);
    expect(items.join(" ")).not.toContain("TokenTracker-Setup.exe");
  });

  it("says nothing when the note has no items", () => {
    const summary = summarizeRelease("Just a paragraph about the release.\n");
    expect(summary.hasSummary).toBe(false);
    expect(summarySections(summary)).toEqual([]);
  });

  it("keeps inline markup out of the text", () => {
    const summary = summarizeRelease("### 新增\n\n- 支持 **Windows** 与 `macOS`\n");
    expect(summary.groups.added).toEqual(["支持 Windows 与 macOS"]);
  });

  it("classifies a single line the way a reader would", () => {
    expect(classifyItem("修复登录后不刷新的问题")).toBe("fixed");
    expect(classifyItem("新增自建服务器入口")).toBe("added");
    expect(classifyItem("让列表加载更快")).toBe("improved");
  });

  it("reads a prose note by the sections it writes, not by every bullet in it", () => {
    // The shape of a hand-written release: a section that says what the
    // version brings, a downloads section and an upgrade section. Only the
    // first one holds changes, and the sentence above a list names its group.
    const note = [
      "## 这个版本带什么",
      "",
      "**上游的更新**，主要包括：",
      "",
      "- 升级时保留历史计数。",
      "- Windows：最大化时仪表盘不再被任务栏挡住。",
      "",
      "**本分支自己的功能**：",
      "",
      "- 在设置里切换云端后端。",
      "- 设置里的「关于」页面。",
      "",
      "## 下载",
      "",
      "- `TokenTracker-Setup.exe`",
      "",
      "## 升级",
      "",
      "- 从上一个版本升级：直接运行安装包。",
      "",
    ].join("\n");
    const summary = summarizeRelease(note);
    expect(summary.groups.added).toEqual(["在设置里切换云端后端。", "设置里的「关于」页面。"]);
    expect(summary.groups.fixed).toEqual(["Windows：最大化时仪表盘不再被任务栏挡住。"]);
    expect(summary.groups.improved).toEqual(["升级时保留历史计数。"]);
    const shown = summarySections(summary).flatMap((section) => section.items).join(" ");
    expect(shown).not.toContain("Setup.exe");
    expect(shown).not.toContain("直接运行安装包");
  });

  it("orders the sections as added, improved, fixed", () => {
    const summary = summarizeRelease(
      ["## 更新要点", "", "### 修复", "- 修一处", "", "### 新增", "- 加一处", ""].join("\n"),
    );
    expect(summarySections(summary).map((section) => section.id)).toEqual(["added", "fixed"]);
  });
});
