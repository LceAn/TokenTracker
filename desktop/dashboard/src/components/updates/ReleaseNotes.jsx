import React from "react";
import { parseReleaseNotes } from "../../lib/release-notes";

// Turns the data the release-notes reader makes into elements. Every piece of
// text is a text node, so what a release body can show is what the reader
// understood and nothing more.

const HEADING_CLASS = {
  1: "text-lg font-semibold",
  2: "text-base font-semibold",
  3: "text-sm font-semibold",
  4: "text-sm font-medium",
  5: "text-sm font-medium",
  6: "text-sm font-medium",
};
const TEXT_CLASS = "text-oai-gray-800 dark:text-oai-gray-200";
const MUTED_CLASS = "text-oai-gray-500 dark:text-oai-gray-400";
const ALIGN_CLASS = { left: "text-left", center: "text-center", right: "text-right" };

function TextNode({ node }) {
  return <React.Fragment>{node.text}</React.Fragment>;
}

function CodeNode({ node }) {
  return (
    <code className="rounded bg-oai-gray-100 px-1 py-0.5 font-mono text-[0.85em] text-oai-gray-800 dark:bg-oai-gray-800 dark:text-oai-gray-200">
      {node.text}
    </code>
  );
}

function StrongNode({ node, keyPrefix }) {
  return (
    <strong className="font-semibold">
      <Inline nodes={node.children} keyPrefix={keyPrefix} />
    </strong>
  );
}

function EmNode({ node, keyPrefix }) {
  return (
    <em>
      <Inline nodes={node.children} keyPrefix={keyPrefix} />
    </em>
  );
}

function LinkNode({ node, keyPrefix }) {
  return (
    <a
      href={node.href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline decoration-oai-gray-300 underline-offset-2 transition-colors hover:decoration-current dark:decoration-oai-gray-600"
    >
      <Inline nodes={node.children} keyPrefix={keyPrefix} />
    </a>
  );
}

const INLINE = { code: CodeNode, strong: StrongNode, em: EmNode, link: LinkNode };

function Inline({ nodes, keyPrefix = "" }) {
  return nodes.map((node, index) => {
    const Render = INLINE[node.type] || TextNode;
    const key = `${keyPrefix}${index}`;
    return <Render key={key} node={node} keyPrefix={`${key}-`} />;
  });
}

function TableCell({ cell, align, heading, scopeKey }) {
  if (heading) {
    return (
      <th scope="col" className={`border-b border-oai-gray-200 px-2 py-1.5 font-semibold dark:border-oai-gray-700 ${ALIGN_CLASS[align] || ""}`}>
        <Inline nodes={cell.inline} keyPrefix={`${scopeKey}-`} />
      </th>
    );
  }
  return (
    <td className={`border-b border-oai-gray-100 px-2 py-1.5 align-top dark:border-oai-gray-800 ${ALIGN_CLASS[align] || ""}`}>
      <Inline nodes={cell} keyPrefix={`${scopeKey}-`} />
    </td>
  );
}

function Table({ header, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr>
            {header.map((cell, index) => (
              <TableCell key={index} cell={cell} align={cell.align} heading scopeKey={`h${index}`} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <TableCell
                  key={cellIndex}
                  cell={cell}
                  align={header[cellIndex]?.align}
                  scopeKey={`r${rowIndex}c${cellIndex}`}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HeadingBlock({ block }) {
  const Tag = `h${Math.min(6, Math.max(3, block.level + 1))}`;
  return (
    <Tag className={`${HEADING_CLASS[block.level] || HEADING_CLASS[6]} ${TEXT_CLASS} mt-4 first:mt-0`}>
      <Inline nodes={block.inline} />
    </Tag>
  );
}

function ParagraphBlock({ block }) {
  return (
    <p className={`mt-3 first:mt-0 text-sm leading-6 ${TEXT_CLASS}`}>
      <Inline nodes={block.inline} />
    </p>
  );
}

function ListBlock({ block }) {
  const Tag = block.ordered ? "ol" : "ul";
  return (
    <Tag className={`mt-3 first:mt-0 space-y-1.5 pl-5 text-sm leading-6 ${TEXT_CLASS} ${block.ordered ? "list-decimal" : "list-disc"}`}>
      {block.items.map((item, itemIndex) => (
        <li key={itemIndex}>
          <Inline nodes={item.inline} keyPrefix={`${itemIndex}-`} />
        </li>
      ))}
    </Tag>
  );
}

function TableBlock({ block }) {
  return (
    <div className="mt-3 first:mt-0">
      <Table header={block.header} rows={block.rows} />
    </div>
  );
}

function CodeBlock({ block }) {
  return (
    <pre className="mt-3 first:mt-0 overflow-x-auto rounded-lg bg-oai-gray-100 p-3 font-mono text-xs leading-5 text-oai-gray-800 dark:bg-oai-gray-800 dark:text-oai-gray-200">
      <code>{block.text}</code>
    </pre>
  );
}

function QuoteBlock({ block }) {
  return (
    <blockquote className="mt-3 first:mt-0 border-l-2 border-oai-gray-200 pl-3 dark:border-oai-gray-700">
      <Blocks blocks={block.blocks} />
    </blockquote>
  );
}

function RuleBlock() {
  return <hr className="my-4 border-oai-gray-200 dark:border-oai-gray-700" />;
}

const BLOCKS = {
  heading: HeadingBlock,
  paragraph: ParagraphBlock,
  list: ListBlock,
  table: TableBlock,
  code: CodeBlock,
  quote: QuoteBlock,
  hr: RuleBlock,
};

function Blocks({ blocks }) {
  return blocks.map((block, index) => {
    const Render = BLOCKS[block.type];
    return Render ? <Render key={index} block={block} /> : null;
  });
}

/** One release's notes, already in the reader's language. */
export function ReleaseNotes({ markdown }) {
  return (
    <div className={MUTED_CLASS}>
      <Blocks blocks={parseReleaseNotes(markdown)} />
    </div>
  );
}
