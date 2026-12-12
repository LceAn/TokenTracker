/**
 * The leaderboard list of a private instance.
 *
 * This is the handler half of the function. build-functions.cjs puts
 * upstream's profile function in front of it, everything that function
 * defines before its own handler — the pricing above all — so the rows the
 * database counts are priced exactly as the account pages price them. What
 * the list and a profile share is in leaderboard.ts, reached by the name the
 * build gives it.
 *
 * Upstream's list reads a snapshot that a separate job refreshes. A private
 * instance has no job: the board is computed from the usage rows each time it
 * is asked for, and only the users on it are in it. A user that turned the
 * board off is not in the list, has no `me`, and is not counted — whoever
 * asks, and whatever id they pass for themselves.
 *
 * As upstream's list, this reads no Authorization header: the id passed for
 * the signed-in user only marks their row. InsForge's gateway answers a bad
 * token with an opaque 500 before a function runs, and a board must open for
 * everybody.
 */
import { boardPeriod, boardSources, boardWindow, rankedBoard, shownOf } from "self-host-leaderboard-shared";
import type { BoardUser, BoardWindow, RankedUser } from "self-host-leaderboard-shared";

const TOKEN_COLUMNS = [
  "gpt_tokens", "claude_tokens", "gemini_tokens", "cursor_tokens", "opencode_tokens", "openclaw_tokens",
  "hermes_tokens", "kiro_tokens", "copilot_tokens", "kimi_tokens", "other_tokens",
];

function boardJson(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      // The board is computed for the ask; an answer kept by a browser or a
      // CDN would show a place that is no longer there.
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "CDN-Cache-Control": "no-store",
    },
  });
}

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET") return boardJson({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const period = boardPeriod(url.searchParams.get("period"));
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "20") || 20, 1), 100);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0") || 0, 0);
  const requestedUserId = url.searchParams.get("user_id") || url.searchParams.get("userId") || null;

  const client = getClient();
  const now = new Date();
  const window: BoardWindow = boardWindow(period, now);
  let ranked: RankedUser[]; let known: Map<string, BoardUser> | null;
  try {
    ({ ranked, known } = await rankedBoard(client, window, computeRowCost));
  } catch {
    return boardJson({ error: "Failed to fetch leaderboard" }, 500);
  }
  const page = ranked.slice(offset, offset + limit);
  // The signed-in user's row comes from wherever it is on the board, not only
  // from the page asked for.
  const me = requestedUserId ? ranked.find((user) => user.user_id === requestedUserId) ?? null : null;

  const entryOf = (user: RankedUser) => {
    const tokens: Record<string, number> = {};
    for (const column of TOKEN_COLUMNS) tokens[column] = user.bySource[column] || 0;
    return {
      user_id: user.user_id,
      period,
      from_day: window.from_day,
      to_day: window.to_day,
      rank: user.rank,
      ...tokens,
      // The same tokens by the source's own name, for a dashboard that lays
      // out its own columns; the columns above stay for the ones that read them.
      by_source: user.sources,
      total_tokens: user.total_tokens,
      estimated_cost_usd: Math.round(user.estimated_cost_usd * 100) / 100,
      ...shownOf(known?.get(user.user_id)),
      is_public: true,
      generated_at: now.toISOString(),
    };
  };
  // Achievements and Pro marks are the official cloud's; neither is shown here.
  const shown = (user: RankedUser) => ({ ...entryOf(user), badges: [], badge_count: 0, pro_active: false, is_me: Boolean(me) && me.user_id === user.user_id });

  return boardJson({
    entries: page.map(shown),
    me: me ? shown(me) : null,
    total_entries: ranked.length,
    total_pages: Math.ceil(ranked.length / limit),
    // Every source on the whole board, so a dashboard knows its columns
    // without having to turn every page.
    sources: boardSources(ranked),
    from: window.from_day,
    to: window.to_day,
    generated_at: now.toISOString(),
  });
}
