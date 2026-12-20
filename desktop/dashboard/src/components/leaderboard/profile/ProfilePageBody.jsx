import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Code2, Flame, Link2, Trophy, Zap } from "lucide-react";
import { copy } from "../../../lib/copy";
import { siteUrl } from "../../../lib/config";
import { formatCompactNumber, formatUsdCurrency } from "../../../lib/format";
import { getCurrencySymbol } from "../../../lib/currency";
import { buildActivityHeatmap } from "../../../lib/activity-heatmap";
import { getInsforgeRemoteUrl } from "../../../lib/insforge-config";
import { safeWriteClipboard } from "../../../lib/safe-browser";
import { cn } from "../../../lib/cn";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { useInstanceFunction } from "../../../hooks/use-instance-function.js";
import { LeaderboardProBadge } from "../../LeaderboardProBadge.jsx";
import { ProviderIcon } from "../../../ui/dashboard/components/ProviderIcon.jsx";
import { ActivityHeatmap } from "../../../ui/dashboard/components/ActivityHeatmap.jsx";
import { LikeButton } from "../../../ui/dashboard/components/LikeButton.jsx";
import { AchievementsSection } from "../../../ui/achievements/AchievementsSection.jsx";
import { AvatarWithBadge } from "../../../ui/achievements/AvatarWithBadge.jsx";
import { BadgeTitleChip } from "../../../ui/achievements/BadgeTitleChip.jsx";
import { highestBadge } from "../../../ui/achievements/badge-catalog";
import { ProfileActivityChart } from "./ProfileActivityChart.jsx";
import { ProfileCard, ProfileFigure } from "./ProfileCard.jsx";
import { ProfileModelsChart, ProfileToolsList } from "./ProfileBreakdowns.jsx";

// Lazy: the 3D coin + dialog code ships only when a badge is clicked.
const BadgeDetailModal = lazy(() => import("../../../ui/achievements/BadgeDetailModal.jsx"));

// The first three of a board are drawn in the colours of their medals.
const RANK_TONES = {
  1: { box: "bg-amber-50 ring-amber-200/70 dark:bg-amber-400/10 dark:ring-amber-400/25", text: "text-amber-600 dark:text-amber-400" },
  2: { box: "bg-slate-50 ring-slate-200/70 dark:bg-slate-400/10 dark:ring-slate-400/25", text: "text-slate-600 dark:text-slate-300" },
  3: { box: "bg-orange-50 ring-orange-200/70 dark:bg-orange-400/10 dark:ring-orange-400/25", text: "text-orange-600 dark:text-orange-400" },
};
const RANK_PLAIN = {
  box: "bg-oai-gray-50 ring-oai-gray-200/80 dark:bg-oai-gray-900/60 dark:ring-oai-gray-800",
  text: "text-oai-gray-900 dark:text-white",
};

// The card every part of the page is drawn on.
const CARD = "rounded-2xl bg-white ring-1 ring-oai-gray-200/80 shadow-oai-sm dark:bg-oai-gray-950 dark:ring-oai-gray-800/80";
// A tile inside a card, and a field of figures: both a shade off the card.
const INSET = "bg-oai-gray-50 ring-1 ring-oai-gray-200/70 dark:bg-oai-gray-900/40 dark:ring-oai-gray-800";
// The faces of the buttons a reader of a profile can press.
const BUTTON = "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50";
const BUTTON_QUIET = `${BUTTON} border-oai-gray-200 bg-white text-oai-gray-700 no-underline hover:border-oai-gray-300 hover:bg-oai-gray-50 hover:text-oai-black dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-oai-gray-300 dark:hover:border-oai-gray-700 dark:hover:bg-oai-gray-900/60 dark:hover:text-white`;
const BUTTON_JOIN = "inline-flex h-9 items-center rounded-lg bg-oai-brand-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-oai-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50";
const LABEL = "text-[11px] font-medium text-oai-gray-500 dark:text-oai-gray-400";

function extractGithubHandle(url) {
  if (!url) return null;
  const match = String(url).match(/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})/i);
  return match ? match[1] : null;
}

/** A cost as the headline has it: exact under a thousand, compact above. */
function costLabel(value, currency, rate) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "—";
  const symbol = currency === "USD" ? "$" : getCurrencySymbol(currency);
  if (n > 0 && n < 0.01) return `<${symbol}0.01`;
  if (n < 1000) return formatUsdCurrency(n, { decimals: 2, currency, rate });
  return `${symbol}${formatCompactNumber(currency === "USD" ? n : n * (rate || 1), { decimals: 1 })}`;
}

/** The server's days of the year, in the shape the dashboard's heatmap is drawn from. */
function buildYearHeatmap(daily) {
  const arr = Array.isArray(daily) ? daily : [];
  if (arr.length === 0) return null;
  return buildActivityHeatmap({
    dailyRows: arr.map((day) => ({ day: day.date, total_tokens: day.total_tokens, models: day.models || null })),
    weeks: 52,
    to: arr[arr.length - 1]?.date,
  });
}

/** A button that copies a line — the page's address, or a badge to embed — and says so for a moment. */
function ProfileCopyButton({ icon: Icon, label, value }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onClick = async () => {
    if (!(await safeWriteClipboard(value))) return;
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${BUTTON} ${
        copied
          ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400"
          : "border-oai-brand-200 bg-oai-brand-50 text-oai-brand-700 hover:border-oai-brand-300 hover:bg-oai-brand-100 dark:border-oai-brand-500/25 dark:bg-oai-brand-500/10 dark:text-oai-brand-300 dark:hover:bg-oai-brand-500/20"
      }`}
    >
      {copied ? <Check size={14} strokeWidth={2.2} aria-hidden /> : <Icon size={14} strokeWidth={2} aria-hidden />}
      <span>{copied ? copy("leaderboard.profile_modal.badge.copied") : label}</span>
    </button>
  );
}

/** The place on the board, as a tile: a medal's colour for the first three. */
function RankTile({ rank }) {
  const tone = RANK_TONES[rank] || RANK_PLAIN;
  return (
    <Link
      to="/leaderboard"
      title={copy("leaderboard.profile_page.rank.link")}
      className={`inline-flex items-center gap-3 rounded-xl px-3.5 py-2.5 ring-1 transition-[filter] hover:brightness-[0.97] dark:hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50 ${tone.box}`}
    >
      <Trophy size={18} strokeWidth={2.2} aria-hidden className={tone.text} />
      <span className="block leading-none">
        <span className={cn("block text-[10px] uppercase tracking-[0.12em]", LABEL)}>{copy("leaderboard.profile.hero.rank_label")}</span>
        <ProfileFigure value={copy("leaderboard.profile_modal.rank", { rank })} className={`mt-1 text-[26px] ${tone.text}`} />
      </span>
    </Link>
  );
}

/**
 * Who the page is about, as the page's own heading: the avatar and the name
 * over a band, the place on the board beside them, what there is to press
 * for whoever is reading — the owner's ways to share the page, or the way in
 * for a reader — and, under it all, the four numbers the page is read by.
 */
function ProfileHero({ user, rank, badges, totals, streak, period, isOwn, viewerId, onSignIn, currency, rate }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const handle = extractGithubHandle(user?.github_url);
  const streakDays = Number(streak?.current_days) || 0;
  // A badge to embed in a README is the official cloud's, and this fork's
  // instances' from 2.2.6. An instance that has none would give a broken image,
  // so the button is offered only where the instance is known to have it: a
  // request that got no answer is no proof that it does.
  const embedBadge = useInstanceFunction("tokentracker-embed-svg", {
    enabled: isOwn && Boolean(user?.user_id),
    params: { user_id: user?.user_id },
  });
  const profileUrl = user?.user_id ? siteUrl(`/u/${user.user_id}`) : null;
  const badgeSnippet = user?.user_id
    ? `[![My AI coding usage](${getInsforgeRemoteUrl()}/functions/tokentracker-embed-svg?user_id=${user.user_id}&theme=dark)](${profileUrl}?ref=readme)`
    : null;
  const days = period?.from && period?.to ? Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86400000) + 1 : null;
  const lifetime = totals?.source === "leaderboard_snapshot";
  const stats = [
    {
      label: copy("leaderboard.profile_modal.stat.total_tokens"),
      value: totals?.total_tokens == null ? copy("shared.placeholder.short") : formatTokens(totals.total_tokens),
      full: formatTokensTooltip(totals?.total_tokens),
    },
    {
      label: copy("leaderboard.profile_modal.stat.total_cost"),
      value: costLabel(totals?.estimated_cost_usd, currency, rate),
      full: formatUsdCurrency(totals?.estimated_cost_usd, { currency, rate }),
    },
    { label: copy("leaderboard.profile_modal.stat.active_days"), value: String(totals?.active_days ?? 0) },
    {
      label: copy("leaderboard.profile_modal.stat.avg_per_day"),
      value: costLabel(totals?.avg_per_day_usd, currency, rate),
      full: days > 0 ? copy("leaderboard.profile_modal.window.average", { days }) : undefined,
    },
  ];

  // What there is to press: the owner's ways to share the page, or the way in for a reader.
  const hasActions = isOwn
    ? Boolean(profileUrl || (embedBadge === true && badgeSnippet))
    : Boolean(viewerId || onSignIn);
  const actions = isOwn ? (
    <>
      {profileUrl ? (
        <ProfileCopyButton icon={Link2} label={copy("leaderboard.profile_modal.badge.copy_url")} value={profileUrl} />
      ) : null}
      {embedBadge === true && badgeSnippet ? (
        <ProfileCopyButton icon={Code2} label={copy("leaderboard.profile_modal.badge.copy")} value={badgeSnippet} />
      ) : null}
    </>
  ) : viewerId ? (
    <Link to={`/u/${viewerId}`} className={BUTTON_QUIET}>
      {copy("leaderboard.profile_page.hero.my_profile")}
      <ArrowUpRight size={14} strokeWidth={2} aria-hidden />
    </Link>
  ) : onSignIn ? (
    <button type="button" onClick={onSignIn} className={BUTTON_JOIN}>
      {copy("leaderboard.profile_page.hero.join")}
    </button>
  ) : null;

  return (
    <section className={cn("relative overflow-hidden", CARD)}>
      <div
        aria-hidden
        className="relative h-24 bg-gradient-to-br from-oai-brand-100 via-oai-brand-50 to-oai-gray-50 dark:from-oai-brand-900/40 dark:via-oai-gray-950 dark:to-oai-gray-950 sm:h-32"
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-oai-brand-600/30 opacity-70 [-webkit-mask-image:radial-gradient(circle_at_1px_1px,black_1px,transparent_0)] [-webkit-mask-size:22px_22px] [mask-image:radial-gradient(circle_at_1px_1px,black_1px,transparent_0)] [mask-size:22px_22px] dark:bg-oai-brand-500/25 dark:opacity-40"
        />
        <div className="absolute -right-10 -top-28 h-72 w-72 rounded-full bg-oai-brand-300/30 blur-3xl dark:bg-oai-brand-500/10" />
      </div>

      {/* Over the band, and above it: what is drawn here reaches up into it. */}
      <div className="relative px-5 pb-6 sm:px-8 sm:pb-7">
        {/* The avatar and the name reach up into the band. The place on the board
            stands against the name; on a phone, where the two do not fit on one
            line, it comes under the avatar, beside what there is to press. */}
        <div className="-mt-11 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-5 gap-y-3 sm:-mt-12 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <AvatarWithBadge
            badge={highestBadge(badges)}
            avatarUrl={user?.avatar_url}
            displayName={user?.display_name || ""}
            seed={user?.user_id || user?.display_name}
            size="2xl"
            proActive={user?.pro_active === true}
            className="col-start-1 row-start-1 rounded-full ring-4 ring-white dark:ring-oai-gray-950"
          />
          <div className="col-start-2 row-start-1 min-w-0 pb-0.5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="min-w-0 truncate text-2xl font-semibold leading-tight tracking-tight text-oai-black dark:text-white sm:text-[32px]">
                {user?.display_name || "—"}
              </h1>
              <LeaderboardProBadge proActive={user?.pro_active === true} />
              {/* This fork: the badge worn as a title, on an instance that keeps one (self-host step 21). */}
              <BadgeTitleChip title={user?.badge_title} size="md" />
              {isOwn ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-oai-brand-500/30 bg-oai-brand-500/10 px-2 py-0.5 text-[11px] font-semibold leading-4 text-oai-brand-700 dark:border-oai-brand-400/25 dark:text-oai-brand-300">
                  {copy("leaderboard.profile_page.hero.you")}
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-oai-gray-500 dark:text-oai-gray-400">
              {handle ? (
                <a
                  href={user.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1.5 transition-colors hover:text-oai-gray-900 dark:hover:text-white"
                >
                  <ProviderIcon provider="GITHUB" size={13} />
                  <span className="truncate">@{handle}</span>
                </a>
              ) : null}
              {streakDays > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Flame size={14} strokeWidth={2.2} aria-hidden className="text-orange-500 dark:text-orange-400" />
                  {copy("leaderboard.profile_page.hero.streak", { count: streakDays })}
                </span>
              ) : null}
            </div>
          </div>
          {rank || user?.user_id ? (
            <div className="col-start-1 row-start-2 flex items-center gap-2 sm:col-start-3 sm:row-start-1">
              {rank ? <RankTile rank={rank} /> : null}
              {user?.user_id ? <LikeButton userId={user.user_id} /> : null}
            </div>
          ) : null}
          {hasActions ? (
            <div className="col-start-2 row-start-2 flex flex-wrap items-center gap-2 sm:col-span-3 sm:col-start-1 sm:row-start-2 sm:mt-1.5">
              {actions}
            </div>
          ) : null}
        </div>

        <dl className={cn("mt-6 grid grid-cols-2 overflow-hidden rounded-xl sm:grid-cols-4", INSET)}>
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={cn(
                "border-oai-gray-200/70 px-4 py-3.5 dark:border-oai-gray-800 sm:px-5 sm:py-4",
                index % 2 === 1 && "border-l",
                index >= 2 && "border-t sm:border-t-0",
                index >= 1 && "sm:border-l",
              )}
            >
              <dt className="sr-only">{stat.label}</dt>
              <dd>
                <ProfileFigure value={stat.value} title={stat.full} className="text-[24px] sm:text-[30px]" />
                <div aria-hidden className={cn("mt-1.5 truncate sm:text-xs", LABEL)}>
                  {stat.label}
                </div>
              </dd>
            </div>
          ))}
        </dl>
        {period?.from && period?.to ? (
          <p className={cn("mt-3 text-[11px] leading-5", LABEL)}>
            {copy(lifetime ? "leaderboard.profile_modal.window.lifetime" : "leaderboard.profile_modal.window.period", {
              from: period.from,
              to: period.to,
            })}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Two figures that stand out — the days in a row and the best of them — over the models a profile used. */
function ProfileOverview({ streak, bestDay, models }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const current = Number(streak?.current_days) || 0;
  const longest = Number(streak?.longest_days) || 0;
  const favourite = models?.favorite?.model_name;
  const used = Number(models?.count) || 0;
  const rows = [
    { label: copy("leaderboard.profile_page.overview.favorite_model"), value: favourite || copy("leaderboard.profile_modal.models.none") },
    { label: copy("leaderboard.profile_page.overview.models_used"), value: copy("leaderboard.profile_page.overview.models_count", { count: used }) },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className={cn("min-w-0 rounded-xl p-3", INSET)}>
          <div className={cn("flex items-center gap-1.5", LABEL)}>
            <Flame size={13} strokeWidth={2.2} aria-hidden className="shrink-0 text-orange-500 dark:text-orange-400" />
            <span className="truncate">{copy("leaderboard.profile_modal.streak.current")}</span>
          </div>
          <ProfileFigure value={copy("leaderboard.profile_modal.streak.days", { count: current })} className="mt-2 text-[22px]" />
          <div className={cn("mt-1.5 truncate", LABEL)}>{copy("leaderboard.profile_page.overview.streak_longest", { count: longest })}</div>
        </div>
        <div className={cn("min-w-0 rounded-xl p-3", INSET)}>
          <div className={cn("flex items-center gap-1.5", LABEL)}>
            <Zap size={13} strokeWidth={2.2} aria-hidden className="shrink-0 text-oai-brand-600 dark:text-oai-brand-400" />
            <span className="truncate">{copy("leaderboard.profile_modal.best_day.title")}</span>
          </div>
          <ProfileFigure
            value={bestDay ? formatTokens(bestDay.total_tokens) : copy("shared.placeholder.short")}
            title={formatTokensTooltip(bestDay?.total_tokens)}
            className="mt-2 text-[22px]"
          />
          <div className={cn("mt-1.5 truncate tabular-nums", LABEL)}>{bestDay?.date || ""}</div>
        </div>
      </div>
      <dl className="mt-1 divide-y divide-oai-gray-100 dark:divide-oai-gray-800/70">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-2.5 text-xs">
            <dt className={cn("shrink-0", LABEL)}>{row.label}</dt>
            <dd title={row.value} className="min-w-0 truncate text-right font-mono text-oai-gray-900 dark:text-oai-gray-100">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * The body of a profile page, under the site's own header: who, how much,
 * and how — the four numbers at the top, then the days as a chart, the year
 * as a heatmap, the models and the tools, each on a card. A card that has
 * nothing to show is not drawn, so an instance without achievements or
 * models has no empty headings.
 *
 * @param {object} props
 * @param {object} props.data the profile as the server sends it
 * @param {boolean} [props.isOwn] the reader is the one the page is about
 * @param {string | null} [props.viewerId] the signed-in reader's own id, when the page is someone else's
 * @param {() => void} [props.onSignIn] opens the way in, for a reader who is not signed in
 */
export function ProfilePageBody({ data, currency, rate, isOwn = false, viewerId = null, onSignIn }) {
  const { user, totals, streak, best_day: bestDay, models, by_provider: byProvider, heatmap, daily_trend: dailyTrend, period } = data;
  const badges = Array.isArray(data.badges) ? data.badges : [];
  const [selectedBadge, setSelectedBadge] = useState(null);
  const yearHeatmap = useMemo(() => buildYearHeatmap(heatmap), [heatmap]);
  const modelList = Array.isArray(models?.breakdown) ? models.breakdown.filter((model) => model && model.model_name) : [];
  const toolList = Array.isArray(byProvider) ? byProvider.filter((tool) => tool && tool.source) : [];

  return (
    <div className="animate-fade-in">
      <ProfileHero
        user={user}
        rank={Number(user?.rank) || 0}
        badges={badges}
        totals={totals}
        streak={streak}
        period={period}
        isOwn={isOwn}
        viewerId={viewerId}
        onSignIn={onSignIn}
        currency={currency}
        rate={rate}
      />
      {/* The chart stands beside the tools, a list as long as it is long: the
          chart takes what room the list leaves. The year's heatmap stands
          beside the figures, which are the same height on every page. On a
          phone, where every card is a row of its own, the figures come before
          the lists. */}
      <div className="mt-4 grid grid-cols-1 gap-4 [grid-auto-flow:row_dense] md:grid-cols-2 xl:grid-cols-3">
        <ProfileCard title={copy("leaderboard.profile_page.trend.title")} fill className="order-1 md:order-none md:col-span-2">
          <ProfileActivityChart days={dailyTrend} />
        </ProfileCard>
        {toolList.length > 0 ? (
          <ProfileCard title={copy("leaderboard.profile_page.tools.title")} className="order-3 md:order-none">
            <ProfileToolsList tools={toolList} />
          </ProfileCard>
        ) : null}
        {yearHeatmap ? (
          <ProfileCard
            title={copy("leaderboard.profile_page.activity.title")}
            aside={<span className={LABEL}>{copy("leaderboard.profile_page.activity.note")}</span>}
            className="order-4 md:order-none md:col-span-2"
          >
            <div className="min-w-0">
              <ActivityHeatmap heatmap={yearHeatmap} embedded />
            </div>
          </ProfileCard>
        ) : null}
        <ProfileCard title={copy("leaderboard.profile_page.overview.title")} className="order-2 md:order-none">
          <ProfileOverview streak={streak} bestDay={bestDay} models={models} />
        </ProfileCard>
        {modelList.length > 0 ? (
          <ProfileCard title={copy("leaderboard.profile_page.models.title")} className="order-5 md:order-none md:col-span-2 xl:col-span-3">
            <ProfileModelsChart models={modelList} currency={currency} rate={rate} />
          </ProfileCard>
        ) : null}
        {badges.length > 0 ? (
          <ProfileCard title={copy("achievements.section.title")} className="order-6 md:order-none md:col-span-2 xl:col-span-3">
            {/* This fork: the badge worn as a title is marked, and the ones chosen to be shown first lead, in the order chosen. */}
            <AchievementsSection
              achievements={badges}
              isOwn={isOwn && Boolean(data.badges_include_unearned)}
              scope="cloud"
              titleId={user?.badge_title?.id ?? null}
              showcase={data.showcase}
              leadWithShowcase
              withheld={data.withheld}
              onSelect={setSelectedBadge}
            />
          </ProfileCard>
        ) : null}
      </div>
      {selectedBadge ? (
        <Suspense fallback={null}>
          <BadgeDetailModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} withheld={data.withheld} />
        </Suspense>
      ) : null}
    </div>
  );
}

/** The page's shape while the profile is on its way: the same blocks, in the same places. */
export function ProfilePageSkeleton() {
  const bar = "animate-pulse rounded-md bg-oai-gray-200/70 dark:bg-oai-gray-800/60";
  return (
    <div role="status" aria-label={copy("leaderboard.profile_modal.loading")}>
      <div className={cn("overflow-hidden", CARD)}>
        <div className={cn("h-24 sm:h-32", bar)} />
        <div className="px-5 pb-6 sm:px-8 sm:pb-7">
          <div className="-mt-11 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-5 gap-y-3 sm:-mt-12 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
            <div className="col-start-1 row-start-1 h-[88px] w-[88px] rounded-full bg-white p-1 dark:bg-oai-gray-950">
              <div className={cn("h-full w-full rounded-full", bar)} />
            </div>
            <div className="col-start-2 row-start-1 min-w-0 space-y-2.5 pb-1">
              <div className={cn(bar, "h-7 w-48")} />
              <div className={cn(bar, "h-3.5 w-32")} />
            </div>
            <div className={cn(bar, "col-start-1 row-start-2 hidden h-[58px] w-28 rounded-xl sm:block")} />
            <div className={cn(bar, "col-start-2 row-start-2 h-9 w-36 rounded-lg")} />
          </div>
          <div className={cn("mt-6 grid grid-cols-2 sm:grid-cols-4", INSET)}>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="px-4 py-4 sm:px-5">
                <div className={cn(bar, "h-7 w-20")} />
                <div className={cn(bar, "mt-2 h-3 w-12")} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 [grid-auto-flow:row_dense] md:grid-cols-2 xl:grid-cols-3" aria-hidden>
        <div className={cn("h-[336px] rounded-2xl md:col-span-2", bar)} />
        <div className={cn("h-[336px] rounded-2xl", bar)} />
        <div className={cn("h-60 rounded-2xl md:col-span-2", bar)} />
        <div className={cn("h-60 rounded-2xl", bar)} />
        <div className={cn("h-56 rounded-2xl md:col-span-2 xl:col-span-3", bar)} />
      </div>
    </div>
  );
}
