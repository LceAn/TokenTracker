/**
 * A profile card of a private instance's board: the wide SVG a README or a
 * web page embeds, with a user's tokens, cost, place and the tools they used
 * most over a period.
 *
 * This is the handler half of the function. build-functions.cjs puts
 * upstream's card function in front of it, everything it defines before its
 * own handler — the card's drawing. What is different here is where the
 * figures come from, as for the badge: not a snapshot a job refreshes, but
 * the board, computed from the usage rows each time it is asked for, with
 * each row priced as the account pages price it. The tools it shows are the
 * six upstream's card has room for, counted as the board counts them.
 *
 * Who gets a card follows from who is on the board, as the badge does. As
 * upstream's, this reads no Authorization header.
 *
 * Under its name the card names the site a reader may go to. Upstream's says
 * upstream's own; a private instance is another site, and its address stands
 * there — the one the instance gives the device sign-in, when it gives one.
 */
import { boardWindow, rankedBoard, shownOf } from "self-host-leaderboard-shared";
import type { BoardUser, RankedUser } from "self-host-leaderboard-shared";
import { computeRowCost, getClient } from "self-host-board-pricing";

// The card's own text for its site, as upstream's card writes it.
const UPSTREAM_SITE = ">tokentracker.cc</text>";

function ownSite(): string | null {
  try {
    const dashboard = new URL(Deno.env.get("TOKENTRACKER_DASHBOARD_URL") || "");
    if (dashboard.protocol !== "https:" && dashboard.protocol !== "http:") return null;
    const path = dashboard.pathname.replace(/\/+$/, "");
    return dashboard.host + path;
  } catch {
    return null;
  }
}

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET") return svgResponse(placeholderSvg("method not allowed", "light"), 405, 0);

  const url = new URL(req.url);
  const userId = (url.searchParams.get("user_id") || "").trim().toLowerCase();
  const theme = (url.searchParams.get("theme") || "light").toLowerCase() === "dark" ? "dark" : "light";
  const period = (url.searchParams.get("period") || "total").toLowerCase();

  if (!userId || !isUuid(userId)) {
    return svgResponse(placeholderSvg("bad user_id", theme), 400, 0);
  }
  if (BLOCKED_LEADERBOARD_USER_IDS.has(userId)) {
    return svgResponse(placeholderSvg("not found", theme), 404, 0);
  }
  if (!["week", "month", "total"].includes(period)) {
    return svgResponse(placeholderSvg("bad period", theme), 400, 0);
  }
  if (!Deno.env.get("INSFORGE_BASE_URL")) {
    return svgResponse(placeholderSvg("misconfigured", theme), 500, 0);
  }

  const client = getClient();
  const bounds = boardWindow(period);
  let ranked: RankedUser[];
  let known: Map<string, BoardUser> | null;
  try {
    ({ ranked, known } = await rankedBoard(client, bounds, computeRowCost));
  } catch {
    return svgResponse(placeholderSvg("lookup failed", theme), 502, 0);
  }

  // As for the badge: nobody where who is on the board could not be asked,
  // and off the board by the user's own switch is said apart from not there.
  if (!known) {
    return svgResponse(placeholderSvg("lookup failed", theme), 502, 0);
  }
  const mine = ranked.find((user) => user.user_id === userId) ?? null;
  if (!mine) {
    const off = known.get(userId)?.leaderboard_public === false;
    return svgResponse(placeholderSvg(off ? "profile is private" : "not found", theme), off ? 403 : 404, 0);
  }

  // What the card draws, from the user's row and what the board shows of them.
  // The board is asked for the moment; its answer is the card's own.
  const row: SnapshotRow = {
    user_id: mine.user_id,
    display_name: shownOf(known.get(mine.user_id)).display_name,
    rank: mine.rank,
    total_tokens: mine.total_tokens,
    // The cost to the cent, as the list gives it.
    estimated_cost_usd: Math.round(mine.estimated_cost_usd * 100) / 100,
    gpt_tokens: mine.bySource.gpt_tokens ?? 0,
    claude_tokens: mine.bySource.claude_tokens ?? 0,
    gemini_tokens: mine.bySource.gemini_tokens ?? 0,
    cursor_tokens: mine.bySource.cursor_tokens ?? 0,
    hermes_tokens: mine.bySource.hermes_tokens ?? 0,
    copilot_tokens: mine.bySource.copilot_tokens ?? 0,
    is_public: true,
    generated_at: new Date().toISOString(),
  };

  let svg = renderProfileCard({ row, theme, period });
  const site = ownSite();
  if (site && svg.includes(UPSTREAM_SITE)) {
    svg = svg.replace(UPSTREAM_SITE, `>${escapeXml(site)}</text>`);
  }
  return svgResponse(svg, 200, 60);
}
