// A small reader for release notes, and the renderer's data. It understands
// the Markdown a release body is written in — headings, paragraphs, bullet and
// numbered lists, tables, fenced code, quotes and rules, with bold, italics,
// code and links inside — and turns it into plain data that React renders as
// text nodes. Nothing a note contains is ever parsed as HTML, so a release
// body cannot bring markup of its own into the dashboard, and no Markdown
// library joins the bundle.

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const ORDERED = /^\d{1,9}[.)]$/;

const text = (value) => ({ type: "text", text: value });
const isBlank = (line) => /^\s*$/.test(line);

// Only addresses a browser may follow go into a link; anything else is kept
// as the text it was.
export function safeHref(href) {
  const value = String(href || "").trim();
  return /^(?:https?:\/\/|mailto:)/i.test(value) ? value : null;
}

function pushInline(parts, buffer, bold, italic) {
  if (buffer.length === 0) return;
  let node = text(buffer.join(""));
  if (italic) node = { type: "em", children: [node] };
  if (bold) node = { type: "strong", children: [node] };
  parts.push(node);
}

// Runs along one span of text. Delimiters are matched in the order they open,
// so "**a `b` c**" keeps its nesting, and a delimiter that never closes is
// left as the characters it is.
function parseInlineSpan(source, bold = false, italic = false) {
  const parts = [];
  const buffer = [];
  let rest = String(source ?? "");
  const flush = () => { pushInline(parts, buffer, bold, italic); buffer.length = 0; };
  while (rest.length > 0) {
    const code = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/.exec(rest);
    if (code) {
      flush();
      parts.push({ type: "code", text: code[2].trim() });
      rest = rest.slice(code[0].length);
      continue;
    }
    const link = /^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(rest);
    if (link) {
      const href = safeHref(link[2]);
      flush();
      parts.push(href
        ? { type: "link", href, children: parseInlineSpan(link[1], bold, italic) }
        : text(link[0]));
      rest = rest.slice(link[0].length);
      continue;
    }
    // An address runs until whitespace or a bracket (\x5b and \x5d are [ and ],
    // written so because an unescaped [ right before ] would end the class).
    const bare = /^(https?:\/\/[^\s<>()\x5b\x5d"']+)/.exec(rest);
    if (bare) {
      // The sentence's own punctuation is not part of the address.
      const href = bare[1].replace(/[.,;:!?]+$/, "");
      flush();
      if (href) parts.push({ type: "link", href, children: [text(href)] });
      buffer.push(bare[1].slice(href.length));
      rest = rest.slice(bare[0].length);
      continue;
    }
    const strong = /^\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/.exec(rest) || /^__(?=\S)([\s\S]*?\S)__(?!_)/.exec(rest);
    if (strong) {
      flush();
      parts.push(...parseInlineSpan(strong[1], true, italic));
      rest = rest.slice(strong[0].length);
      continue;
    }
    const emphasis = /^\*(?=\S)([^*\n]*?\S)\*(?!\*)/.exec(rest) || /^_(?=\S)([^_\n]*?\S)_(?!_)/.exec(rest);
    if (emphasis) {
      flush();
      parts.push(...parseInlineSpan(emphasis[1], bold, true));
      rest = rest.slice(emphasis[0].length);
      continue;
    }
    if (rest[0] === "\\" && rest.length > 1 && /[\\`*_{}[\]()#+.!|-]/.test(rest[1])) {
      buffer.push(rest[1]);
      rest = rest.slice(2);
      continue;
    }
    buffer.push(rest[0]);
    rest = rest.slice(1);
  }
  flush();
  return mergeText(parts);
}

function mergeText(parts) {
  const out = [];
  for (const part of parts) {
    const last = out.at(-1);
    if (part.type === "text" && last && last.type === "text") last.text += part.text;
    else out.push(part);
  }
  return out;
}

export function parseInline(source) {
  return mergeText(parseInlineSpan(String(source ?? "").replace(/\s+/g, " ").trim()));
}

function splitCells(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [];
  let cell = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (char === "\\" && trimmed[i + 1] === "|") { cell += "|"; i += 1; continue; }
    if (char === "|") { cells.push(cell.trim()); cell = ""; continue; }
    cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

function alignment(cell) {
  const value = cell.trim();
  const left = value.startsWith(":");
  const right = value.endsWith(":");
  if (left && right) return "center";
  if (right) return "right";
  if (left) return "left";
  return null;
}

function parseBlocks(lines) {
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) { index += 1; continue; }

    const fence = FENCE.exec(line);
    if (fence) {
      // Closed by a line of the same character, at least as long as the opener.
      const closer = new RegExp(`^\\s*${fence[2][0]}{${fence[2].length},}\\s*$`);
      const code = [];
      index += 1;
      while (index < lines.length && !closer.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", lang: fence[3] || "", text: code.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, inline: parseInline(heading[2]) });
      index += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const quoted = [];
      while (index < lines.length && /^ {0,3}>/.test(lines[index])) {
        quoted.push(lines[index].replace(/^ {0,3}> ?/, ""));
        index += 1;
      }
      // A quote may run on over blank lines between `>` lines.
      blocks.push({ type: "quote", blocks: parseBlocks(quoted) });
      continue;
    }

    if (/^\s*\|/.test(line) && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1])) {
      const header = splitCells(line);
      const aligns = splitCells(lines[index + 1]).map(alignment);
      index += 2;
      const rows = [];
      while (index < lines.length && /^\s*\|/.test(lines[index])) {
        const cells = splitCells(lines[index]);
        rows.push(cells.map((cell, i) => parseInline(cell)));
        index += 1;
      }
      blocks.push({ type: "table", header: header.map((cell, i) => ({ inline: parseInline(cell), align: aligns[i] || null })), rows });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item && item[1].length < 4) {
      const ordered = ORDERED.test(item[2]);
      const items = [];
      while (index < lines.length) {
        const current = LIST_ITEM.exec(lines[index]);
        if (!current || (current[1].length >= 4 && items.length > 0)) break;
        if (items.length > 0 && ORDERED.test(current[2]) !== ordered) break;
        const indent = current[1].length;
        const first = current[3];
        const continuation = [];
        index += 1;
        while (index < lines.length && !isBlank(lines[index]) && !LIST_ITEM.test(lines[index]) && lines[index].search(/\S/) > indent) {
          continuation.push(lines[index].trim());
          index += 1;
        }
        items.push({ inline: parseInline([first, ...continuation].join(" ")), children: [] });
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraph = [line.trim()];
    index += 1;
    while (index < lines.length && !isBlank(lines[index]) && !/^ {0,3}(#{1,6}\s|>|[-*+]\s|\d{1,9}[.)]\s|`{3,}|~{3,})/.test(lines[index]) && !RULE.test(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", inline: parseInline(paragraph.join(" ")) });
  }
  return blocks;
}

export function parseReleaseNotes(markdown) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  return parseBlocks(lines);
}

// Bilingual notes put one language first and the other after a rule. Chinese
// (simplified or traditional) reads the first half, every other locale the
// rest. A note with no rule is one language and is returned as it is. The
// quotation that usually opens a bilingual note says which half is which, and
// is dropped: once the right half is showing, it says nothing.
export function splitReleaseNotes(body, locale) {
  const text = String(body ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  const parts = text.split(/^---\s*$/m);
  if (parts.length < 2) return text;
  const chinese = /^zh/i.test(String(locale || ""));
  const half = chinese ? parts[0] : parts.slice(1).join("\n---\n");
  return half.replace(/^(?:>.*\n?)+/, "").trim();
}
