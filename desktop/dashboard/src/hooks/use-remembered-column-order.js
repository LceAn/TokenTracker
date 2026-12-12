import { useCallback, useState } from "react";
import { COLUMN_ORDER_KEY, mergeColumnOrder } from "../lib/leaderboard-board";

function readStored() {
  try {
    const raw = window.localStorage.getItem(COLUMN_ORDER_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((key) => typeof key === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The order a reader dragged the leaderboard's columns into, as it is
 * remembered; the columns of a board are put in it by orderedBoardColumns.
 *
 * The columns differ from one board to the next — a week has fewer tools than
 * everything — so, unlike useColumnOrder, nothing is dropped from what is
 * remembered: a column that is not on this board keeps its place for when it
 * is on the next.
 */
export function useRememberedColumnOrder() {
  const [remembered, setRemembered] = useState(readStored);

  const reorder = useCallback((activeKey, overKey, keys) => {
    if (!activeKey || !overKey || activeKey === overKey) return;
    setRemembered((prev) => {
      const current = mergeColumnOrder(prev, keys);
      const from = current.indexOf(activeKey);
      const to = current.indexOf(overKey);
      if (from === -1 || to === -1) return prev;
      const next = current.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      // What is remembered and not on this board stays, after the board's columns.
      const kept = [...next, ...prev.filter((key) => !next.includes(key))];
      try {
        window.localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(kept));
      } catch {
        /* quota / privacy mode — ignore */
      }
      return kept;
    });
  }, []);

  return { remembered, reorder };
}
