import { beforeEach, describe, expect, it } from "vitest";
import { copy, setCopyLocale } from "../copy";
import { LEADERBOARD_TOKEN_COLUMNS } from "../leaderboard-columns.js";
import { prependMeRowToPage } from "../leaderboard-ui.js";
import {
  MAX_TOOL_COLUMNS,
  boardColumns,
  boardRows,
  boardTool,
  mergeColumnOrder,
  orderedBoardColumns,
  toolLabel,
} from "../leaderboard-board.js";

// What the hosted instance's board named when this was written: its largest
// tools were all in "other", under four columns that held nothing.
const HOSTED = [
  { source: "zcode", total_tokens: 26_288_519_202 },
  { source: "codex", total_tokens: 25_310_992_081 },
  { source: "workbuddy", total_tokens: 9_247_484_315 },
  { source: "claude", total_tokens: 8_636_773_021 },
  { source: "antigravity", total_tokens: 1_227_634_688 },
  { source: "opencode", total_tokens: 762_069_070 },
  { source: "workbuddy-ai", total_tokens: 358_317_895 },
  { source: "hermes", total_tokens: 254_448_098 },
  { source: "openclaw", total_tokens: 244_584_268 },
  { source: "dsh", total_tokens: 45_321_947 },
  { source: "cursor", total_tokens: 20_332_503 },
  { source: "trae", total_tokens: 825_985 },
  { source: "other", total_tokens: 663_676 },
];
const keysOf = (columns) => columns.map((column) => column.key);

describe("boardTool", () => {
  it("is one tool under two names: its other build, an older name", () => {
    expect(boardTool("workbuddy-ai")).toBe("workbuddy");
    expect(boardTool("deepseek")).toBe("dsh");
    expect(boardTool("kilo-code")).toBe("kilocode");
  });

  it("is one tool for a router agent, whichever backend it routed to", () => {
    expect(boardTool("pi")).toBe("pi");
    expect(boardTool("pi-xai")).toBe("pi");
    expect(boardTool("pi-anthropic")).toBe("pi");
    expect(boardTool("prime-agent-github-copilot")).toBe("prime-agent");
  });

  it("keeps every other source as it is named", () => {
    expect(boardTool(" ZCode ")).toBe("zcode");
    expect(boardTool("trae-cn")).toBe("trae-cn");
    expect(boardTool("qoder")).toBe("qoder");
    expect(boardTool(undefined)).toBe("");
  });
});

describe("boardColumns", () => {
  it("are the ten fixed ones for a board that names no sources", () => {
    expect(boardColumns(undefined)).toEqual(LEADERBOARD_TOKEN_COLUMNS);
    expect(boardColumns({ sources: HOSTED })).toEqual(LEADERBOARD_TOKEN_COLUMNS);
  });

  it("are a column for each tool the board names, the largest first, and none for the rest", () => {
    const columns = boardColumns(HOSTED);

    expect(keysOf(columns)).toEqual([
      "tool_zcode", "tool_codex", "tool_workbuddy", "tool_claude", "tool_antigravity", "tool_opencode", "tool_hermes",
      "tool_openclaw", "tool_dsh", "tool_cursor", "other_tokens",
    ]);
    // No column of zeros: nothing on this board was written with Gemini, Kiro, Copilot or Kimi.
    expect(columns.some((column) => /gemini|kiro|copilot|kimi/.test(column.key))).toBe(false);
    // A tool's two names are one column, and it carries what the dashboard names and draws it by.
    const workbuddy = columns.find((column) => column.tool === "workbuddy");
    expect(workbuddy.tokens).toBe(9_247_484_315 + 358_317_895);
    expect(workbuddy.provider).toBe("WORKBUDDY");
    // "Other" is the ten columns' own, and last.
    expect(columns[columns.length - 1]).toBe(LEADERBOARD_TOKEN_COLUMNS[LEADERBOARD_TOKEN_COLUMNS.length - 1]);
  });

  it("stop at the limit, leaving the smallest out: it is in other then", () => {
    const columns = boardColumns(HOSTED);
    expect(columns.filter((column) => column.tool)).toHaveLength(MAX_TOOL_COLUMNS);
    // Trae had less than any tool that kept a column; Cursor, the next up, kept its.
    expect(columns.some((column) => column.tool === "trae")).toBe(false);
    expect(columns.some((column) => column.tool === "cursor")).toBe(true);
  });

  it("leave other out when nothing is in it", () => {
    expect(keysOf(boardColumns([{ source: "zcode", total_tokens: 300 }, { source: "codex", total_tokens: 20 }])))
      .toEqual(["tool_zcode", "tool_codex"]);
  });

  it("hold rows that name no tool, and nothing else, in other alone", () => {
    expect(keysOf(boardColumns([{ source: "other", total_tokens: 7 }]))).toEqual(["other_tokens"]);
  });

  it("draw the largest first, whichever tool it is, and by the agent list where two are the same size", () => {
    expect(keysOf(boardColumns([{ source: "amp", total_tokens: 500 }, { source: "acode", total_tokens: 5 }, { source: "foo", total_tokens: 900 }])))
      .toEqual(["tool_foo", "tool_amp", "tool_acode"]);
    // Of the same size: Codex, ZCode, which the agent list has, in its order; then one it does not have.
    expect(keysOf(boardColumns([{ source: "foo", total_tokens: 50 }, { source: "zcode", total_tokens: 50 }, { source: "codex", total_tokens: 50 }])))
      .toEqual(["tool_codex", "tool_zcode", "tool_foo"]);
  });

  it("pass over what is not a source with tokens", () => {
    expect(keysOf(boardColumns([null, { source: "zcode", total_tokens: 0 }, { source: "codex", total_tokens: "120" }, { total_tokens: 50 }])))
      .toEqual(["tool_codex"]);
  });
});

describe("toolLabel", () => {
  beforeEach(() => setCopyLocale("en"));

  it("keeps the name the ten columns gave a tool", () => {
    expect(toolLabel("claude")).toBe(copy("leaderboard.column.claude"));
    expect(toolLabel("kimi")).toBe(copy("leaderboard.column.kimi"));
  });

  it("is the agent list's, in the interface's language where the list has it that way", () => {
    expect(toolLabel("zcode")).toBe("ZCode");
    expect(toolLabel("workbuddy")).toBe("WorkBuddy");
    expect(toolLabel("antigravity")).toBe("Antigravity");
    expect(toolLabel("trae-cn")).toBe("TRAE Work CN");
    setCopyLocale("zh");
    expect(toolLabel("trae-cn")).toBe(copy("provider.display.trae_work_cn"));
    expect(toolLabel("trae-cn")).toBe("TRAE Work 中国版");
  });

  it("is the dashboard's own name for a tool the agent list does not have", () => {
    expect(toolLabel("amp")).toBe("Amp");
  });
});

describe("boardRows", () => {
  const sources = [
    { source: "zcode", total_tokens: 340 }, { source: "workbuddy", total_tokens: 120 },
    { source: "antigravity", total_tokens: 50 }, { source: "cursor", total_tokens: 30 }, { source: "other", total_tokens: 7 },
  ];
  const entries = [
    { user_id: "a", rank: 1, total_tokens: 467, gpt_tokens: 0, other_tokens: 467, by_source: { zcode: 340, workbuddy: 120, other: 7 } },
    { user_id: "b", rank: 2, total_tokens: 50, other_tokens: 50, by_source: { antigravity: 50 } },
  ];
  const me = { rank: 3, user_id: "c", total_tokens: 30, other_tokens: 30, by_source: { cursor: 30 } };
  const pick = (row) => keysOf(boardColumns(sources)).reduce((values, key) => ({ ...values, [key]: row[key] }), {});

  it("give each entry its tokens under the columns' keys, with in other what no column holds", () => {
    const [first, second] = boardRows({ entries, me: null, meLabel: "You", columns: boardColumns(sources) });

    expect(pick(first)).toEqual({ tool_cursor: 0, tool_antigravity: 0, tool_workbuddy: 120, tool_zcode: 340, other_tokens: 7 });
    expect(pick(second)).toEqual({ tool_cursor: 0, tool_antigravity: 50, tool_workbuddy: 0, tool_zcode: 0, other_tokens: 0 });
    // The rest of the entry is as the board sent it.
    expect(first).toMatchObject({ user_id: "a", rank: 1, total_tokens: 467, by_source: entries[0].by_source });
  });

  it("carry the signed-in user's own row from wherever it is on the board", () => {
    const [pinned] = boardRows({ entries, me, meLabel: "You", columns: boardColumns(sources) });

    expect(pinned).toMatchObject({ is_me: true, is_pinned: true, rank: 3, display_name: "You", tool_cursor: 30, tool_zcode: 0, other_tokens: 0 });
  });

  it("put in other, for an entry, what it has under a tool that got no column", () => {
    const narrow = boardColumns([{ source: "zcode", total_tokens: 340 }, { source: "workbuddy", total_tokens: 120 }]);
    const [, second] = boardRows({ entries, me: null, meLabel: "You", columns: narrow });

    expect(second).toMatchObject({ tool_workbuddy: 0, tool_zcode: 0, other_tokens: 50 });
  });

  it("leave an entry that says nothing of its sources with nothing in the columns, and all of it in other", () => {
    const [only] = boardRows({ entries: [{ user_id: "x", rank: 1, total_tokens: 99 }], me: null, meLabel: "You", columns: boardColumns(sources) });

    expect(pick(only)).toMatchObject({ tool_zcode: 0, tool_workbuddy: 0, other_tokens: 99 });
  });

  it("make the rows of a board read by the ten columns as upstream's page makes them", () => {
    expect(boardRows({ entries, me, meLabel: "You", columns: LEADERBOARD_TOKEN_COLUMNS }))
      .toEqual(prependMeRowToPage({ entries, me, meLabel: "You" }));
    // Nothing is copied when there is no row of the reader's own to pin.
    expect(boardRows({ entries, me: null, meLabel: "You", columns: LEADERBOARD_TOKEN_COLUMNS })).toBe(entries);
  });
});

describe("mergeColumnOrder", () => {
  const keys = ["tool_claude", "tool_codex", "tool_zcode", "other_tokens"];

  it("draws the columns in the order that was remembered, then the rest where the board puts them", () => {
    expect(mergeColumnOrder(["tool_zcode", "other_tokens", "tool_claude"], keys)).toEqual(["tool_zcode", "other_tokens", "tool_claude", "tool_codex"]);
  });

  it("carries an order remembered for the ten columns over to the tools", () => {
    expect(mergeColumnOrder(["kimi_tokens", "gpt_tokens", "other_tokens", "claude_tokens"], keys))
      .toEqual(["tool_codex", "other_tokens", "tool_claude", "tool_zcode"]);
  });

  it("is the board's own order when nothing usable was remembered", () => {
    for (const remembered of [null, undefined, "tool_zcode", [1, {}, null]]) {
      expect(mergeColumnOrder(remembered, keys)).toEqual(keys);
    }
  });
});

describe("orderedBoardColumns", () => {
  it("are the board's columns, in the order that was remembered", () => {
    const sources = [{ source: "zcode", total_tokens: 300 }, { source: "codex", total_tokens: 20 }, { source: "claude", total_tokens: 10 }];

    expect(keysOf(orderedBoardColumns(sources, ["tool_zcode", "other_tokens", "tool_claude"])))
      .toEqual(["tool_zcode", "tool_claude", "tool_codex"]);
    expect(orderedBoardColumns(undefined, ["tool_zcode"])).toEqual(LEADERBOARD_TOKEN_COLUMNS);
  });
});
