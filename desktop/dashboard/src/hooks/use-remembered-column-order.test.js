import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { COLUMN_ORDER_KEY, orderedBoardColumns } from "../lib/leaderboard-board";
import { useRememberedColumnOrder } from "./use-remembered-column-order.js";

const stored = () => JSON.parse(window.localStorage.getItem(COLUMN_ORDER_KEY));
const toolsOf = (sources, remembered) => orderedBoardColumns(sources, remembered).map((column) => column.tool);
const week = [{ source: "zcode", total_tokens: 300 }, { source: "codex", total_tokens: 20 }, { source: "claude", total_tokens: 10 }];

describe("useRememberedColumnOrder", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("remembers the order the columns are dragged into, for the board they were dragged on", () => {
    const { result } = renderHook(() => useRememberedColumnOrder());
    const keys = orderedBoardColumns(week, result.current.remembered).map((column) => column.key);

    act(() => { result.current.reorder("tool_zcode", "tool_claude", keys); });

    expect(stored()).toEqual(["tool_codex", "tool_claude", "tool_zcode"]);
    expect(toolsOf(week, result.current.remembered)).toEqual(["codex", "claude", "zcode"]);
  });

  it("keeps what is remembered for a column that is not on this board, for when it is on the next", () => {
    // Dragged on a board that had Antigravity.
    window.localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["tool_zcode", "tool_antigravity", "tool_codex"]));
    const { result } = renderHook(() => useRememberedColumnOrder());
    const keys = orderedBoardColumns(week, result.current.remembered).map((column) => column.key);

    act(() => { result.current.reorder("tool_codex", "tool_zcode", keys); });

    expect(stored()).toEqual(["tool_codex", "tool_zcode", "tool_claude", "tool_antigravity"]);
  });

  it("carries an order remembered for the ten columns over to the tools", () => {
    window.localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["gpt_tokens", "other_tokens", "claude_tokens"]));
    const { result } = renderHook(() => useRememberedColumnOrder());

    expect(toolsOf(week, result.current.remembered)).toEqual(["codex", "claude", "zcode"]);
  });

  it("is no drag when a column is dropped on itself, on nothing, or outside the board", () => {
    const { result } = renderHook(() => useRememberedColumnOrder());
    const keys = ["tool_claude", "tool_codex", "tool_zcode"];

    act(() => { result.current.reorder("tool_zcode", "tool_zcode", keys); });
    act(() => { result.current.reorder("tool_zcode", undefined, keys); });
    act(() => { result.current.reorder("tool_zcode", "tool_kiro", keys); });

    expect(result.current.remembered).toEqual([]);
    expect(stored()).toBeNull();
  });
});
