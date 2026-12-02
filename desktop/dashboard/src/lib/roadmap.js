import roadmapMarkdown from "../../../../ROADMAP.md?raw";
import { getCopyLocale } from "./copy";
import { REPO_URL } from "./release-repo";

// What the next version will hold, as the plan the repository carries:
// ROADMAP.md at the repository root, one file in two halves (Chinese, a line
// holding only `---`, English). The About page's Roadmap view reads it from
// the build, so it works offline and says what the maintainer committed to.

const HEADINGS = {
  zh: { next: "### 下一个版本：", later: "### 之后的想法" },
  en: { next: "### Next version: ", later: "### Later" },
};

// The file links to its neighbours the way a file in a repository does
// (`CHANGELOG.md`, `server/README.md`); on a page those lead nowhere, so
// they become the file's address on GitHub. A link within the page has no
// page to be within and stays the text it was.
export function resolveLinks(text, repoUrl) {
  return String(text || "").replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (whole, label, href) => {
    if (/^(?:https?:|mailto:)/i.test(href)) return whole;
    if (href.startsWith("#")) return label;
    return `[${label}](${repoUrl}/blob/main/${href})`;
  });
}

// The two halves of the file. The Chinese one starts at its heading, after
// the title and the language links.
export function splitRoadmap(text) {
  const normalized = String(text || "").replace(/\r\n/g, "\n");
  const divider = normalized.indexOf("\n---\n");
  if (divider < 0) return { zh: normalized, en: "" };
  const zhAt = normalized.indexOf("## 中文");
  return {
    zh: normalized.slice(zhAt >= 0 ? zhAt : 0, divider).trim(),
    en: normalized.slice(divider + 5).trim(),
  };
}

// What sits under `heading`, up to the next heading of the same or a higher
// level; the heading itself is left out.
function sectionAfter(source, heading) {
  const start = source.indexOf(heading);
  if (start < 0) return null;
  const level = heading.match(/^#+/)[0].length;
  const rest = source.slice(start + heading.length);
  const next = new RegExp(`\\n#{1,${level}} `).exec(rest);
  return rest.slice(0, next ? next.index : rest.length).trim();
}

/**
 * The plan for the reader's language: `{ version, body, later }`. `body` is
 * the next version's section without its heading, and `later` the ideas
 * after it, or null when the file has neither.
 */
export function roadmapSections(text, locale) {
  const language = /^zh/i.test(locale || "") ? "zh" : "en";
  const half = splitRoadmap(text)[language];
  const next = sectionAfter(half, HEADINGS[language].next);
  if (!next) return null;
  // The heading stops at its colon, so the version is the first line left.
  const [first, ...rest] = next.split("\n");
  const version = first.trim();
  const later = sectionAfter(half, HEADINGS[language].later);
  return {
    version,
    body: resolveLinks(rest.join("\n").trim(), REPO_URL),
    later: later ? resolveLinks(later, REPO_URL) : null,
  };
}

export function roadmap(locale) {
  return roadmapSections(roadmapMarkdown, locale || getCopyLocale());
}
