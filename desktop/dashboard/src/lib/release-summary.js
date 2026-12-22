import { parseReleaseNotes } from "./release-notes";

// A release body is written for the release page: download tables, install
// notes, upgrade paths. The dialog only needs the part that answers "what
// changed", split into what was added, what was improved and what was fixed,
// so the reader can see it at a glance instead of scrolling prose.
//
// Two shapes are understood. A note that marks the groups with headings
// (`### 新增` / `### 改进` / `### 修复`) is taken as written. A note that just
// lists bullets is classified by what each bullet says — the same words the
// release is written in decide the group, and the bullet keeps its text.

const CATEGORY_MATCHERS = [
  { id: "added", heading: /^(?:新增|新功能|新特性|功能新增|added|new|features?|what'?s new)$/i },
  { id: "improved", heading: /^(?:改进|优化|调整|变更|improved?|changed|changes|improvements?|enhancements?)$/i },
  { id: "fixed", heading: /^(?:修复|修正|fixed|fixes|bug ?fix(?:es)?|bugs?)$/i },
];

// A heading that introduces the itemized part of the note, whatever it calls
// itself. Anything under it is a change; anything above it is usually a
// summary paragraph or an install note.
const SUMMARY_HEADING =
  /(?:更新|变更|本版本|本版|这一版|这个版本|版本带什么|带什么|新在哪|这次改了什么|changelog|what'?s changed|highlights|release notes|changes in this release)/i;

// A note's later sections are about getting the build, not about what is in
// it. Their bullets are never changes.
const OTHER_SECTION =
  /(?:下载|安装|升级|要求|已知|致谢|鸣谢|校验|download|install|upgrade|requirement|known|thanks|checksum)/i;

// The sentence a list sits under often says what the list is: "本分支自己的
// 功能：" or "若干修复：". It decides the group for the bullets that follow,
// ahead of what each bullet happens to mention.
const HINT_ADDED = /(?:功能|新增|新特性|features?\b|added|new in)/i;
const HINT_FIXED = /(?:修复|修正|fix(?:es|ed)?\b|bug)/i;

const FIX_WORDS = /(?:修复|修正|修好|不再|避免|解决|fix(?:ed|es)?\b|bug\b|regression)/i;
const ADD_WORDS = /(?:新增|加入|增加|支持|可以(?:在|用)|添加|上线|add(?:ed|s)?\b|new\b|support(?:s|ed)?\b|introduc)/i;

const MAX_ITEMS = 10;

export const SUMMARY_CATEGORIES = CATEGORY_MATCHERS.map((entry) => entry.id);

// The text of an inline node list, without its markup.
export function inlineText(nodes) {
  if (!Array.isArray(nodes)) return "";
  return nodes
    .map((node) => {
      if (!node) return "";
      if (node.type === "text" || node.type === "code") return node.text || "";
      if (Array.isArray(node.children)) return inlineText(node.children);
      return "";
    })
    .join("");
}

// Exported for the About page of the site, which reads the same groups from
// the notes and shows every change, where the dialog caps each group.
export function categoryOfHeading(text) {
  const value = String(text || "").trim().replace(/[：:|]/g, "").trim();
  if (!value) return null;
  const hit = CATEGORY_MATCHERS.find((entry) => entry.heading.test(value));
  return hit ? hit.id : null;
}

export function classifyItem(text) {
  const value = String(text || "");
  if (FIX_WORDS.test(value)) return "fixed";
  if (ADD_WORDS.test(value)) return "added";
  return "improved";
}

function listItems(block) {
  if (!block || block.type !== "list") return [];
  return block.items.map((item) => inlineText(item.inline).trim()).filter(Boolean);
}

function emptyGroups() {
  return { added: [], improved: [], fixed: [] };
}

function addTo(groups, category, item) {
  if (!item) return;
  if (groups[category].length >= MAX_ITEMS) {
    groups[category].truncated = (groups[category].truncated || 0) + 1;
    return;
  }
  groups[category].push(item);
}

/**
 * The changes in a release note.
 *
 * Returns the three groups, whether the note labelled them itself, and the
 * number of items left out once a group reached its cap.
 */
export function summarizeRelease(markdown) {
  const blocks = parseReleaseNotes(String(markdown ?? ""));

  // A note that names the groups: collect every list under a matching heading
  // until a heading of the same or a higher level ends the section.
  const labelled = emptyGroups();
  let labelledItems = 0;
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.type !== "heading" || block.level < 2) continue;
    const category = categoryOfHeading(inlineText(block.inline));
    if (!category) continue;
    for (let cursor = index + 1; cursor < blocks.length; cursor += 1) {
      const next = blocks[cursor];
      if (next.type === "heading" && next.level <= block.level) break;
      for (const item of listItems(next)) {
        addTo(labelled, category, item);
        labelledItems += 1;
      }
    }
  }

  if (labelledItems > 0) {
    return {
      groups: labelled,
      labelled: true,
      total: labelledItems,
      hasSummary: true,
    };
  }

  // Otherwise the section that introduces the changes decides which bullets
  // count. Without such a section, the longest section that is not about
  // downloading or upgrading does.
  const sections = [];
  let current = { title: "", level: 0, items: [], hints: [] };
  for (const block of blocks) {
    if (block.type === "heading") {
      if (block.level <= 2) {
        if (current.items.length || current.title) sections.push(current);
        current = { title: inlineText(block.inline), level: block.level, items: [], hints: [] };
      }
      continue;
    }
    if (block.type === "paragraph") {
      current.hints.push(inlineText(block.inline));
      continue;
    }
    for (const item of listItems(block)) current.items.push({ text: item, hint: current.hints.at(-1) || "" });
  }
  if (current.items.length || current.title) sections.push(current);

  const named = sections.find((section) => section.items.length && SUMMARY_HEADING.test(section.title));
  const candidates = sections.filter(
    (section) => section.items.length && !OTHER_SECTION.test(section.title),
  );
  const chosen = named || candidates.sort((a, b) => b.items.length - a.items.length)[0] || null;

  const groups = emptyGroups();
  if (chosen) {
    for (const entry of chosen.items) {
      const hint = HINT_FIXED.test(entry.hint) ? "fixed" : HINT_ADDED.test(entry.hint) ? "added" : null;
      addTo(groups, hint || classifyItem(entry.text), entry.text);
    }
  } else {
    for (const item of listItems({ type: "list", items: blocks.filter((b) => b.type === "list").flatMap((b) => b.items) })) {
      addTo(groups, classifyItem(item), item);
    }
  }

  const total = groups.added.length + groups.improved.length + groups.fixed.length;
  return {
    groups,
    labelled: false,
    total,
    hasSummary: total > 0,
  };
}

// The groups that have something in them, in the order they are shown.
export function summarySections(summary) {
  if (!summary) return [];
  return SUMMARY_CATEGORIES.filter((id) => summary.groups[id]?.length).map((id) => ({
    id,
    items: summary.groups[id],
    truncated: summary.groups[id].truncated || 0,
  }));
}

export function summaryCount(summary, id) {
  return summary?.groups?.[id]?.length || 0;
}
