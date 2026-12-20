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
 *
 * The achievements an entry shows are the official cloud's twelve, worked out
 * by the instance from the usage it holds (step 20): the list makes sure they
 * are current, then asks for the best three of each user on the page and of
 * the signed-in user's. They are read as a courtesy — a list that cannot get
 * them is still a list, without badges. A Pro mark is the official cloud's
 * alone, and is not shown. An entry also carries the badge a user wears as a
 * title (`badge_title`: the badge and the tier it is held at, null for
 * none; step 21), wherever it carries the name it shows.
 *
 * A dashboard since upstream v1.5.56 asks for more than the list (report-public.ts):
 *   tools=1        each entry's tokens by tool (`tool_tokens`), and every tool
 *                  on the board (`tools`: its tokens and how many used it)
 *   agent=<tool>   a board of that tool alone, ranked by what each user spent
 *                  on it; without tools=1 the entries are the short form
 * A tool that nobody on the board used and that had no column of its own is
 * not known here: asked for by itself it is refused, as upstream does, and
 * asked for with the tools it is an empty board.
 *
 * What the list had before, each entry's tokens under the fixed columns and by
 * the tool's own name (`by_source`), and the board's `sources`, stays in every
 * answer for the dashboards released before, which ask for neither of the two.
 */
import {
  BOARD_PERIODS, TOOL_COLUMNS, TOOL_NAME_PATTERN, badgesOf, boardPeriod, boardSources, boardTools, boardWindow,
  currentBoardBadges, rankedBoard, shownOf, toolTokens, toolTokensOf,
} from "self-host-leaderboard-shared";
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
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "20") || 20, 1), 100);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0") || 0, 0);
  const requestedUserId = url.searchParams.get("user_id") || url.searchParams.get("userId") || null;
  const includeTools = url.searchParams.get("tools") === "1";
  // A board of one tool: `null` when none was asked for, the name otherwise, whatever it is.
  const agent = url.searchParams.get("agent");
  const askedPeriod = url.searchParams.get("period") || "week";
  // As upstream: a tool's board is asked for by a name that can be one and for one of the three periods.
  if (agent !== null && (!TOOL_NAME_PATTERN.test(agent) || !BOARD_PERIODS.includes(askedPeriod))) {
    return boardJson({ error: "Unknown leaderboard agent or period" }, 400);
  }
  const period = boardPeriod(askedPeriod);

  const client = getClient();
  const now = new Date();
  const window: BoardWindow = boardWindow(period, now);
  let ranked: RankedUser[]; let known: Map<string, BoardUser> | null;
  try {
    ({ ranked, known } = await rankedBoard(client, window, computeRowCost));
  } catch {
    return boardJson({ error: "Failed to fetch leaderboard" }, 500);
  }

  // What the board shows of a user, and the entry the list has always had.
  const entryOf = (user: RankedUser, rank: number) => {
    const tokens: Record<string, number> = {};
    for (const column of TOKEN_COLUMNS) tokens[column] = user.bySource[column] || 0;
    return {
      user_id: user.user_id,
      period,
      from_day: window.from_day,
      to_day: window.to_day,
      rank,
      ...tokens,
      // The same tokens by the tool's own name, for a dashboard that lays
      // out its own columns; the columns above stay for the ones that read them.
      by_source: user.sources,
      total_tokens: user.total_tokens,
      estimated_cost_usd: Math.round(user.estimated_cost_usd * 100) / 100,
      ...shownOf(known?.get(user.user_id)),
      is_public: true,
      generated_at: now.toISOString(),
    };
  };
  // One tool's board: the users on the board who used it, the one with more first.
  const board = agent === null ? ranked : ranked
    .filter((user) => toolTokens(user, agent) > 0)
    .sort((a, b) => toolTokens(b, agent) - toolTokens(a, agent) || (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));
  const total = board.length;
  // A tool with no column of the old list and no use on the board is not one
  // this instance knows — said so unless the tools were asked for as well.
  if (agent !== null && !includeTools && !total && !TOOL_COLUMNS.has(agent)) {
    return boardJson({ error: "Unknown leaderboard agent or period" }, 400);
  }
  // A place on the board asked for, which for one tool is its own board.
  const placeOf = (user: RankedUser) => board.indexOf(user) + 1;
  const page = board.slice(offset, offset + limit);
  // The signed-in user's row comes from wherever it is on the board, not only
  // from the page asked for.
  const mine = requestedUserId ? board.find((user) => user.user_id === requestedUserId) ?? null : null;

  // Each one's achievements, for the page asked for and for the signed-in
  // user's row; nobody else's are read. A Pro mark is the official cloud's
  // alone, and is not shown.
  const badges = await currentBoardBadges(client, [...page, ...(mine ? [mine] : [])].map((user) => user.user_id));
  const shown = (user: RankedUser, rank: number) =>
    ({ ...entryOf(user, rank), ...badgesOf(badges, user.user_id), pro_active: false });

  /** One user's entry, in the form the ask was made in. */
  const entryOfAsk = (user: RankedUser): Record<string, unknown> => {
    const rank = placeOf(user);
    if (agent === null) return { ...shown(user, rank), ...(includeTools ? { tool_tokens: toolTokensOf(user) } : {}) };
    const tokens = toolTokens(user, agent);
    if (!includeTools) {
      // The short form, as upstream keeps it for the clients that had it.
      const { display_name, avatar_url, is_anonymous, badge_title } = shownOf(known?.get(user.user_id));
      return {
        rank, user_id: user.user_id, is_public: true, display_name, avatar_url, is_anonymous, badge_title,
        total_tokens: tokens, estimated_cost_usd: null, ...badgesOf(badges, user.user_id), pro_active: false,
      };
    }
    // In full: the tool's tokens are the entry's, and all the user's tokens follow.
    return {
      ...shown(user, rank), total_tokens: tokens, all_tokens: user.total_tokens,
      estimated_cost_usd: null, tool_tokens: toolTokensOf(user),
    };
  };
  const entries = page.map((user) => ({ ...entryOfAsk(user), is_me: mine?.user_id === user.user_id }));
  const me = mine ? { ...entryOfAsk(mine), is_me: true } : null;

  return boardJson({
    ...(agent !== null ? { agent } : {}),
    ...(includeTools ? { tools: boardTools(ranked) } : {}),
    entries,
    me,
    total_entries: total,
    total_pages: Math.ceil(total / limit),
    // Every tool on the whole board under the form the list had before, so a
    // dashboard knows its columns without having to turn every page.
    sources: boardSources(ranked),
    from: window.from_day,
    to: window.to_day,
    generated_at: now.toISOString(),
  });
}
