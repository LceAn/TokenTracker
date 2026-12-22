import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReleaseChanges, changesOf, splitChange } from "./ReleaseChanges.jsx";
import { parseInline, splitReleaseNotes } from "../../lib/release-notes";

// This fork: the changes of one release as the About page shows them. The
// tests hold how a change is split into what it is read by and the rest, that
// every change is shown under its group and none from the sections about
// upgrading, and that the reader gets the half of the bilingual note written
// in their language.
const reader = vi.hoisted(() => ({ locale: "en" }));
vi.mock("../../lib/copy", () => ({ copy: (key) => key, getCopyLocale: () => reader.locale }));

// Shaped as the repository's notes are: the groups under their headings, a
// section that is about upgrading, and the two halves around a rule.
const NOTE = `### 这一版有什么

#### 新增

- **主题：整个界面可以换配色**。卡片和面板变成半透明的，后面的东西透出来。
- **网站多了一页主题（\`/themes\`）**，点「复制主题代码」就能用。
- 没有加粗开头的一条，在第一个句号处断开。后面是其余的话。
- **修复：按钮不再消失**，[说明](https://example.com/notes)在这里。

#### 改进

- 首页快了一些。

---

### Changes in this release

#### Added

- **Themes: the whole interface can change its colours.** Cards and panels turn translucent and let what is behind them show.
- **The website has a themes page (\`/themes\`).** Its code can be copied from the card.

#### Fixed

- A button that never appeared is there now.

### Upgrading

- Run the install file first.`;

describe("splitChange", () => {
  it("takes the words in bold as what a change is read by, and the rest without the full stop after them", () => {
    const change = splitChange(parseInline("**主题：整个界面可以换配色**。卡片和面板变成半透明的。"));
    expect(change.lead).toBe("主题：整个界面可以换配色");
    expect(change.restText).toBe("");
    expect(change.rest.map((node) => node.text).join("")).toBe("卡片和面板变成半透明的。");
  });

  it("keeps code that sits inside the bold in what the change is read by", () => {
    const change = splitChange(parseInline("**网站多了一页主题（`/themes`）**，点「复制主题代码」就能用。"));
    expect(change.lead).toBe("网站多了一页主题（/themes）");
    expect(change.rest.map((node) => node.text).join("")).toBe("点「复制主题代码」就能用。");
  });

  it("cuts a change that opens in plain text at its first sentence", () => {
    const change = splitChange(parseInline("没有加粗开头的一条，在第一个句号处断开。后面是其余的话。"));
    expect(change.lead).toBe("没有加粗开头的一条，在第一个句号处断开。");
    expect(change.restText).toBe("后面是其余的话。");
    expect(change.rest).toEqual([]);
  });

  it("leaves a full stop that is inside the bold where it is", () => {
    const change = splitChange(parseInline("**Themes: the whole interface can change its colours.** Cards and panels turn translucent."));
    expect(change.lead).toBe("Themes: the whole interface can change its colours.");
    expect(change.rest.map((node) => node.text).join("")).toBe("Cards and panels turn translucent.");
  });

  it("reads a change that is one sentence as itself alone", () => {
    const change = splitChange(parseInline("**首页快了一些。**"));
    expect(change.lead).toBe("首页快了一些。");
    expect(change.rest).toEqual([]);
    expect(change.restText).toBe("");
  });
});

describe("changesOf", () => {
  it("puts every change under its group, in the order written, and takes none from the sections about upgrading", () => {
    // The half a reader of Chinese is given.
    const groups = changesOf(splitReleaseNotes(NOTE, "zh-CN"));
    expect(groups.added.map((change) => change.lead)).toEqual([
      "主题：整个界面可以换配色",
      "网站多了一页主题（/themes）",
      "没有加粗开头的一条，在第一个句号处断开。",
      "修复：按钮不再消失",
    ]);
    expect(groups.improved.map((change) => change.lead)).toEqual(["首页快了一些。"]);
    expect(groups.fixed).toEqual([]);
  });

  it("shows every change of a group, where the app's dialog stops at ten", () => {
    const many = ["#### 新增", "", ...Array.from({ length: 13 }, (_, index) => `- **第 ${index + 1} 条**。说明。`)].join("\n");
    expect(changesOf(many).added).toHaveLength(13);
  });

  it("finds no groups in a note that names none", () => {
    const groups = changesOf("A plain note.\n\n- One thing.\n- Another.");
    expect(groups.added).toEqual([]);
    expect(groups.improved).toEqual([]);
    expect(groups.fixed).toEqual([]);
  });
});

describe("ReleaseChanges", () => {
  const release = { tag: "v9.9.9", body: NOTE };

  it("shows a reader of Chinese the changes written in Chinese, under the group headings, each with its count", () => {
    reader.locale = "zh-CN";
    const { container } = render(<ReleaseChanges release={release} />);
    const added = screen.getByRole("heading", { name: /updates\.summary\.added/ }).closest("section");
    expect(within(added).getAllByRole("listitem")).toHaveLength(4);
    expect(within(added).getByText("主题：整个界面可以换配色")).toBeInTheDocument();
    // One that holds code is not a single text node: it is read by what its summary says.
    expect([...added.querySelectorAll("summary")].map((node) => node.textContent)).toContain("网站多了一页主题（/themes）");
    expect(screen.getByRole("heading", { name: /updates\.summary\.improved/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /updates\.summary\.fixed/ })).toBeNull();
    expect(container.textContent).not.toContain("Themes: the whole interface");
    expect(container.textContent).not.toContain("Run the install file first");
  });

  it("shows any other reader the half written in English", () => {
    reader.locale = "en";
    const { container } = render(<ReleaseChanges release={release} />);
    expect(screen.getByText("Themes: the whole interface can change its colours.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /updates\.summary\.fixed/ })).toBeInTheDocument();
    expect(container.textContent).not.toContain("主题：整个界面可以换配色");
  });

  it("keeps the rest of a change folded away behind the sentence it is read by", () => {
    reader.locale = "zh-CN";
    render(<ReleaseChanges release={release} />);
    const summary = screen.getByText("主题：整个界面可以换配色");
    const details = summary.closest("details");
    expect(details).not.toBeNull();
    expect(details.hasAttribute("open")).toBe(false);
    expect(details.textContent).toContain("卡片和面板变成半透明的");
    // A change that is one sentence is not folded: there is nothing to unfold.
    expect(screen.getByText("首页快了一些。").closest("details")).toBeNull();
  });

  it("renders a link inside a change as a link that opens in a window of its own, and code as code", () => {
    reader.locale = "zh-CN";
    render(<ReleaseChanges release={release} />);
    const link = screen.getByRole("link", { name: "说明" });
    expect(link.getAttribute("href")).toBe("https://example.com/notes");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getByText("/themes").tagName).toBe("CODE");
  });

  it("shows a note that names no groups whole", () => {
    reader.locale = "en";
    render(<ReleaseChanges release={{ tag: "v9.9.8", body: "One paragraph.\n\n- One thing.\n- Another." }} />);
    expect(screen.getByText("One paragraph.")).toBeInTheDocument();
    expect(screen.getByText("One thing.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /updates\.summary/ })).toBeNull();
  });

  it("shows nothing for a release that has no notes", () => {
    const { container } = render(<ReleaseChanges release={{ tag: "v9.9.7", body: "" }} />);
    expect(container.textContent).toBe("");
  });
});
