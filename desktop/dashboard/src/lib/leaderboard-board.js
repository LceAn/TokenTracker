import { copy } from "./copy";
import { formatProviderDisplayName } from "./provider-display";
import { AGENT_LOGOS } from "../ui/marketing/agent-logos";
import { LEADERBOARD_TOKEN_COLUMNS } from "./leaderboard-columns";
import { prependMeRowToPage } from "./leaderboard-ui";

/**
 * The columns of a leaderboard, by the tools the board itself names.
 *
 * Upstream's board carries ten fixed columns — Codex, Claude, Gemini, Cursor
 * and so on — and every other tool's tokens in one more, "other". A private
 * instance has other tools: on the hosted one, by far the largest were all in
 * "other", under four columns that held nothing. The board functions of this
 * fork name their sources — the whole board's, in `sources` — and say of each
 * entry what each source had, in `by_source`. So a column is made for each
 * tool there, and for those alone: no column of zeros, and in "other" only
 * rows that name no tool, and the tools past the limit.
 *
 * A board that names no sources is read by the ten columns, as before: that is
 * the official cloud's board, and an instance whose functions were not
 * upgraded.
 */

// As many tool columns as the ten fixed ones made: a wider board scrolls.
export const MAX_TOOL_COLUMNS = 10;

// Where the order a reader dragged the columns into is kept. The key is
// upstream's, so an order remembered there is met here.
export const COLUMN_ORDER_KEY = "tokentracker.leaderboard.columnOrder.v1";

const TOOL_PREFIX = "tool_";
const OTHER_COLUMN = LEADERBOARD_TOKEN_COLUMNS[LEADERBOARD_TOKEN_COLUMNS.length - 1];

// A tool that reports under two names is one column: its other build, an
// older name.
const SAME_TOOL = { "workbuddy-ai": "workbuddy", deepseek: "dsh", "kilo-code": "kilocode" };

// The ten columns' keys, and the tool each one counted.
const LEGACY_TOOL = {
  gpt_tokens: "codex",
  claude_tokens: "claude",
  gemini_tokens: "gemini",
  cursor_tokens: "cursor",
  opencode_tokens: "opencode",
  openclaw_tokens: "openclaw",
  hermes_tokens: "hermes",
  kiro_tokens: "kiro",
  copilot_tokens: "copilot",
  kimi_tokens: "kimi",
};

// Two tools the ten columns named otherwise than the agent list does.
const OWN_NAMES = {
  claude: "leaderboard.column.claude",
  kimi: "leaderboard.column.kimi",
};

const squash = (value) => String(value ?? "").toLowerCase().replace(/[\s_-]+/g, "");

// The dashboard's list of supported coding agents, by tool: its order is the
// order of the columns, and its names are theirs.
const CATALOG = new Map(AGENT_LOGOS.map((agent, index) => [squash(agent.provider), { agent, index }]));

const catalogEntry = (tool) => CATALOG.get(squash(tool)) || null;
// Where a tool the agent list does not have stands beside one it has, when the two have the same tokens: after it.
const placeOf = (tool) => catalogEntry(tool)?.index ?? AGENT_LOGOS.length;
const keyOf = (tool) => TOOL_PREFIX + tool.replace(/[^a-z0-9]+/g, "_");

/**
 * The tool a usage source stands for. A router agent — pi, Prime Agent — is
 * one tool, whichever backend it routed to.
 */
export function boardTool(source) {
  const name = String(source ?? "").trim().toLowerCase();
  if (SAME_TOOL[name]) return SAME_TOOL[name];
  if (/^pi(-|$)/.test(name)) return "pi";
  if (/^prime-agent(-|$)/.test(name)) return "prime-agent";
  return name;
}

/** A column's name: the one the ten columns gave, the agent list's, or the dashboard's own for the tool. */
export function toolLabel(tool) {
  if (OWN_NAMES[tool]) return copy(OWN_NAMES[tool]);
  const agent = catalogEntry(tool)?.agent;
  if (agent?.nameKey) return copy(agent.nameKey);
  if (agent?.name) return agent.name;
  return formatProviderDisplayName(tool);
}

const toolColumn = ([tool, tokens]) => ({ key: keyOf(tool), tool, provider: tool.toUpperCase(), tokens });

/**
 * The columns of a board, in the order they are drawn: the tools it names,
 * the largest first — what a reader opened the board for is then nearest at
 * hand, on whichever side of it the table shows first — with the agent list's
 * order where two have the same; then "other", when there is anything in it.
 * A tool is left out only past the limit, the smallest first, and then it is
 * in "other".
 */
export function boardColumns(sources) {
  if (!Array.isArray(sources)) return LEADERBOARD_TOKEN_COLUMNS;
  const totals = new Map();
  for (const row of sources) {
    const tokens = Number(row?.total_tokens) || 0;
    if (!(tokens > 0)) continue;
    const tool = boardTool(row?.source);
    totals.set(tool, (totals.get(tool) || 0) + tokens);
  }
  const tools = [...totals].filter(([tool]) => tool && tool !== "other");
  const kept = tools.length > MAX_TOOL_COLUMNS
    ? new Set([...tools].sort((a, b) => b[1] - a[1]).slice(0, MAX_TOOL_COLUMNS).map(([tool]) => tool))
    : null;
  // "Other" holds the board's rows that name no tool, and what the limit left out.
  const leftOut = tools.filter(([tool]) => kept && !kept.has(tool)).reduce((sum, [, tokens]) => sum + tokens, 0);
  const other = (totals.get("other") || 0) + leftOut;
  return [
    ...tools
      .filter(([tool]) => !kept || kept.has(tool))
      .sort((a, b) => b[1] - a[1] || placeOf(a[0]) - placeOf(b[0]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(toolColumn),
    ...(other > 0 ? [OTHER_COLUMN] : []),
  ];
}

/** What an entry has under each tool, as the board's columns count it. */
function tokensByTool(entry) {
  const byTool = new Map();
  const bySource = entry?.by_source;
  for (const [source, value] of Object.entries(bySource && typeof bySource === "object" ? bySource : {})) {
    const tool = boardTool(source);
    byTool.set(tool, (byTool.get(tool) || 0) + (Number(value) || 0));
  }
  return byTool;
}

const usesTools = (columns) => columns.some((column) => column.tool);

/**
 * The rows of a page as the table reads them: each entry with its values
 * under the columns' keys. What an entry has under a tool that got no column
 * is in "other" for it, as its rows that name no tool are. A board read by
 * the ten columns has its rows as upstream's page makes them.
 */
export function boardRows({ entries, me, meLabel, columns }) {
  const rows = Array.isArray(entries) ? entries : [];
  if (!usesTools(columns)) return prependMeRowToPage({ entries: rows, me, meLabel });
  const value = (entry) => {
    const byTool = tokensByTool(entry);
    const values = {};
    let shown = 0;
    for (const column of columns) {
      if (!column.tool) continue;
      const tokens = byTool.get(column.tool) || 0;
      values[column.key] = tokens;
      shown += tokens;
    }
    values[OTHER_COLUMN.key] = Math.max(0, (Number(entry?.total_tokens) || 0) - shown);
    return values;
  };
  // The pinned row is made from the ten columns by name; the board's own are added to it here.
  const mine = me ? value(me) : null;
  return prependMeRowToPage({ entries: rows.map((entry) => ({ ...entry, ...value(entry) })), me, meLabel })
    .map((row) => (mine && row.is_pinned ? { ...row, ...mine } : row));
}

/**
 * The order the columns are drawn in: the one the reader chose, for the
 * columns still there; then the rest where the board puts them. An order
 * remembered for the ten columns says where a tool goes all the same.
 */
export function mergeColumnOrder(stored, keys) {
  const remembered = (Array.isArray(stored) ? stored : []).filter((key) => typeof key === "string");
  const carried = remembered.some((key) => key.startsWith(TOOL_PREFIX))
    ? remembered
    : remembered.map((key) => (LEGACY_TOOL[key] ? keyOf(LEGACY_TOOL[key]) : key));
  const wanted = new Set(keys);
  const kept = carried.filter((key) => wanted.has(key));
  return [...new Set(kept), ...keys.filter((key) => !kept.includes(key))];
}

/** The columns of a board in the order they are drawn, for the order its reader remembers. */
export function orderedBoardColumns(sources, remembered) {
  const byKey = new Map(boardColumns(sources).map((column) => [column.key, column]));
  return mergeColumnOrder(remembered, [...byKey.keys()]).map((key) => byKey.get(key));
}
