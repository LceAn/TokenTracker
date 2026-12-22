// This fork: the changes of one release as the About page of the site shows
// them, in the reader's language — the notes the dashboard ships with
// (lib/changelog.js), under their groups of what was added, what got better
// and what was fixed, every change and not ten to a group. Each shows the
// sentence it was written to be read by (the words in bold at its head, or
// its first sentence) and unfolds to the whole of it.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React, { useMemo } from "react";
import { copy, getCopyLocale } from "../../lib/copy";
import { notesOf } from "../../lib/changelog";
import { ReleaseNotes } from "../../components/updates/ReleaseNotes.jsx";
import { parseReleaseNotes } from "../../lib/release-notes";
import { categoryOfHeading, inlineText, SUMMARY_CATEGORIES } from "../../lib/release-summary";

const HEADING = "flex items-center gap-2 text-sm font-semibold text-oai-gray-800 dark:text-oai-gray-200";
const ITEM = "text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300";
const QUIET = "text-xs font-normal tabular-nums text-oai-gray-500 dark:text-oai-gray-400";

// Where a sentence ends: at a full stop of either script.
function sentenceEnd(text) {
  const cjk = text.search(/[。．]/);
  const latin = text.search(/\.\s/);
  if (cjk < 0) return latin;
  if (latin < 0) return cjk;
  return Math.min(cjk, latin);
}

// What a change opens with, kept for showing: the bold it was written in is
// left out, since every change is shown the same way; code and links stay.
function opening(nodes) {
  return nodes.flatMap((node) => (node && node.type === "strong" ? opening(node.children) : [node]));
}

/**
 * A change split into what it is read by and the rest of it. `lead` is text
 * and `leadNodes` the same as it was written; `rest` is what follows as inline
 * nodes (a change opening in bold, the way this repository's notes are
 * written), or `restText` where it is plain text (a change cut at its first
 * sentence).
 */
export function splitChange(nodes) {
  let cut = 0;
  while (cut < nodes.length && nodes[cut].type !== "text") cut += 1;
  if (cut > 0) {
    const rest = nodes.slice(cut);
    // The full stop, or a comma, that ends the bold sentence comes first, outside it, in the Chinese notes.
    const [first, ...others] = rest;
    const stripped = first ? String(first.text || "").replace(/^[\s。．.,，;；:：]+/, "") : "";
    const head = opening(nodes.slice(0, cut));
    return {
      lead: inlineText(head).trim(),
      leadNodes: head,
      rest: stripped ? [{ ...first, text: stripped }, ...others] : others,
      restText: "",
    };
  }
  const whole = inlineText(nodes).trim();
  const end = sentenceEnd(whole);
  const lead = end < 0 ? whole : whole.slice(0, end + 1).trim();
  return {
    lead,
    leadNodes: [{ type: "text", text: lead }],
    rest: [],
    restText: end < 0 ? "" : whole.slice(end + 1).trim(),
  };
}

/** The changes of a note by group (`added`, `improved`, `fixed`), in the order they were written. */
export function changesOf(markdown) {
  const blocks = parseReleaseNotes(String(markdown || ""));
  const groups = Object.fromEntries(SUMMARY_CATEGORIES.map(function emptyGroup(id) {
    return [id, []];
  }));
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.type !== "heading" || block.level < 2) continue;
    const category = categoryOfHeading(inlineText(block.inline));
    if (!category) continue;
    for (let cursor = index + 1; cursor < blocks.length; cursor += 1) {
      const next = blocks[cursor];
      if (next.type === "heading" && next.level <= block.level) break;
      if (next.type !== "list") continue;
      for (const item of next.items) groups[category].push(splitChange(item.inline));
    }
  }
  return groups;
}

/** Inline nodes as elements: text, bold, italics, code, and links a browser may follow. */
function Inline({ nodes }) {
  return nodes.map((node, index) => {
    const key = index;
    if (!node) return null;
    if (node.type === "code") {
      return (
        <code key={key} className="rounded bg-oai-gray-100 px-1 py-0.5 font-mono text-[0.85em] text-oai-gray-800 dark:bg-oai-gray-800 dark:text-oai-gray-200">
          {node.text}
        </code>
      );
    }
    if (node.type === "strong") {
      return (
        <strong key={key} className="font-semibold">
          <Inline nodes={node.children} />
        </strong>
      );
    }
    if (node.type === "em") {
      return (
        <em key={key}>
          <Inline nodes={node.children} />
        </em>
      );
    }
    if (node.type === "link") {
      return (
        <a key={key} href={node.href} target="_blank" rel="noopener noreferrer" className="underline decoration-oai-gray-300 underline-offset-2 hover:decoration-current dark:decoration-oai-gray-600">
          <Inline nodes={node.children} />
        </a>
      );
    }
    return <React.Fragment key={key}>{node.text}</React.Fragment>;
  });
}

function Change({ change }) {
  if (!change.rest.length && !change.restText) {
    return (
      <li className={`${ITEM} px-2 py-1`}>
        <span>
          <Inline nodes={change.leadNodes} />
        </span>
      </li>
    );
  }
  return (
    <li>
      <details className="tt-about-change">
        <summary className={`${ITEM} cursor-pointer list-none rounded-lg px-2 py-1 transition-colors hover:bg-oai-gray-100 dark:hover:bg-oai-gray-800 [&::-webkit-details-marker]:hidden`}>
          {/* One piece, so that a lead holding code or a link stays together beside the mark. */}
          <span>
            <Inline nodes={change.leadNodes} />
          </span>
        </summary>
        <p className={`${ITEM} mt-1 border-l-2 border-oai-gray-200 py-1 pl-3 pr-2 dark:border-oai-gray-800`}>{change.restText ? change.restText : <Inline nodes={change.rest} />}</p>
      </details>
    </li>
  );
}

/**
 * One release's changes, `release` being an entry of lib/changelog.js (a
 * `body` in two halves around a rule). A note that groups nothing is shown
 * whole, as the app's release history shows it; a release with no notes shows
 * nothing.
 */
export function ReleaseChanges({ release }) {
  const locale = getCopyLocale();
  const notes = useMemo(function notesInTheReadersLanguage() {
    return notesOf(release, locale);
  }, [release, locale]);
  const groups = useMemo(function grouped() {
    return changesOf(notes);
  }, [notes]);
  const shown = SUMMARY_CATEGORIES.filter(function withChanges(id) {
    return groups[id].length;
  });
  if (!notes) return null;
  // A note that names no groups is shown whole, as the app's release history shows it.
  if (!shown.length) {
    return <ReleaseNotes markdown={notes} />;
  }
  return (
    <div className="space-y-6">
      {shown.map((id) => (
        <section key={id} aria-labelledby={`tt-about-change-${id}`}>
          <h3 id={`tt-about-change-${id}`} className={HEADING}>
            {copy(`updates.summary.${id}`)}
            <span className={QUIET}>{groups[id].length}</span>
          </h3>
          <ul className="mt-1.5 space-y-0.5">
            {groups[id].map((change, index) => (
              <Change key={`${id}-${index}`} change={change} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
