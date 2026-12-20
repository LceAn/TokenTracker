/**
 * A README badge of a private instance's board: a shields.io-style SVG with a
 * user's tokens, cost or place over a period.
 *
 * This is the handler half of the function. build-functions.cjs puts
 * upstream's badge function in front of it, everything it defines before its
 * own handler — the badge's drawing and the forms of the figures. What is
 * different here is where the figures come from. Upstream reads a snapshot a
 * job refreshes; a private instance has no job: the board is computed from
 * the usage rows each time it is asked for, and the badge shows what the
 * user's row there shows, priced as the account pages price a row.
 *
 * Who gets a badge follows from who is on the board, as the profile pages
 * do. A user that turned the board off is not on it, and their badge says so,
 * as upstream's does for a private profile; one the board has no row for has
 * none at all. Where the board cannot be asked who is on it, nobody gets one,
 * as a profile page then opens for nobody. As upstream's, this reads no
 * Authorization header: a badge is asked for by an <img>, which sends none,
 * and the gateway would answer a stale token with an opaque error before the
 * function ran.
 */
import { boardWindow, rankedBoard, shownOf } from "self-host-leaderboard-shared";
import type { BoardUser, RankedUser } from "self-host-leaderboard-shared";
import { computeRowCost, getClient } from "self-host-board-pricing";

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "GET") {
    return svgResponse(renderErrorBadge("tokentracker", "method"), 405, 0);
  }

  const url = new URL(req.url);
  const userId = (url.searchParams.get("user_id") || "").trim().toLowerCase();
  const metric = (url.searchParams.get("metric") || "tokens").toLowerCase();
  const period = (url.searchParams.get("period") || "total").toLowerCase();
  const style = (url.searchParams.get("style") || "flat").toLowerCase() === "flat-square"
    ? "flat-square"
    : "flat";
  const compact = url.searchParams.get("compact") !== "0";
  const customLabel = url.searchParams.get("label");
  const customColor = url.searchParams.get("color");

  if (!userId || !isUuid(userId)) {
    return svgResponse(renderErrorBadge("tokentracker", "bad user_id"), 400, 0);
  }
  if (BLOCKED_LEADERBOARD_USER_IDS.has(userId)) {
    return svgResponse(renderErrorBadge("tokentracker", "not found"), 404, 0);
  }
  if (!["tokens", "cost", "rank"].includes(metric)) {
    return svgResponse(renderErrorBadge("tokentracker", "bad metric"), 400, 0);
  }
  if (!["week", "month", "total"].includes(period)) {
    return svgResponse(renderErrorBadge("tokentracker", "bad period"), 400, 0);
  }
  if (!Deno.env.get("INSFORGE_BASE_URL")) {
    return svgResponse(renderErrorBadge("tokentracker", "misconfigured"), 500, 0);
  }

  const client = getClient();
  // The board for the period asked for, as its list stands at this moment:
  // the same window, the same counting and the same places.
  const bounds = boardWindow(period);
  let ranked: RankedUser[];
  let known: Map<string, BoardUser> | null;
  try {
    ({ ranked, known } = await rankedBoard(client, bounds, computeRowCost));
  } catch {
    return svgResponse(renderErrorBadge("tokentracker", "lookup failed"), 502, 0);
  }
  // Who is on the board could not be asked. The list then shows everybody
  // without names, so that a board still opens; a badge is one person's, and
  // shows nobody rather than somebody who turned the board off.
  if (!known) {
    return svgResponse(renderErrorBadge("tokentracker", "lookup failed"), 502, 0);
  }

  // The user's row on it. One that turned the board off is left out of it by
  // their own switch, and is told apart from one that is not there at all. So
  // is one the window holds no usage of, and one that is no account.
  const mine = ranked.find((user) => user.user_id === userId) ?? null;
  if (!mine) {
    const off = known.get(userId)?.leaderboard_public === false;
    return svgResponse(renderErrorBadge("tokentracker", off ? "private" : "not found"), off ? 403 : 404, 0);
  }

  // The cost to the cent, as the list gives it.
  const cost = Math.round(mine.estimated_cost_usd * 100) / 100;
  let value: string;
  if (metric === "tokens") {
    value = compact ? `${compactNumber(mine.total_tokens)} tokens` : `${mine.total_tokens.toLocaleString("en-US")} tokens`;
  } else if (metric === "cost") {
    value = formatCost(cost);
  } else {
    value = `#${mine.rank}`;
  }

  // The name is the one the board shows: the board's own word for a user that goes without one.
  const name = shownOf(known.get(mine.user_id)).display_name;
  const defaultLabel =
    metric === "rank"
      ? name ? `${name} rank` : "rank"
      : metric === "cost"
      ? "cost"
      : "tokens";
  const label = customLabel?.trim() || defaultLabel;
  const color = customColor && /^#?[0-9a-f]{3,8}$/i.test(customColor.trim())
    ? (customColor.startsWith("#") ? customColor : `#${customColor}`)
    : BRAND_GREEN;

  const svg = renderBadgeSvg({ label, value, style, color });
  return svgResponse(svg, 200, 60);
}
