import { describe, expect, it } from "vitest";
import { parseInline, parseReleaseNotes, safeHref, splitReleaseNotes } from "./release-notes";

// What a run of inline nodes spells, with links shown as [text](href).
function spelled(nodes) {
  return nodes
    .map((node) => {
      if (node.type === "text" || node.type === "code") return node.text;
      if (node.type === "link") return `[${spelled(node.children)}](${node.href})`;
      return spelled(node.children);
    })
    .join("");
}

const text = (value) => ({ type: "text", text: value });
const strong = (value) => ({ type: "strong", children: [text(value)] });
const em = (value) => ({ type: "em", children: [text(value)] });
const code = (value) => ({ type: "code", text: value });
const link = (label, href) => ({ type: "link", href, children: [text(label)] });

describe("safeHref", () => {
  it("keeps the addresses a browser may follow", () => {
    expect(safeHref("https://github.com/LceAn/TokenTracker/releases")).toBe("https://github.com/LceAn/TokenTracker/releases");
    expect(safeHref("http://example.com/a?b=1")).toBe("http://example.com/a?b=1");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(safeHref("  HTTPS://example.com  ")).toBe("HTTPS://example.com");
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,hi",
    "vbscript:msgbox",
    "//example.com",
    "/releases",
    "#top",
    "github.com/LceAn/TokenTracker",
    "",
    "   ",
    null,
    undefined,
  ])("refuses %j", (href) => {
    expect(safeHref(href)).toBeNull();
  });
});

describe("parseInline", () => {
  it("keeps plain text and folds runs of whitespace", () => {
    expect(parseInline("  Fixed a bug\nwith   limits.  ")).toEqual([text("Fixed a bug with limits.")]);
    expect(parseInline("")).toEqual([]);
    expect(parseInline(undefined)).toEqual([]);
  });

  it("marks code, bold and italics", () => {
    expect(parseInline("run `tokentracker sync` now")).toEqual([text("run "), code("tokentracker sync"), text(" now")]);
    expect(parseInline("a **bold** and __also__ word")).toEqual([text("a "), strong("bold"), text(" and "), strong("also"), text(" word")]);
    expect(parseInline("*careful* and _too_")).toEqual([em("careful"), text(" and "), em("too")]);
  });

  it("nests the way the delimiters open", () => {
    // Code keeps its own look inside bold text; the bold runs on either side.
    expect(parseInline("**a `b` c**")).toEqual([
      { type: "strong", children: [text("a ")] },
      code("b"),
      { type: "strong", children: [text(" c")] },
    ]);
    // Italic inside bold is both; the bold text around it is spelled as its
    // own run, which reads the same.
    expect(parseInline("**bold *and italic***")).toEqual([
      strong("bold "),
      { type: "strong", children: [{ type: "em", children: [text("and italic")] }] },
    ]);
  });

  it("makes links of the Markdown kind and of bare addresses", () => {
    expect(parseInline("see [the notes](https://example.com/a) here")).toEqual([text("see "), link("the notes", "https://example.com/a"), text(" here")]);
    expect(parseInline('[the notes](https://example.com/a "a title")')).toEqual([link("the notes", "https://example.com/a")]);
    expect(parseInline("at https://example.com/x now")).toEqual([text("at "), link("https://example.com/x", "https://example.com/x"), text(" now")]);
  });

  it("leaves the sentence's punctuation out of a bare address", () => {
    expect(parseInline("see https://example.com/x.")).toEqual([text("see "), link("https://example.com/x", "https://example.com/x"), text(".")]);
    expect(parseInline("(see https://example.com/a) and https://example.com/c, ok")).toEqual([
      text("(see "),
      link("https://example.com/a", "https://example.com/a"),
      text(") and "),
      link("https://example.com/c", "https://example.com/c"),
      text(", ok"),
    ]);
  });

  it("leaves a link it may not follow as the characters it was written with", () => {
    expect(parseInline("[click](javascript:alert(1))")).toEqual([text("[click](javascript:alert(1))")]);
    expect(parseInline("[click](javascript:alert(1)) and more")).toEqual([text("[click](javascript:alert(1)) and more")]);
  });

  it("leaves a delimiter that never closes, and reads a backslash escape", () => {
    expect(parseInline("2 * 3 ** 4")).toEqual([text("2 * 3 ** 4")]);
    expect(parseInline("a *b")).toEqual([text("a *b")]);
    expect(parseInline("\\*not italic\\*")).toEqual([text("*not italic*")]);
    expect(parseInline("a \\`b\\` c")).toEqual([text("a `b` c")]);
  });

  it("spells the source back when nothing was styled", () => {
    const plain = "Fixed the Cursor card (#1128) and T3 Code quotas.";
    expect(spelled(parseInline(plain))).toBe(plain);
  });
});

describe("parseReleaseNotes", () => {
  const NOTES = [
    "# TokenTracker 2.1.0",
    "",
    "> 中文在前，English after the rule.",
    "",
    "## 新功能",
    "新增 **更新弹窗**，见 [发布页](https://github.com/LceAn/TokenTracker/releases)。",
    "",
    "- 第一项",
    "- 第二项 `tokentracker sync`",
    "  接着说",
    "",
    "1. 先做这个",
    "2. 再做那个",
    "",
    "| 项目 | 状态 |",
    "| :--- | ---: |",
    "| 更新弹窗 | 已完成 |",
    "| 功能介绍 | 计划中 |",
    "",
    "```bash",
    "tokentracker sync",
    "```",
    "",
    "> 引用一句话",
    "> 第二行",
    "",
    "---",
    "",
    "## English",
    "Fixed.",
  ].join("\n");

  it("reads headings, paragraphs, lists, tables, code, quotes and rules", () => {
    expect(parseReleaseNotes(NOTES)).toEqual([
      { type: "heading", level: 1, inline: [text("TokenTracker 2.1.0")] },
      { type: "quote", blocks: [{ type: "paragraph", inline: [text("中文在前，English after the rule.")] }] },
      { type: "heading", level: 2, inline: [text("新功能")] },
      { type: "paragraph", inline: [text("新增 "), strong("更新弹窗"), text("，见 "), link("发布页", "https://github.com/LceAn/TokenTracker/releases"), text("。")] },
      {
        type: "list",
        ordered: false,
        items: [
          { inline: [text("第一项")], children: [] },
          { inline: [text("第二项 "), code("tokentracker sync"), text(" 接着说")], children: [] },
        ],
      },
      {
        type: "list",
        ordered: true,
        items: [{ inline: [text("先做这个")], children: [] }, { inline: [text("再做那个")], children: [] }],
      },
      {
        type: "table",
        header: [
          { inline: [text("项目")], align: "left" },
          { inline: [text("状态")], align: "right" },
        ],
        rows: [
          [[text("更新弹窗")], [text("已完成")]],
          [[text("功能介绍")], [text("计划中")]],
        ],
      },
      { type: "code", lang: "bash", text: "tokentracker sync" },
      { type: "quote", blocks: [{ type: "paragraph", inline: [text("引用一句话 第二行")] }] },
      { type: "hr" },
      { type: "heading", level: 2, inline: [text("English")] },
      { type: "paragraph", inline: [text("Fixed.")] },
    ]);
  });

  it("joins the lines of a paragraph and ends it at the next construct", () => {
    expect(parseReleaseNotes("First line\nsecond line\nthird line\n- an item\nafter the list")).toEqual([
      { type: "paragraph", inline: [text("First line second line third line")] },
      { type: "list", ordered: false, items: [{ inline: [text("an item")], children: [] }] },
      { type: "paragraph", inline: [text("after the list")] },
    ]);
  });

  it("reads a fence that is never closed, and one made of tildes", () => {
    expect(parseReleaseNotes("~~~js\nconst a = 1;\n~~~\n\n```\nopen ended")).toEqual([
      { type: "code", lang: "js", text: "const a = 1;" },
      { type: "code", lang: "", text: "open ended" },
    ]);
    expect(parseReleaseNotes("````\n```\nstill inside\n````")).toEqual([{ type: "code", lang: "", text: "```\nstill inside" }]);
  });

  it("reads Windows line endings and notes of every length", () => {
    expect(parseReleaseNotes("## A\r\n\r\ntext\r\n")).toEqual([
      { type: "heading", level: 2, inline: [text("A")] },
      { type: "paragraph", inline: [text("text")] },
    ]);
    expect(parseReleaseNotes("")).toEqual([]);
    expect(parseReleaseNotes("  \n\n")).toEqual([]);
    expect(parseReleaseNotes(undefined)).toEqual([]);
    expect(parseReleaseNotes("###### deep").map((block) => block.level)).toEqual([6]);
  });

  it("never makes elements of its own from a body", () => {
    expect(parseReleaseNotes('<img src=x onerror="alert(1)">\n\n<script>alert(2)</script>\n\n[go](javascript:alert(3))')).toEqual([
      { type: "paragraph", inline: [text('<img src=x onerror="alert(1)">')] },
      { type: "paragraph", inline: [text("<script>alert(2)</script>")] },
      { type: "paragraph", inline: [text("[go](javascript:alert(3))")] },
    ]);
  });

  it("keeps a pipe inside a table cell, and a row shorter than its header", () => {
    expect(parseReleaseNotes("| a | b |\n| --- | --- |\n| x \\| y |")).toEqual([
      {
        type: "table",
        header: [{ inline: [text("a")], align: null }, { inline: [text("b")], align: null }],
        rows: [[[text("x | y")]]],
      },
    ]);
  });
});

// The fork's v2.0.0 notes, trimmed: the shape every release of this fork has
// — a quotation saying which language comes first, Chinese, a rule, English.
const V200 = [
  "> **Bilingual post: Chinese first, English below the divider.**",
  "",
  "## 为什么是 2.0.0",
  "",
  "从这个版本起，本分支自己给版本编号。",
  "",
  "## 下载",
  "",
  "| 文件 | 用途 |",
  "| --- | --- |",
  "| `TokenTracker-Setup.exe` | Windows 安装包，不需要管理员权限 |",
  "| `TokenTrackerBar.dmg` | macOS 安装包（67.4 MB） |",
  "| `SHA256SUMS` | 上面所有文件的 SHA-256 |",
  "",
  "## 升级",
  "",
  "- **从 v1.5.29-fork.1**：右键托盘图标，选择“检查更新”。",
  "",
  "---",
  "",
  "**2.0.0** is the first release this fork numbers itself. The previous release was [v1.5.29-fork.1](https://github.com/LceAn/TokenTracker/releases/tag/v1.5.29-fork.1).",
  "",
  "## What is in it",
  "",
  "**The fork's own additions**:",
  "",
  "- Switch the cloud backend in Settings (official ⇄ self-hosted), with a connection test.",
  "- A [server deployment guide](https://github.com/LceAn/TokenTracker/blob/main/server/README.en.md).",
  "",
  "All three platforms are built from the same source (this tag), including switching the cloud backend under Settings → Cloud.",
  "",
  "**Opening it on macOS the first time.** If macOS says the app is damaged, run `xattr -cr /Applications/TokenTracker.app` in Terminal and open it again. See https://github.com/LceAn/TokenTracker/releases/tag/v2.0.0.",
  "",
  "## Upgrading",
  "",
  "- **From v1.5.29-fork.1**: right-click the tray icon and choose \"Check for updates\"; it offers \"Update to 2.0.0\".",
  "",
  "This fork is built on [TokenTracker](https://github.com/xiufengsun/TokenTracker) by [@xiufengsun](https://github.com/xiufengsun). MIT License.",
].join("\n");

describe("splitReleaseNotes", () => {
  const BILINGUAL = [
    "> 中文在前 / English below",
    "",
    "## 中文标题",
    "中文内容",
    "",
    "---",
    "",
    "## English title",
    "English body",
    "",
    "---",
    "",
    "## More",
  ].join("\n");

  it.each(["zh", "zh-TW", "zh-CN"])("gives Chinese readers the first half (%s)", (locale) => {
    expect(splitReleaseNotes(BILINGUAL, locale)).toBe("## 中文标题\n中文内容");
  });

  it.each(["en", "ja", "ko", "de", "", undefined])("gives everyone else what follows the rule (%s)", (locale) => {
    // The blank line before each rule stays, so a third part keeps its spacing.
    expect(splitReleaseNotes(BILINGUAL, locale)).toBe(["## English title", "English body", "", "", "---", "", "## More"].join("\n"));
  });

  it("drops the note that says which half is which", () => {
    expect(splitReleaseNotes(BILINGUAL, "zh")).not.toContain("English below");
    expect(splitReleaseNotes(BILINGUAL, "en")).not.toContain("English below");
    expect(splitReleaseNotes("> 中文 / English\n> 第二行\n\n---\n\n中文", "en")).toBe("中文");
    // A first half that was only that note has nothing left to show.
    expect(splitReleaseNotes("> 中文 / English\n> 第二行\n\n---\n\n中文", "zh")).toBe("");
  });

  it("returns a note written in one language as it is", () => {
    expect(splitReleaseNotes("## Only one\n\n> quoted", "en")).toBe("## Only one\n\n> quoted");
    expect(splitReleaseNotes("## Only one", "zh")).toBe("## Only one");
  });

  it("reads Windows line endings and a rule with room around it", () => {
    expect(splitReleaseNotes("中文\r\n\r\n---  \r\n\r\nEnglish\r\n", "en")).toBe("English");
    expect(splitReleaseNotes("中文\r\n\r\n---  \r\n\r\nEnglish\r\n", "zh")).toBe("中文");
  });

  it("has nothing to show for nothing", () => {
    expect(splitReleaseNotes("", "en")).toBe("");
    expect(splitReleaseNotes("   \n", "zh")).toBe("");
    expect(splitReleaseNotes(null, "en")).toBe("");
  });

  it("reads each half of the v2.0.0 notes into the blocks it is written in", () => {
    const english = parseReleaseNotes(splitReleaseNotes(V200, "en"));
    expect(english.map((block) => block.type)).toEqual([
      "paragraph",
      "heading",
      "paragraph",
      "list",
      "paragraph",
      "paragraph",
      "heading",
      "list",
      "paragraph",
    ]);
    expect(english[0]).toEqual({
      type: "paragraph",
      inline: [
        strong("2.0.0"),
        text(" is the first release this fork numbers itself. The previous release was "),
        link("v1.5.29-fork.1", "https://github.com/LceAn/TokenTracker/releases/tag/v1.5.29-fork.1"),
        text("."),
      ],
    });
    expect(english[3].items[1]).toEqual({
      inline: [
        text("A "),
        link("server deployment guide", "https://github.com/LceAn/TokenTracker/blob/main/server/README.en.md"),
        text("."),
      ],
      children: [],
    });
    // The bare address ends before the sentence's full stop.
    expect(english[5].inline.at(-2)).toEqual(link("https://github.com/LceAn/TokenTracker/releases/tag/v2.0.0", "https://github.com/LceAn/TokenTracker/releases/tag/v2.0.0"));
    expect(english[5].inline.at(-1)).toEqual(text("."));

    const chinese = parseReleaseNotes(splitReleaseNotes(V200, "zh"));
    expect(chinese.map((block) => block.type)).toEqual(["heading", "paragraph", "heading", "table", "heading", "list"]);
    expect(chinese[3]).toMatchObject({
      type: "table",
      header: [{ inline: [text("文件")], align: null }, { inline: [text("用途")], align: null }],
    });
    expect(chinese[3].rows[0]).toEqual([[code("TokenTracker-Setup.exe")], [text("Windows 安装包，不需要管理员权限")]]);
    expect(chinese[5].items[0].inline).toEqual([strong("从 v1.5.29-fork.1"), text("：右键托盘图标，选择“检查更新”。")]);
  });
});
