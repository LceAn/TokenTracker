/**
 * The leaderboard of a private instance, as its list and its profile pages
 * both read it.
 *
 * The database does the counting: one row per user, source, model and
 * pricing tier over a window, for every user with usage in it. This ranks the
 * users by tokens, keeps the ones that are on the board — each by their own
 * switch, read with every request — and names what the board shows of them.
 * The caller prices a row, with the pricing the account pages use, so a
 * user's place on the board agrees with what their own account page shows.
 *
 * Nothing is kept from one request to the next: the board is computed from
 * the usage rows the moment it is asked for, with no snapshot to refresh.
 */

export interface BoardRow {
  user_id: string;
  source: string;
  model: string;
  pricing_tier?: string | null;
  total_tokens: number | string | null;
  input_tokens: number | string | null;
  output_tokens: number | string | null;
  cached_input_tokens: number | string | null;
  cache_creation_input_tokens: number | string | null;
  reasoning_output_tokens: number | string | null;
  total_cost_usd?: number | string | null;
}

export interface RankedUser {
  user_id: string;
  rank: number;
  total_tokens: number;
  estimated_cost_usd: number;
  // A source's tokens, under the column a board entry carries them in.
  bySource: Record<string, number>;
  // The same tokens under each source's own name, every source there is, so
  // that a dashboard can lay out a column per tool itself instead of reading
  // the ten columns above, where the rest of the tools are one "other".
  sources: Record<string, number>;
}

export interface BoardUser {
  user_id: string;
  leaderboard_public: boolean;
  leaderboard_anonymous: boolean;
  github_url: string | null;
  show_github_url: boolean;
  display_name: string | null;
  avatar_url: string | null;
}

export interface BoardWindow {
  from_day: string;
  to_day: string;
  // Instants: from the start of the first day up to, not including, the day after the last.
  from: string;
  to: string;
}

// The part of the InsForge client the board reads through.
export interface BoardClient {
  database: { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data?: unknown; error?: { message?: string } | null }> };
}

// Where a source's tokens are counted on a board entry, as upstream's board
// counts them.
const SOURCE_COLUMNS: Record<string, string> = {
  codex: "gpt_tokens",
  claude: "claude_tokens",
  gemini: "gemini_tokens",
  cursor: "cursor_tokens",
  opencode: "opencode_tokens",
  openclaw: "openclaw_tokens",
  hermes: "hermes_tokens",
  kiro: "kiro_tokens",
  copilot: "copilot_tokens",
  "pi-github-copilot": "copilot_tokens",
  "pi-copilot": "copilot_tokens",
  "pi-anthropic": "claude_tokens",
  kimi: "kimi_tokens",
};

// The boards the dashboard asks for: a week, a month, and everything.
export const BOARD_PERIODS = ["week", "month", "total"];

/** The period a board is asked for, or a week's when the ask is none of them. */
export function boardPeriod(asked: string | null | undefined): string {
  return asked && BOARD_PERIODS.includes(asked) ? asked : "week";
}

const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return dayOf(date);
}

/**
 * The window a board is ranked over. A week starts on Monday and a month is a
 * calendar month, by the UTC date, as the dashboard's own date ranges have
 * them; "total" is everything ever uploaded.
 */
export function boardWindow(period: string, now: Date = new Date()): BoardWindow {
  const today = dayOf(now);
  let from_day = "1970-01-01";
  if (period === "week") {
    from_day = addDays(today, -((now.getUTCDay() + 6) % 7));
  } else if (period === "month") {
    from_day = `${today.slice(0, 7)}-01`;
  }
  return { from_day, to_day: today, from: `${from_day}T00:00:00Z`, to: `${addDays(today, 1)}T00:00:00Z` };
}

const number = (value: unknown): number => Number(value) || 0;

/** A usage row's source under its own name; a row that names no tool is "other". */
export function boardSource(source: unknown): string {
  const name = typeof source === "string" ? source.trim().toLowerCase() : "";
  return name && name !== "unknown" ? name : "other";
}

/**
 * Ranks every user with usage in a window by tokens, the one with more first
 * and ties by their id so the order holds from one ask to the next. A user
 * with no tokens in the window is not ranked. No place is given here: places
 * are given once the users that turned the board off are left out.
 */
export function rankRows(rows: BoardRow[], priceRow: (row: BoardRow) => number): RankedUser[] {
  const byUser = new Map<string, RankedUser>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = String(row?.user_id || "");
    if (!id) continue;
    let user = byUser.get(id);
    if (!user) {
      user = { user_id: id, rank: 0, total_tokens: 0, estimated_cost_usd: 0, bySource: {}, sources: {} };
      byUser.set(id, user);
    }
    const tokens = number(row.total_tokens);
    const column = SOURCE_COLUMNS[row.source] ?? "other_tokens";
    user.bySource[column] = (user.bySource[column] || 0) + tokens;
    const source = boardSource(row.source);
    user.sources[source] = (user.sources[source] || 0) + tokens;
    user.total_tokens += tokens;
    user.estimated_cost_usd += priceRow(row);
  }
  return [...byUser.values()]
    .filter((user) => user.total_tokens > 0)
    .sort((a, b) => b.total_tokens - a.total_tokens || (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));
}

/**
 * Every source on a board with its tokens over the whole board, the largest
 * first and ties by name: what the board's columns are made of. It counts the
 * users on the board only, and all of them, whichever page was asked for.
 */
export function boardSources(ranked: RankedUser[]): { source: string; total_tokens: number }[] {
  const totals = new Map<string, number>();
  for (const user of ranked) {
    for (const [source, tokens] of Object.entries(user.sources || {})) {
      if (tokens > 0) totals.set(source, (totals.get(source) || 0) + tokens);
    }
  }
  return [...totals]
    .map(([source, total_tokens]) => ({ source, total_tokens }))
    .sort((a, b) => b.total_tokens - a.total_tokens || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
}

/**
 * Asks the database for a window's rows and ranks the users on the board:
 * every user with usage in the window, by tokens, without the ones that
 * turned the board off.
 *
 * Nothing is kept from one request to the next — the bundle's code runs anew
 * inside every request — so a user that turns the board off has left it by
 * the next ask, one that turns it back on is on it just as soon, and an
 * account that is gone leaves with its usage.
 *
 * Returns the users in the order of the board, each with its place, and what
 * the board shows of them. `known` is null when that could not be read, and
 * then nobody is left out: a board that cannot ask who is on it shows them
 * all, without names, rather than none.
 */
export async function rankedBoard(
  client: BoardClient,
  window: BoardWindow,
  priceRow: (row: BoardRow) => number,
): Promise<{ ranked: RankedUser[]; known: Map<string, BoardUser> | null }> {
  const { data, error } = await client.database.rpc("self_host_leaderboard_rows", { p_from: window.from, p_to: window.to });
  if (error) throw new Error(error.message || "Failed to fetch the board");
  const counted = rankRows((Array.isArray(data) ? data : []) as BoardRow[], priceRow);
  const known = await boardUsers(client, counted.map((user) => user.user_id));
  const ranked = known ? counted.filter((user) => known.get(user.user_id)?.leaderboard_public) : counted;
  ranked.forEach((user, index) => {
    user.rank = index + 1;
  });
  return { ranked, known };
}

/**
 * What the board shows of the given users: whether each is on it, whether
 * each goes without a name, and the name, picture and link to show. A user
 * that is not in the answer does not exist as an account any more.
 *
 * Names are a courtesy. A board whose users cannot be named still lists them,
 * without names, so a failure here is returned as no answer rather than as an
 * empty board: null.
 */
export async function boardUsers(client: BoardClient, userIds: string[]): Promise<Map<string, BoardUser> | null> {
  const known = new Map<string, BoardUser>();
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return known;
  const { data, error } = await client.database.rpc("self_host_leaderboard_users", { p_user_ids: ids });
  if (error || !Array.isArray(data)) return null;
  for (const row of data as BoardUser[]) {
    if (row?.user_id) known.set(String(row.user_id), row);
  }
  return known;
}

// A user is named "Anonymous" on the board when they asked to go without a
// name, and the dashboard shows that name as its own word for it. One without
// any name to show is shown the same way.
export const ANONYMOUS_NAME = "Anonymous";

/** The name, picture and link a board entry or a profile shows for a user. */
export function shownOf(user: BoardUser | undefined): { display_name: string; avatar_url: string | null; github_url: string | null; is_anonymous: boolean } {
  const is_anonymous = Boolean(user?.leaderboard_anonymous);
  return {
    display_name: is_anonymous || !user?.display_name ? ANONYMOUS_NAME : user.display_name,
    avatar_url: is_anonymous ? null : user?.avatar_url || null,
    // Anonymous goes before the link: a name hidden is not linked either.
    github_url: !is_anonymous && user?.show_github_url ? user?.github_url || null : null,
    is_anonymous,
  };
}
