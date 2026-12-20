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
  // The badge worn as a title, and the tier it is held at (step 21). Absent
  // for a user who wears none, and on an instance without the step.
  badge_title?: { id: string; tier: number } | null;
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

// Where a tool's tokens are counted on a board entry, as upstream's board
// counts them for the tools it had columns for.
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

// The tools whose tokens upstream's board counted under a column of their own
// before it ranked tools by use (report-public.ts, agentColumns). A board may
// be asked for one of them by name, and "other" is among them.
export const TOOL_COLUMNS: ReadonlyMap<string, string> = new Map([
  ["codex", "gpt_tokens"], ["claude", "claude_tokens"], ["gemini", "gemini_tokens"],
  ["cursor", "cursor_tokens"], ["kiro", "kiro_tokens"], ["copilot", "copilot_tokens"],
  ["kimi", "kimi_tokens"], ["opencode", "opencode_tokens"], ["openclaw", "openclaw_tokens"],
  ["hermes", "hermes_tokens"], ["other", "other_tokens"],
]);

// A few sources go by another name on a board (report-refresh.ts).
const TOOL_NAMES: Record<string, string> = { kilocode: "kilo-code", deepseek: "dsh", "kimi-code": "kimi" };

/** The names a board may be asked for a tool by, as the dashboard's catalog has them. */
export const TOOL_NAME_PATTERN = /^(?:pi-|prime-agent-)?[a-z0-9][a-z0-9_-]{0,63}$/;

/** Whether a name stands for a tool: none of these is one. */
export function isToolName(name: string): boolean {
  return TOOL_NAME_PATTERN.test(name) && !["other", "unknown", "constructor", "prototype"].includes(name);
}

/** A usage row's source under the name its tool goes by; a row that names no tool is "other". */
export function boardSource(source: unknown): string {
  const text = typeof source === "string" ? source.trim().toLowerCase() : "";
  const at = text.indexOf("@");
  const own = at < 0 ? text : text.slice(0, at).trim();
  const name = TOOL_NAMES[own] || own;
  return isToolName(name) ? name : "other";
}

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
    const tool = boardSource(row.source);
    const column = SOURCE_COLUMNS[tool] ?? "other_tokens";
    user.bySource[column] = (user.bySource[column] || 0) + tokens;
    user.sources[tool] = (user.sources[tool] || 0) + tokens;
    user.total_tokens += tokens;
    user.estimated_cost_usd += priceRow(row);
  }
  return [...byUser.values()]
    .filter((user) => user.total_tokens > 0)
    .sort((a, b) => b.total_tokens - a.total_tokens || (a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0));
}

/** The tokens a user spent on one tool; "other" is what names no tool, as on the entry's columns. */
export function toolTokens(user: RankedUser, tool: string): number {
  return user.sources?.[tool] || 0;
}

/** A user's tokens by tool, each under its own name, as a board entry carries them (`tool_tokens`). "other" is not a tool. */
export function toolTokensOf(user: RankedUser): Record<string, number> {
  const tokens: Record<string, number> = {};
  for (const [tool, count] of Object.entries(user.sources || {})) {
    if (tool !== "other" && count > 0) tokens[tool] = count;
  }
  return tokens;
}

/**
 * Every tool on a board with its tokens over the whole board and the number of
 * users who used it, the largest first and ties by name: the board's catalog
 * of tools (`tools`), of which the dashboard's tool strip and its columns are
 * made. It counts the users on the board only, and all of them, whichever page
 * was asked for.
 */
export function boardTools(ranked: RankedUser[]): { source: string; tokens: number; users: number }[] {
  const totals = new Map<string, { tokens: number; users: number }>();
  for (const user of ranked) {
    for (const [tool, count] of Object.entries(toolTokensOf(user))) {
      const total = totals.get(tool) || { tokens: 0, users: 0 };
      total.tokens += count;
      total.users += 1;
      totals.set(tool, total);
    }
  }
  return [...totals]
    .map(([source, { tokens, users }]) => ({ source, tokens, users }))
    .sort((a, b) => b.tokens - a.tokens || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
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

/**
 * The name, picture, link and title a board entry or a profile shows for a
 * user. The title is the badge worn (step 21): a badge like the ones an entry
 * lists, so it is shown for a user without a name as those are.
 */
export function shownOf(user: BoardUser | undefined): { display_name: string; avatar_url: string | null; github_url: string | null; is_anonymous: boolean; badge_title: { id: string; tier: number } | null } {
  const is_anonymous = Boolean(user?.leaderboard_anonymous);
  const title = user?.badge_title;
  return {
    display_name: is_anonymous || !user?.display_name ? ANONYMOUS_NAME : user.display_name,
    avatar_url: is_anonymous ? null : user?.avatar_url || null,
    // Anonymous goes before the link: a name hidden is not linked either.
    github_url: !is_anonymous && user?.show_github_url ? user?.github_url || null : null,
    is_anonymous,
    // Only what is worn at a tier it is held at; the database says so, and anything else is none.
    badge_title: title && typeof title.id === "string" && title.id && Number(title.tier) >= 1
      ? { id: title.id, tier: Number(title.tier) }
      : null,
  };
}

// ── The achievements the server works out ───────────────────────────────────

// The twelve badges the official cloud computes are computed on the instance
// too (step 20): by the database, over the usage the board ranks, with
// upstream's thresholds and its rules — a tier only moves up, a badge once
// earned stays earned. There is no job to keep them current: the database
// works them out when asked, and only if the usage changed since the last
// time or the last time is older than this, so that they are current by the
// next ask without being computed for every ask.
export const BADGE_MAX_AGE_SECONDS = 600;

// One of a user's badges on a board entry: which, and at what tier.
export interface BoardBadge { id: string; tier: number }

// What a board entry shows of a user's achievements: the best three, and how
// many are earned in all.
export interface BoardBadges { badges: BoardBadge[]; badge_count: number }

// A badge as the database keeps it, for the user it is about: the value it
// was earned by, the thresholds, and when each tier was first reached.
export interface BadgeRow {
  id: string;
  tier: number;
  metric_value: number | string;
  thresholds: (number | string)[];
  lower_is_better: boolean;
  next_threshold: number | string | null;
  achieved: Record<string, string | null>;
  serials: Record<string, number | string | null>;
  meta: Record<string, unknown>;
  updated_at: string;
}

/**
 * Makes sure the badges are current: asks the database to work them out,
 * which it does only when it has reason to (see BADGE_MAX_AGE_SECONDS). While
 * another ask is having them computed it returns at once.
 *
 * Returns false when the ask was not answered — an instance that has not run
 * step 20 among them, where there is no such function. The callers go on to
 * read what is kept, which is nothing there: a board shows no badges rather
 * than failing.
 */
export async function refreshBadges(client: BoardClient): Promise<boolean> {
  const { error } = await client.database.rpc("self_host_badges_refresh", { p_max_age_s: BADGE_MAX_AGE_SECONDS });
  return !error;
}

const none = (): BoardBadges => ({ badges: [], badge_count: 0 });

/**
 * The achievements of the given users as a board entry shows them: the best
 * three by tier, then the catalog's order, and how many are earned in all. A
 * user with none earned, or not among the users asked for, is not in the map.
 * An answer that cannot be read is no answer: an empty map, never a throw.
 */
export async function boardBadges(client: BoardClient, userIds: string[]): Promise<Map<string, BoardBadges>> {
  const badges = new Map<string, BoardBadges>();
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return badges;
  let data: unknown; let error: unknown; let failed = false;
  try {
    ({ data, error } = await client.database.rpc("user_badges_compact", { p_user_ids: ids }));
  } catch { failed = true; }
  if (failed || error || !data || typeof data !== "object" || Array.isArray(data)) return badges;
  for (const [userId, entry] of Object.entries(data as Record<string, { badges?: BoardBadge[]; badge_count?: number } | null>)) {
    badges.set(userId, { badges: Array.isArray(entry?.badges) ? entry.badges : [], badge_count: number(entry?.badge_count) });
  }
  return badges;
}

/** A user's achievements as a board entry shows them: none until one is earned. */
export function badgesOf(badges: Map<string, BoardBadges>, userId: string): BoardBadges {
  return badges.get(userId) ?? none();
}

/**
 * A user's badges in full, as the profile page and their own badge view read
 * them: every badge with the ones not earned yet when the user asks for their
 * own (`includeUnearned`), else the earned ones alone. An answer that cannot
 * be read is no answer: an empty list, never a throw.
 */
export async function userBadges(client: BoardClient, userId: string, includeUnearned: boolean): Promise<BadgeRow[]> {
  let data: unknown; let error: unknown; let failed = false;
  try {
    ({ data, error } = await client.database.rpc("user_badges_full", { p_user_id: userId, p_include_unearned: includeUnearned }));
  } catch { failed = true; }
  return failed || error || !Array.isArray(data) ? [] : (data as BadgeRow[]);
}

// ── What the instance withholds ─────────────────────────────────────────────

// A badge the instance gives no tier of while the board is too small for it to
// mean anything (step 21): the badge of places, while fewer users than its
// lowest threshold names are on the board. A page is told, to say why the
// badge stays locked.
export interface WithheldBadge { id: string; minimum_users: number }

/** The database's answer about what is withheld, with anything in it that is not such a badge left out. */
export function withheldOf(value: unknown): WithheldBadge[] {
  if (!Array.isArray(value)) return [];
  const withheld: WithheldBadge[] = [];
  for (const row of value as { id?: unknown; minimum_users?: unknown }[]) {
    const minimum = Number(row?.minimum_users);
    if (typeof row?.id === "string" && row.id && Number.isFinite(minimum) && minimum >= 1) {
      withheld.push({ id: row.id, minimum_users: Math.round(minimum) });
    }
  }
  return withheld;
}

/**
 * What the instance withholds. Nothing where the instance has not run the step
 * that withholds anything or did not answer, as nothing is withheld there.
 */
export async function withheldBadges(client: BoardClient): Promise<WithheldBadge[]> {
  let data: unknown; let error: unknown; let failed = false;
  try {
    ({ data, error } = await client.database.rpc("self_host_badge_gate", {}));
  } catch { failed = true; }
  if (failed || error || !Array.isArray(data)) return [];
  return withheldOf(data);
}

// ── What a user wears ───────────────────────────────────────────────────────

// What a user wears of their badges (step 21): the one worn as a title beside
// their name, and the ones — at most six, in the order chosen — to show first
// on their profile. The database keeps both, decides what may be worn (a badge
// its user holds), and names the tier each is held at.
export interface WornBadges { badge_title: BoardBadge | null; showcase: BoardBadge[] }

/** The database's answer about what a user wears, with anything in it that is not a badge worn left out. */
export function wornOf(value: unknown): WornBadges {
  const worn = (badge: unknown): BoardBadge | null => {
    if (!badge || typeof badge !== "object") return null;
    const { id, tier } = badge as { id?: unknown; tier?: unknown };
    return typeof id === "string" && id && Number(tier) >= 1 ? { id, tier: Number(tier) } : null;
  };
  const row = (value && typeof value === "object" ? value : {}) as { badge_title?: unknown; showcase?: unknown };
  return {
    badge_title: worn(row.badge_title),
    showcase: Array.isArray(row.showcase) ? row.showcase.map(worn).filter((badge): badge is BoardBadge => badge !== null) : [],
  };
}

/**
 * What the given user wears. Null where the instance has not run the step
 * that keeps it or did not answer: nothing is shown of it then, and nothing
 * may be saved.
 */
export async function wornBadges(client: BoardClient, userId: string): Promise<WornBadges | null> {
  let data: unknown; let error: unknown; let failed = false;
  try {
    ({ data, error } = await client.database.rpc("self_host_badge_profile", { p_user_id: userId }));
  } catch { failed = true; }
  if (failed || error || !data || typeof data !== "object") return null;
  return wornOf(data);
}

/**
 * Makes sure the badges are current and returns what the board shows of the
 * given users' achievements. Nothing here throws: the database may be short
 * of the step that computes them or unreachable for a moment, and a board
 * is shown without badges all the same.
 */
export async function currentBoardBadges(client: BoardClient, userIds: string[]): Promise<Map<string, BoardBadges>> {
  try {
    await refreshBadges(client);
    return await boardBadges(client, userIds);
  } catch {
    return new Map();
  }
}
