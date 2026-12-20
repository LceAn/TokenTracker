/**
 * A profile page of a private instance's leaderboard.
 *
 * This is the handler half of the function. build-functions.cjs puts
 * upstream's profile function in front of it, everything that function
 * defines before its own handler: the pricing, the period and day helpers,
 * and the read of a user's usage by day. What is different here is where a
 * profile's place comes from, and who may see the page.
 *
 * Upstream reads the place from a snapshot, and shows every profile that is
 * in the snapshot table, whoever asks: being listed is what makes a profile
 * public there. A private instance asks the board instead, as the list does,
 * so the page shows the place its row has. And who is on the board is each
 * user's own choice: a user that turned it off is in neither, and their page
 * opens for them alone.
 *
 * Achievements are the official cloud's twelve, worked out by the instance
 * from the usage it holds (step 20): a profile shows the ones its user has
 * earned, and the user's own view of it shows the rest as progress. They are
 * read as a courtesy — a page that cannot get them is still a page. Of them
 * the user may wear one as a title beside their name, and choose up to six to
 * be shown first (step 21): the page names the title and the showcase in the
 * order chosen. Pro marks and likes are the official cloud's. A profile here
 * has its numbers, its days, its models and its badges, and nothing to click
 * on besides.
 *
 * A badge the instance withholds — the badge of places, while the board holds
 * fewer users than its lowest threshold names (step 21) — has no row, so it is
 * shown as not earned. The user's own view says that it is withheld and what
 * the board lacks (`withheld`), for the page to say so instead of a progress
 * bar that would lead nowhere.
 */
import { boardPeriod, boardSource, boardWindow, boardUsers, rankedBoard, refreshBadges, shownOf, userBadges, withheldBadges, wornBadges } from "self-host-leaderboard-shared";
import type { BadgeRow, RankedUser, WithheldBadge } from "self-host-leaderboard-shared";

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const userId = url.searchParams.get("user_id");
  const period = boardPeriod(url.searchParams.get("period"));
  const timeZone = normalizeTimeZone(url.searchParams.get("tz"));
  const timeZoneOffsetMinutes = normalizeTimeZoneOffset(url.searchParams.get("tz_offset_minutes"));
  const now = new Date();
  const todayDay = zonedDayKey(now, timeZone, timeZoneOffsetMinutes);
  if (!userId) return json({ error: "user_id is required" }, 400);

  const callerUserId = await verifyCallerUserId(req);
  const isSelf = Boolean(callerUserId && callerUserId === userId);
  const client = getClient();

  // The dashboard asks a user's own profile for their achievements: every
  // badge, with the ones not earned yet as progress, for their own user alone.
  // They are made current first. An instance that cannot answer shows none,
  // as an instance without the step that computes them always did, rather
  // than a page that fails.
  if (url.searchParams.get("view") === "badges") {
    if (!isSelf) return json({ error: "Forbidden" }, 403);
    try { await refreshBadges(client); } catch { /* read what is kept */ }
    return json({
      badges: await userBadges(client, userId, true),
      badges_include_unearned: true,
      // What is withheld and why the board is too small for it, for the page to say so.
      withheld: await withheldBadges(client),
    });
  }

  // Who may see the page follows from who is on the board. A user that turned
  // it off has a page for themselves alone; one the database does not know
  // has none, and neither is told apart to whoever asks.
  const users = await boardUsers(client, [userId]);
  if (!users) return json({ error: "Failed to fetch profile" }, 500);
  const about = users.get(userId) ?? null;
  if (!about || (!about.leaderboard_public && !isSelf)) return json({ error: "Not found" }, 404);

  // The place, and the two numbers it is by, are the board's own, so the page
  // shows what its row there shows. A user that left the board has no place.
  const board = boardWindow(period, now);
  let mine: RankedUser | null = null;
  try {
    mine = (await rankedBoard(client, board, computeRowCost)).ranked.find((user) => user.user_id === userId) ?? null;
  } catch {
    return json({ error: "Failed to fetch profile" }, 500);
  }

  // Everything below is the user's activity in the period: by day, so that
  // the streak, the best day, the models and the trend can be read off it.
  // The heatmap window is the trailing 365 days, always.
  const periodBounds = windowBoundsForPeriod(period, todayDay);
  const heatmapEndDay = addCalendarDays(todayDay, 1);
  const heatmapStartDay = addCalendarDays(heatmapEndDay, -365);
  const periodEndDay = addCalendarDays(periodBounds.to_day, 1);
  const scanStartDay = heatmapStartDay < periodBounds.from_day ? heatmapStartDay : periodBounds.from_day;
  const scanEndDay = heatmapEndDay > periodEndDay ? heatmapEndDay : periodEndDay;
  const scanStartIso = `${addCalendarDays(scanStartDay, -1)}T00:00:00Z`;
  const scanEndIso = `${addCalendarDays(scanEndDay, 1)}T00:00:00Z`;

  let groupedRows: GroupedRow[];
  try {
    groupedRows = await fetchDailyGroupedRows(client, userId, scanStartIso, scanEndIso, timeZone, timeZoneOffsetMinutes);
  } catch {
    return json({ error: "Failed to fetch profile" }, 500);
  }

  const heatmapByDay = new Map<string, number>();
  const heatmapModelsByDay = new Map<string, Map<string, number>>();
  const periodByDay = new Map<string, number>();
  const periodByDayCost = new Map<string, number>();
  const periodByProvider = new Map<string, { tokens: number; cost: number }>();
  const periodByModel = new Map<string, number>();
  const modelBreakdown = new Map<string, Record<string, number | string>>();
  let periodTotalTokens = 0;
  let periodTotalCost = 0;

  for (const row of groupedRows) {
    const day = String(row.bucket || "");
    if (!day) continue;
    const tokens = Number(row.total_tokens) || 0;
    const cost = computeRowCost(row);
    if (day >= heatmapStartDay && day < heatmapEndDay) {
      heatmapByDay.set(day, (heatmapByDay.get(day) || 0) + tokens);
      if (row.model && tokens > 0) {
        let dayModels = heatmapModelsByDay.get(day);
        if (!dayModels) {
          dayModels = new Map();
          heatmapModelsByDay.set(day, dayModels);
        }
        dayModels.set(row.model, (dayModels.get(row.model) || 0) + tokens);
      }
    }
    if (day >= periodBounds.from_day && day < periodEndDay) {
      periodByDay.set(day, (periodByDay.get(day) || 0) + tokens);
      periodByDayCost.set(day, (periodByDayCost.get(day) || 0) + cost);
      // Every tool under its own name, as the board has it. Upstream's list of
      // sources puts the rest under "other", where the tools an instance uses
      // most can be lost.
      const src = boardSource(row.source);
      const provider = periodByProvider.get(src) || { tokens: 0, cost: 0 };
      provider.tokens += tokens;
      provider.cost += cost;
      periodByProvider.set(src, provider);
      if (row.model) periodByModel.set(row.model, (periodByModel.get(row.model) || 0) + tokens);
      if (row.model) {
        const detail = modelBreakdown.get(row.model) || { model_name: row.model,
          total_tokens: 0, estimated_cost_usd: 0, input_tokens: 0, output_tokens: 0,
          cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0 };
        detail.total_tokens = Number(detail.total_tokens) + tokens;
        detail.estimated_cost_usd = Number(detail.estimated_cost_usd) + cost;
        for (const key of ["input_tokens", "output_tokens", "cached_input_tokens", "cache_creation_input_tokens", "reasoning_output_tokens"] as const) {
          detail[key] = Number(detail[key]) + (Number(row[key]) || 0);
        }
        modelBreakdown.set(row.model, detail);
      }
      periodTotalTokens += tokens;
      periodTotalCost += cost;
    }
  }

  // A grouped zero row is not activity, and must not turn an empty profile
  // into a synthetic "best" day.
  let bestDay: { date: string; total_tokens: number; estimated_cost_usd: number } | null = null;
  for (const [day, tokens] of periodByDay.entries()) {
    if (tokens <= 0) continue;
    if (!bestDay || tokens > bestDay.total_tokens) {
      bestDay = { date: day, total_tokens: tokens, estimated_cost_usd: periodByDayCost.get(day) || 0 };
    }
  }
  let favoriteModel: { model_name: string; total_tokens: number } | null = null;
  for (const [model, tokens] of periodByModel.entries()) {
    if (!favoriteModel || tokens > favoriteModel.total_tokens) {
      favoriteModel = { model_name: model, total_tokens: tokens };
    }
  }
  const activeDaySet = new Set(
    Array.from(periodByDay.entries()).filter(([, tokens]) => tokens > 0).map(([day]) => day),
  );
  const streak = computeStreak(activeDaySet, todayDay);

  // The trend is dense, a point for every day of the period, so that it can
  // be drawn without guessing at the gaps.
  const dailyTrend: Array<{ date: string; total_tokens: number }> = [];
  for (let cur = new Date(`${periodBounds.from_day}T00:00:00Z`); cur < new Date(`${periodEndDay}T00:00:00Z`); cur.setUTCDate(cur.getUTCDate() + 1)) {
    const day = cur.toISOString().slice(0, 10);
    dailyTrend.push({ date: day, total_tokens: periodByDay.get(day) || 0 });
  }
  const heatmap: Array<{ date: string; total_tokens: number; models?: Record<string, number> }> = [];
  for (let cur = new Date(`${heatmapStartDay}T00:00:00Z`); cur < new Date(`${heatmapEndDay}T00:00:00Z`); cur.setUTCDate(cur.getUTCDate() + 1)) {
    const day = cur.toISOString().slice(0, 10);
    const cell: { date: string; total_tokens: number; models?: Record<string, number> } = {
      date: day,
      total_tokens: heatmapByDay.get(day) || 0,
    };
    const dayModels = heatmapModelsByDay.get(day);
    if (dayModels && dayModels.size > 0) cell.models = Object.fromEntries(dayModels);
    heatmap.push(cell);
  }

  const byProvider = Array.from(periodByProvider.entries())
    .map(([source, v]) => ({
      source,
      total_tokens: v.tokens,
      estimated_cost_usd: v.cost,
      percent: periodTotalTokens > 0 ? v.tokens / periodTotalTokens : 0,
    }))
    .sort((a, b) => b.total_tokens - a.total_tokens);

  const activeDays = activeDaySet.size;
  const periodDayCount = dailyTrend.length || 1;
  const avgPerDayUsd = periodTotalCost / periodDayCount;

  const shown = shownOf(about);

  // The user's achievements, as the list reads them: made current, then read
  // for this user alone — every badge for the user themselves, the earned
  // ones for anybody else.
  let badges: BadgeRow[] = [];
  let withheld: WithheldBadge[] = [];
  try {
    await refreshBadges(client);
    badges = await userBadges(client, userId, isSelf);
    // Why a badge stays locked is for the user alone: anybody else is shown the earned ones only.
    if (isSelf) withheld = await withheldBadges(client);
  } catch { /* a profile is shown without them */ }

  // What the user wears, as far as this page shows the badges it names: the
  // title beside the name, and the showcase first among the badges. Read as
  // the badges are — a page that cannot get them shows neither.
  let worn = { badge_title: null, showcase: [] as string[] };
  try {
    const choice = await wornBadges(client, userId);
    if (choice) {
      const shown = new Set(badges.filter((badge) => (badge.tier || 0) >= 1).map((badge) => badge.id));
      worn = {
        badge_title: choice.badge_title && shown.has(choice.badge_title.id) ? choice.badge_title : null,
        showcase: choice.showcase.filter((badge) => shown.has(badge.id)).map((badge) => badge.id),
      };
    }
  } catch { /* shown without them */ }

  return json({
    user: {
      user_id: userId,
      display_name: shown.display_name,
      avatar_url: shown.avatar_url,
      github_url: shown.github_url,
      is_anonymous: shown.is_anonymous,
      pro_active: false,
      rank: about.leaderboard_public && mine ? mine.rank : null,
      badge_title: worn.badge_title,
    },
    period: {
      kind: period,
      from: periodBounds.from_day,
      to: periodBounds.to_day,
      time_zone: timeZone,
      time_zone_offset_minutes: timeZoneOffsetMinutes,
      generated_at: now.toISOString(),
    },
    totals: {
      // The two headline totals are the board's, the same numbers its row
      // has; the days and the averages below are the period's own activity.
      source: period === "total" ? "leaderboard_snapshot" : "activity_window",
      total_tokens: mine ? mine.total_tokens : periodTotalTokens,
      estimated_cost_usd: mine ? Math.round(mine.estimated_cost_usd * 100) / 100 : periodTotalCost,
      active_days: activeDays,
      avg_per_day_usd: avgPerDayUsd,
    },
    streak,
    best_day: bestDay,
    models: {
      count: periodByModel.size,
      favorite: favoriteModel,
      breakdown: [...modelBreakdown.values()].sort((a, b) => Number(b.total_tokens) - Number(a.total_tokens)),
    },
    by_provider: byProvider,
    heatmap,
    daily_trend: dailyTrend,
    badges,
    badges_include_unearned: isSelf,
    // The badges the instance gives no tier of while the board is too small, with what the board has to hold.
    withheld,
    // The badges chosen to be shown first, by id and in the order chosen; each is among `badges`.
    showcase: worn.showcase,
  });
}
