import { Control } from "../../ui/components/GlassControls.jsx";
import { Dialog } from "@base-ui/react/dialog";
import { X, ArrowUpRight, Check, ChevronRight, Code2, Link2 } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { copy } from "../../lib/copy";
import { siteUrl } from "../../lib/config";
import { formatCompactNumber, formatUsdCurrency } from "../../lib/format";
import { toolColumn } from "../../lib/leaderboard-columns";
import { useCurrency } from "../../hooks/useCurrency.js";
import { useTokenFormat } from "../../hooks/useTokenFormat.js";
import { TOKEN_FORMAT_MODES } from "../../lib/token-format.js";
import { getLeaderboardProfile } from "../../lib/api";
import { isFunctionMissingError } from "../../lib/function-errors";
import { resolveAuthAccessTokenWithRetry } from "../../lib/auth-token";
import { buildActivityHeatmap } from "../../lib/activity-heatmap";
import { LeaderboardAvatar } from "../LeaderboardAvatar.jsx";
import { LeaderboardProBadge } from "../LeaderboardProBadge.jsx";
import { ProviderIcon } from "../../ui/dashboard/components/ProviderIcon.jsx";
import { ActivityHeatmap } from "../../ui/dashboard/components/ActivityHeatmap.jsx";
import { cn } from "../../lib/cn";
import { isNativeApp } from "../../lib/native-bridge.js";
import { LikeButton } from "../../ui/dashboard/components/LikeButton.jsx";
import { getInsforgeRemoteUrl } from "../../lib/insforge-config";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { getBrowserTimeZone, getBrowserTimeZoneOffsetMinutes } from "../../lib/timezone";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { BadgeStrip } from "../../ui/achievements/BadgeStrip.jsx";
import { BadgeTitleChip } from "../../ui/achievements/BadgeTitleChip.jsx";
import { TokenFormatModeOverride } from "../../ui/foundation/TokenFormatProvider.jsx";
import { useInstanceFunction } from "../../hooks/use-instance-function.js";

// Lazy: the 3D coin + dialog code ships only when a badge is clicked.
const BadgeDetailModal = React.lazy(() => import("../../ui/achievements/BadgeDetailModal.jsx"));

function formatCost(value, currency, rate) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n > 0 && n < 0.01) {
    const symbol = currency === "USD" ? "$" : "";
    return `<${symbol}0.01`;
  }
  return formatUsdCurrency(n, { decimals: 2, currency, rate });
}

/**
 * Compact cost for the stat strip: stays exact under $1000 (so "$94.83" reads
 * naturally), then collapses to K/M/B so a million-dollar total doesn't blow
 * out the 4-column grid alongside a 3-character token count like "56.4B".
 */
function formatCostCompact(value, currency, rate) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1000) return formatCost(n, currency, rate);
  const converted = currency === "USD" ? n : n * (rate || 1);
  const symbol = currency === "USD" ? "$" : "";
  return `${symbol}${formatCompactNumber(converted, { decimals: 1 })}`;
}

/**
 * Adapt the edge function's daily series ({date, total_tokens}[]) into the
 * shape consumed by the dashboard heatmap and trend components. Heatmap
 * goes through `buildActivityHeatmap` (same path the main dashboard uses);
 * TrendMonitor consumes the rows directly via `day` + `total_tokens`.
 */
function buildHeatmapForModal(daily) {
  const arr = Array.isArray(daily) ? daily : [];
  if (arr.length === 0) return null;
  // Forward `models` so the heatmap's hover tooltip can render the per-day
  // model breakdown (same as the main dashboard heatmap).
  const dailyRows = arr.map((d) => ({
    day: d.date,
    total_tokens: d.total_tokens,
    models: d.models || null,
  }));
  const lastDate = arr[arr.length - 1]?.date;
  return buildActivityHeatmap({ dailyRows, weeks: 52, to: lastDate });
}

const shimmerStyle = `
  @keyframes tt-shimmer {
    100% { transform: translateX(100%); }
  }
  .tt-shimmer-bar {
    position: relative;
    overflow: hidden;
  }
  .tt-shimmer-bar::after {
    position: absolute;
    top: 0; right: 0; bottom: 0; left: 0;
    transform: translateX(-100%);
    background-image: linear-gradient(
      90deg,
      rgba(0, 0, 0, 0) 0%,
      rgba(0, 0, 0, 0.02) 20%,
      rgba(0, 0, 0, 0.06) 60%,
      rgba(0, 0, 0, 0) 100%
    );
    animation: tt-shimmer 1.6s infinite;
    content: '';
  }
  .dark .tt-shimmer-bar::after {
    background-image: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0) 0%,
      rgba(255, 255, 255, 0.02) 20%,
      rgba(255, 255, 255, 0.06) 60%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  @media (prefers-reduced-motion: reduce) {
    .tt-shimmer-bar::after { animation: none; }
  }
`;

/**
 * Skeleton that mirrors the real profile layout (header → stat strip →
 * fact list → heatmap → provider list). Same heights as the loaded view
 * to avoid layout shift on resolve. (The standalone /u/:userId page has a
 * layout of its own, and a skeleton of its own with it.)
 */
export function ProfileSkeleton({ variant = "modal" }) {
  const bar = "max-w-full rounded bg-oai-gray-200/50 dark:bg-oai-gray-800/40 tt-shimmer-bar";
  const isPage = variant === "page";
  return (
    <div aria-hidden="true" className={isPage ? undefined : "h-[min(60rem,calc(100dvh-2rem))] overflow-hidden"}>
      <style dangerouslySetInnerHTML={{ __html: shimmerStyle }} />
      <div className="flex items-start gap-4 px-6 pt-6 pb-5 border-b border-oai-gray-200/80 dark:border-oai-gray-800/60 animate-fade-in">
        <div className="h-14 w-14 rounded-full bg-oai-gray-200/50 dark:bg-oai-gray-800/40 tt-shimmer-bar shrink-0" />
        <div className="flex-1 min-w-0 space-y-2 pt-1">
          <div className={cn(bar, "h-4 w-40")} />
          <div className={cn(bar, "h-3 w-56")} />
        </div>
        <div className={cn(bar, "h-4 w-4 shrink-0 mt-1")} />
      </div>
      <div className="space-y-6 px-6 py-5">
        <div className="grid grid-cols-4 gap-x-6 gap-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <div className={cn(bar, "h-6 w-20")} />
              <div className={cn(bar, "mt-2 h-3 w-14")} />
            </div>
          ))}
        </div>
        <div className="space-y-3 border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className={cn(bar, "h-3 w-24")} />
              <div className={cn(bar, "h-3 w-44")} />
            </div>
          ))}
        </div>
        <div className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
          <div className={cn(bar, "h-3 w-44 mb-4")} />
          {/* One shimmer across the grid avoids 364 independent animations while opening. */}
          <div className="tt-shimmer-bar grid aspect-[52/7] grid-rows-7 gap-[2px]">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="rounded-[2px] text-oai-gray-200/40 dark:text-oai-gray-800/30"
                style={{
                  backgroundImage: "linear-gradient(to right, currentColor calc(100% - 2px), transparent 0)",
                  backgroundSize: "calc(100% / 52) 100%",
                }} />
            ))}
          </div>
        </div>
        <div className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
          <div className={cn(bar, "h-3 w-28 mb-3")} />
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className={cn(bar, "h-4 w-4")} />
                <div className={cn(bar, "h-3 w-16")} />
                <div className={cn(bar, "h-[3px] flex-1")} />
                <div className={cn(bar, "h-3 w-12")} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function extractGithubHandle(url) {
  if (!url) return null;
  const m = String(url).match(/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})/i);
  return m ? m[1] : null;
}

function SectionLabel({ children }) {
  return (
    <h3 className="text-[11px] uppercase tracking-[0.08em] text-oai-gray-500 dark:text-oai-gray-400 mb-3">
      {children}
    </h3>
  );
}

/** Stat number stacked over caption label. */
function Stat({ value, label, title, labelTitle }) {
  return (
    <div>
      <div
        title={title}
        className="text-2xl font-black tabular-nums tracking-tight leading-none text-oai-black dark:text-white"
        style={{ 
          fontFamily: '"DIN Alternate-Bold", "DIN Alternate", "DIN Condensed-Bold", "Impact", -apple-system, sans-serif',
          fontWeight: 900 
        }}
      >
        {value}
      </div>
      <div title={labelTitle} className="mt-1.5 text-[11px] text-oai-gray-500 dark:text-oai-gray-400">{label}</div>
    </div>
  );
}

/** Label/value row used in the inline fact list (streak, best day, top model). */
function FactRow({ label, children }) {
  return (
    <div className="flex items-baseline gap-3 text-sm">
      <dt className="shrink-0 w-28 whitespace-nowrap text-oai-gray-500 dark:text-oai-gray-400">{label}</dt>
      <dd className="min-w-0 flex-1 text-oai-gray-900 dark:text-oai-gray-100 tabular-nums truncate flex items-baseline gap-2 flex-wrap">
        {children}
      </dd>
    </div>
  );
}

function Header({ user, onClose }) {
  const handle = extractGithubHandle(user?.github_url);
  return (
    <div className="flex items-center gap-4 px-6 pt-6 pb-5 border-b border-oai-gray-200/80 dark:border-oai-gray-800/60">
      <LeaderboardAvatar
        avatarUrl={user?.avatar_url}
        displayName={user?.display_name || ""}
        seed={user?.user_id || user?.display_name}
        size="lg"
        proActive={user?.pro_active === true}
        className="shrink-0 ring-1 ring-oai-gray-200 dark:ring-oai-gray-800"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="truncate text-base font-semibold text-oai-black dark:text-white">
            {user?.display_name || "—"}
          </h2>
          <LeaderboardProBadge proActive={user?.pro_active === true} />
          {/* This fork: the badge worn as a title, on an instance that keeps one (self-host step 21). */}
          <BadgeTitleChip title={user?.badge_title} />
          {user?.rank ? (
            <span className={cn(
              "shrink-0 inline-flex items-center px-2 py-0.5 rounded text-xs font-bold font-mono uppercase tracking-wider border shadow-sm",
              user.rank === 1 && "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400 dark:bg-amber-400/10",
              user.rank === 2 && "bg-slate-500/10 text-slate-600 border-slate-500/20 dark:text-slate-400 dark:bg-slate-400/10",
              user.rank === 3 && "bg-orange-500/10 text-orange-700 border-orange-500/20 dark:text-orange-400 dark:bg-orange-400/10",
              user.rank > 3 && "bg-oai-gray-100 dark:bg-oai-gray-900/60 text-oai-gray-500 dark:text-oai-gray-400 border-oai-gray-200/60 dark:border-oai-gray-800"
            )}>
              {copy("leaderboard.profile_modal.rank", { rank: user.rank })}
            </span>
          ) : null}
        </div>
        {handle && (
          <a
            href={user.github_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-[12px] text-oai-gray-500 dark:text-oai-gray-400 hover:text-oai-gray-800 dark:hover:text-oai-gray-200 transition-colors"
          >
            <ProviderIcon provider="GITHUB" size={11} />
            <span>@{handle}</span>
          </a>
        )}
      </div>
      {user?.user_id && (
        <div className="shrink-0 flex items-center justify-center">
          <LikeButton userId={user.user_id} />
        </div>
      )}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 -mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-md text-oai-gray-500 dark:text-oai-gray-400 hover:text-oai-gray-900 dark:hover:text-white hover:bg-oai-gray-100 dark:hover:bg-oai-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand/50 transition-colors group"
          aria-label={copy("leaderboard.profile_modal.close")}
        >
          <X size={16} strokeWidth={2} aria-hidden className="transition-transform duration-200 group-hover:rotate-90 group-active:scale-90" />
        </button>
      )}
    </div>
  );
}

function ProviderList({ data }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const arr = Array.isArray(data) ? data : [];
  if (arr.length === 0) {
    return (
      <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
        {copy("leaderboard.profile_modal.providers.none")}
      </p>
    );
  }
  // The rows share one grid, so the names make a column as wide as the
  // longest of them — a tool is named in full here — and every bar starts at
  // the same place.
  return (
    <ul className="grid grid-cols-[auto_minmax(5rem,max-content)_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 text-xs">
      {arr.map((p) => {
        const pct = Math.max(0, Math.min(1, Number(p?.percent) || 0));
        return (
          <li key={p.source} className="contents">
            <span className="shrink-0 inline-flex items-center justify-center w-4 h-4">
              <ProviderIcon provider={String(p.source).toUpperCase()} size={14} />
            </span>
            <span className="max-w-32 text-oai-gray-700 dark:text-oai-gray-300">
              {toolColumn(p.source).label}
            </span>
            <span className="h-[3px] rounded-full bg-oai-gray-200/60 dark:bg-oai-gray-800/80 overflow-hidden">
              <span
                className="block h-full bg-oai-brand-500 dark:bg-oai-brand-400"
                style={{ width: `${(pct * 100).toFixed(1)}%` }}
              />
            </span>
            <span title={formatTokensTooltip(p.total_tokens)} className="shrink-0 w-14 text-right tabular-nums text-oai-gray-700 dark:text-oai-gray-300">
              {formatTokens(p.total_tokens)}
            </span>
            <span className="shrink-0 w-10 text-right tabular-nums text-oai-gray-500 dark:text-oai-gray-400">
              {(pct * 100).toFixed(0)}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Compact share chip for the profile footer — copies a string (profile URL, or
 * the embeddable README badge markdown) to the clipboard, flips to a green
 * "Copied" confirmation, then resets. Bordered so the share utilities read as a
 * distinct group from the plain "View full profile" navigation link beside it.
 */
function CopyAction({ icon: Icon, label, value }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const ok = await safeWriteClipboard(value);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <Control
      material={copied ? "tinted" : undefined}
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
        copied
          ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/[0.06]"
          : "border-oai-gray-200 dark:border-oai-gray-800 text-oai-gray-600 dark:text-oai-gray-300 hover:text-oai-gray-900 dark:hover:text-oai-gray-100 hover:border-oai-gray-300 dark:hover:border-oai-gray-700 hover:bg-oai-gray-50 dark:hover:bg-oai-gray-900/40",
      )}
    >
      {copied ? <Check size={13} strokeWidth={2} aria-hidden /> : <Icon size={13} strokeWidth={2} aria-hidden />}
      <span>{copied ? copy("leaderboard.profile_modal.badge.copied") : label}</span>
    </Control>
  );
}

// How many models are listed before the rest wait behind a button.
const MODEL_PREVIEW = 10;

// The make-up of one model — input, cache, output — shown when its row is
// opened, and only then: a list of thousands stays as light as its names.
function ModelRow({ model, currency, rate, formatTokens, formatTokensTooltip }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="group border-b border-oai-gray-100 py-2 text-xs dark:border-oai-gray-800"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-baseline gap-x-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" strokeWidth={2.5} className="size-3 shrink-0 self-center text-oai-gray-400 transition-transform group-open:rotate-90 dark:text-oai-gray-500" />
        <span className="min-w-0 flex-1 truncate font-medium">{model.model_name}</span>
        <span className="shrink-0 tabular-nums" title={formatTokensTooltip(model.total_tokens)}>{formatTokens(model.total_tokens)}</span>
        <span className="w-[5.5rem] shrink-0 text-right tabular-nums text-oai-gray-500 dark:text-oai-gray-400">{formatUsdCurrency(model.estimated_cost_usd, { currency, rate })}</span>
      </summary>
      {open ? (
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-oai-gray-500">
          {[
            ["input_tokens", "dashboard.projects.detail.comp_input"],
            ["cached_input_tokens", "dashboard.projects.detail.comp_cached"],
            ["cache_creation_input_tokens", "dashboard.projects.detail.comp_cache_write"],
            ["output_tokens", "dashboard.projects.detail.comp_output"],
            ["reasoning_output_tokens", "dashboard.projects.detail.comp_reasoning"],
          ].map(([field, label]) => (
            <div key={field} className="flex gap-1"><dt>{copy(label)}</dt><dd title={formatTokensTooltip(model[field])}>{formatTokens(model[field])}</dd></div>
          ))}
        </dl>
      ) : null}
    </details>
  );
}

/**
 * The content of the leaderboard's profile dialog. The standalone /u/:userId
 * page reads the same profile and lays it out as a page of its own
 * (ProfilePageBody).
 */
export function ProfileContent({ data, currency, rate, onClose }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const {
    user,
    totals,
    streak,
    best_day: bestDay,
    models,
    by_provider: byProvider,
    heatmap,
    period,
  } = data;
  const lifetimeTotals = totals?.source === "leaderboard_snapshot";
  const windowDays = period?.from && period?.to
    ? Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86400000) + 1
    : null;
  const heatmapData = useMemo(() => buildHeatmapForModal(heatmap), [heatmap]);
  const favoriteName = models?.favorite?.model_name;
  const modelCount = Number(models?.count) || 0;
  // Older edge deployments don't send `badges` — everything guards on this.
  const badges = Array.isArray(data.badges) ? data.badges : [];
  const [selectedBadge, setSelectedBadge] = useState(null);

  // Only the profile owner sees the embeddable badge (it belongs to them); the
  // leaderboard user_id matches the signed-in InsForge auth user id.
  const auth = useInsforgeAuth();
  const isOwnProfile = Boolean(auth?.user?.id && user?.user_id && auth.user.id === user.user_id);
  const profilePath = user?.user_id ? `/u/${encodeURIComponent(user.user_id)}` : null;
  const profileUrl = profilePath ? siteUrl(profilePath) : null;
  // The full view continues the current report. The reusable profile URL
  // and README badge still point to the canonical lifetime profile.
  const periodQuery = period?.kind === "week" || period?.kind === "month" ? `?period=${period.kind}` : "";
  const badgeSnippet = user?.user_id
    ? `[![My AI coding usage](${getInsforgeRemoteUrl()}/functions/tokentracker-embed-svg?user_id=${user.user_id}&theme=dark)](${profileUrl}?ref=readme)`
    : null;
  // A badge to embed in a README is the official cloud's, and this fork's
  // instances' from 2.2.6. An instance that has none would give a broken image,
  // so its chip is offered only where the instance is known to have it: a
  // request that got no answer is no proof that it does.
  const embedBadge = useInstanceFunction("tokentracker-embed-svg", {
    enabled: isOwnProfile && Boolean(user?.user_id),
    params: { user_id: user?.user_id },
  });
  // The list of every model: the first few, or all of them once asked for,
  // narrowed by name while all are shown.
  const modelList = Array.isArray(models?.breakdown) ? models.breakdown : [];
  const [allModels, setAllModels] = useState(false);
  const [modelQuery, setModelQuery] = useState("");
  const needle = modelQuery.trim().toLowerCase();
  const shownModels = !allModels
    ? modelList.slice(0, MODEL_PREVIEW)
    : needle
      ? modelList.filter((model) => String(model?.model_name || "").toLowerCase().includes(needle))
      : modelList;

  return (
    <>
      <Header user={user} onClose={onClose} />
      <div className="flex-1 min-h-0 overflow-y-auto oai-scrollbar space-y-6 px-6 py-5">
        {/* Stat strip — flat row, no nested cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4">
          <Stat
            value={totals?.total_tokens == null ? copy("shared.placeholder.short") : formatTokens(totals.total_tokens)}
            title={formatTokensTooltip(totals?.total_tokens)}
            label={copy("leaderboard.profile_modal.stat.total_tokens")}
          />
          <Stat
            value={totals?.estimated_cost_usd == null ? copy("shared.placeholder.short") : formatCostCompact(totals.estimated_cost_usd, currency, rate)}
            label={copy("leaderboard.profile_modal.stat.total_cost")}
          />
          <Stat
            value={String(totals?.active_days ?? 0)}
            label={copy("leaderboard.profile_modal.stat.active_days")}
          />
          <Stat
            value={formatCostCompact(totals?.avg_per_day_usd, currency, rate)}
            label={copy("leaderboard.profile_modal.stat.avg_per_day")}
            labelTitle={windowDays > 0 ? copy("leaderboard.profile_modal.window.average", { days: windowDays }) : undefined}
          />
        </div>

        {period?.from && period?.to && (
          <p className="text-[11px] text-oai-gray-500 dark:text-oai-gray-400">
            {copy(lifetimeTotals ? "leaderboard.profile_modal.window.lifetime" : "leaderboard.profile_modal.window.period", {
              from: period.from, to: period.to,
            })}
          </p>
        )}

        {/* Fact list — streak, best day, top model. Three lines, no card. */}
        <dl className="space-y-2 border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
          <FactRow label={copy("leaderboard.profile_modal.streak.current")}>
            <span className="font-mono text-xs tracking-tight bg-oai-gray-100/60 dark:bg-oai-gray-900/50 px-1.5 py-0.5 rounded border border-oai-gray-200/30 dark:border-oai-gray-800/30">
              {copy("leaderboard.profile_modal.streak.days", { count: streak?.current_days ?? 0 })}
            </span>
            <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
              {copy("leaderboard.profile_modal.streak.max", { count: streak?.longest_days ?? 0 })}
            </span>
          </FactRow>
          <FactRow label={copy("leaderboard.profile_modal.best_day.title")}>
            {bestDay ? (
              <>
                <span title={formatTokensTooltip(bestDay.total_tokens)} className="font-mono text-xs tracking-tight bg-oai-gray-100/60 dark:bg-oai-gray-900/50 px-1.5 py-0.5 rounded border border-oai-gray-200/30 dark:border-oai-gray-800/30">
                  {formatTokens(bestDay.total_tokens)}
                </span>
                <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400 tabular-nums">
                  {bestDay.date}
                </span>
              </>
            ) : (
              <span className="text-xs text-oai-gray-400 dark:text-oai-gray-500 font-mono">
                {copy("leaderboard.profile_modal.best_day.none")}
              </span>
            )}
          </FactRow>
          <FactRow label={copy("leaderboard.profile_modal.models.favorite")}>
            {favoriteName ? (
              <>
                <span className="font-mono text-xs tracking-tight bg-oai-gray-100/60 dark:bg-oai-gray-900/50 px-1.5 py-0.5 rounded border border-oai-gray-200/30 dark:border-oai-gray-800/30 truncate max-w-[200px] inline-block align-bottom">
                  {favoriteName}
                </span>
                {modelCount > 1 && (
                  <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400 font-mono">
                    {copy("leaderboard.profile_modal.models.count", { count: modelCount })}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs text-oai-gray-400 dark:text-oai-gray-500 font-mono">
                {copy("leaderboard.profile_modal.models.none")}
              </span>
            )}
          </FactRow>
        </dl>

        {/* Achievements. The modal is space-constrained: one overlapping
            coin strip (click a coin for details). A server that has none shows
            no section at all, rather than a heading with nothing under it. */}
        {badges.length > 0 && (
          <section className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
            <SectionLabel>{copy("achievements.section.title")}</SectionLabel>
            {/* This fork: the badges a profile shows first lead, in the order chosen. */}
            <BadgeStrip
              badges={badges}
              showcase={data.showcase}
              isOwn={isOwnProfile && Boolean(data.badges_include_unearned)}
              onSelect={setSelectedBadge}
            />
          </section>
        )}

        {heatmapData && (
          <section className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
            <SectionLabel>{copy("leaderboard.profile_modal.heatmap.title")}</SectionLabel>
            <div className="min-w-0">
              <ActivityHeatmap heatmap={heatmapData} hideLegend embedded />
            </div>
          </section>
        )}

        <section className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
          <SectionLabel>{copy("leaderboard.profile_modal.providers.title")}</SectionLabel>
          <ProviderList data={byProvider} />
        </section>

        {/* Footer: navigation link on the left, grouped share chips (own
            profile) on the right. justify-between gives the row rhythm. */}
        {user?.user_id && (onClose || isOwnProfile) && (
          <div className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            {onClose &&
              (isNativeApp() ? (
                <a
                  href={profileUrl + periodQuery}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className="group inline-flex items-center gap-1 text-xs font-medium text-oai-gray-700 hover:text-oai-gray-950 dark:text-oai-gray-300 dark:hover:text-oai-white transition-colors"
                >
                  <span>{copy("leaderboard.profile_modal.view_full")}</span>
                  <ArrowUpRight size={13} strokeWidth={2} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              ) : (
                <Link
                  to={profilePath + periodQuery}
                  onClick={onClose}
                  className="group inline-flex items-center gap-1 text-xs font-medium text-oai-gray-700 hover:text-oai-gray-950 dark:text-oai-gray-300 dark:hover:text-oai-white transition-colors"
                >
                  <span>{copy("leaderboard.profile_modal.view_full")}</span>
                  <ArrowUpRight size={13} strokeWidth={2} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              ))}
            {isOwnProfile && (
              <div className="flex items-center gap-2">
                <CopyAction icon={Link2} label={copy("leaderboard.profile_modal.badge.copy_url")} value={profileUrl} />
                {embedBadge === true && badgeSnippet ? (
                  <CopyAction icon={Code2} label={copy("leaderboard.profile_modal.badge.copy")} value={badgeSnippet} />
                ) : null}
              </div>
            )}
          </div>
        )}

        {/* Every model, last of all: somebody who used thousands of them
            should not have to scroll past the list to reach anything. The
            first few are shown, the rest wait behind a button, and once out
            the list scrolls inside a box of its own. */}
        {modelList.length > 0 && (
          <section className="border-t border-oai-gray-200/70 dark:border-oai-gray-800/60 pt-5">
            <SectionLabel>{copy("usage.overview.all_models")}</SectionLabel>
            {allModels && modelList.length > MODEL_PREVIEW ? (
              <input
                type="search"
                value={modelQuery}
                onChange={(event) => setModelQuery(event.target.value)}
                aria-label={copy("leaderboard.profile_modal.models.filter")}
                placeholder={copy("leaderboard.profile_modal.models.filter")}
                className="mb-2 w-full rounded-md border border-oai-gray-200 bg-transparent px-2 py-1 text-xs text-oai-gray-900 placeholder-oai-gray-400 focus:outline-none focus:ring-2 focus:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-white dark:placeholder-oai-gray-600"
              />
            ) : null}
            <div className={cn(allModels && "max-h-[26rem] overflow-y-auto oai-scrollbar")}>
              {shownModels.map((model) => (
                <ModelRow
                  key={model.model_name}
                  model={model}
                  currency={currency}
                  rate={rate}
                  formatTokens={formatTokens}
                  formatTokensTooltip={formatTokensTooltip}
                />
              ))}
            </div>
            {shownModels.length === 0 ? (
              <p className="py-2 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("leaderboard.profile_modal.models.filterNone")}
              </p>
            ) : null}
            {modelList.length > MODEL_PREVIEW ? (
              <button
                type="button"
                onClick={() => { setAllModels(!allModels); setModelQuery(""); }}
                aria-expanded={allModels}
                className="mt-2 inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-oai-gray-700 underline-offset-2 hover:text-oai-black hover:underline dark:text-oai-gray-300 dark:hover:text-white"
              >
                <ChevronRight aria-hidden="true" strokeWidth={2.5} className={cn("size-3 transition-transform", allModels && "rotate-90")} />
                {copy(allModels ? "leaderboard.profile_modal.models.showFewer" : "leaderboard.profile_modal.models.showAll", { count: modelList.length })}
              </button>
            ) : null}
          </section>
        )}
      </div>

      {selectedBadge && (
        <React.Suspense fallback={null}>
          <BadgeDetailModal badge={selectedBadge} onClose={() => setSelectedBadge(null)} withheld={data.withheld} />
        </React.Suspense>
      )}
    </>
  );
}

/**
 * Modal that opens when a leaderboard row is clicked. Fetches the detailed
 * per-user profile from the edge function and renders hero/stats/streak/
 * heatmap/trend/provider sections. See
 * `dashboard/edge-patches/tokentracker-leaderboard-profile.ts` for the
 * canonical response shape.
 */
/**
 * Fetch the detailed per-user profile. Shared by the modal (enabled while
 * open) and the standalone page (always enabled). Returns { loading, error,
 * data }. A 404 from the function resolves to data:null (private / not-found,
 * shown as empty). A 404 because the server has no such function resolves to
 * error:"unavailable": a server without profile pages is not a profile that
 * is not public.
 */
export function useLeaderboardProfileData({ userId, period, accessToken, enabled = true }) {
  const [settled, setSettled] = useState(null);
  const { user: viewer } = useInsforgeAuth();
  const timeZone = useMemo(() => getBrowserTimeZone(), []);
  const tzOffsetMinutes = useMemo(() => getBrowserTimeZoneOffsetMinutes(), []);
  // The dialog stays mounted for its exit animation. Match the result during
  // render so a new open, viewer change or route change cannot briefly mount
  // the previous profile, its private badges or its like button.
  const request = useMemo(
    () => enabled && userId ? { userId, period: period || "week", viewerId: viewer?.id } : null,
    [enabled, userId, period, viewer?.id, accessToken],
  );

  useEffect(() => {
    if (!request) {
      setSettled(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      try {
        const token = accessToken ? await resolveAuthAccessTokenWithRetry(accessToken) : null;
        if (signal.aborted) return;
        const data = await getLeaderboardProfile({
          accessToken: token,
          userId: request.userId,
          period: request.period,
          timeZone,
          tzOffsetMinutes,
          signal,
        });
        if (!signal.aborted) setSettled({ request, error: null, data });
      } catch (err) {
        if (signal.aborted) return;
        // A server deployed from a bundle that had no profile function says
        // so itself: that is a server without profile pages, not a failed one.
        if (isFunctionMissingError(err)) {
          setSettled({ request, error: "unavailable", data: null });
        } else {
          setSettled({ request, error: err?.status === 404 ? null : err?.message || String(err), data: null });
        }
      }
    })();
    return () => controller.abort();
  }, [request, accessToken, timeZone, tzOffsetMinutes]);

  if (!request || settled?.request !== request)
    return { loading: Boolean(request), error: null, data: null };
  return { loading: false, error: settled.error, data: settled.data };
}

/** What a profile says when it could not be opened: that the server has no such pages, or that loading failed. */
export function ProfileFailure({ error }) {
  if (error === "unavailable") {
    return <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">{copy("leaderboard.profile_modal.unavailable")}</p>;
  }
  return <p className="text-sm text-red-500 dark:text-red-400">{copy("leaderboard.profile_modal.error")}</p>;
}

export function LeaderboardProfileModal({ isOpen, onClose, userId, period, accessToken }) {
  const { currency, rate } = useCurrency();
  const state = useLeaderboardProfileData({ userId, period, accessToken, enabled: isOpen });
  // Hover opens a badge tooltip while focus stays on another control (the
  // close button). The dialog sees Escape first; while a badge tooltip is
  // open, Escape closes the tooltip and keeps the dialog for the next press.
  const closeTooltipOnEscape = (event) => {
    if (event.key !== "Escape") return;
    const open = document.querySelector("[data-badge-tooltip][data-popup-open]");
    if (!open) return;
    event.preventDefault();
    open.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    event.stopPropagation();
  };

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open, eventDetails) => {
        if (!open) {
          if (eventDetails?.reason === "escape-key" && document.querySelector("[data-badge-tooltip][data-popup-open]")) {
            eventDetails.cancel();
            return;
          }
          onClose?.();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="cost-modal-backdrop" />
        <Dialog.Viewport className="fixed inset-0 z-[101] flex items-center justify-center p-4">
          <Dialog.Popup
            onKeyDown={closeTooltipOnEscape}
            className={cn(
              "cost-modal-popup",
              "relative w-full max-w-[540px] max-h-[calc(100vh-2rem)] flex flex-col",
              "rounded-2xl bg-white dark:bg-oai-gray-950",
              "shadow-[0_20px_60px_-20px_rgba(0,0,0,0.25)] dark:shadow-[0_20px_60px_-10px_rgba(0,0,0,0.65)]",
              "ring-1 ring-oai-gray-200 dark:ring-oai-gray-800 overflow-hidden",
              "dark:border-t dark:border-white/[0.08]",
            )}
          >
            <Dialog.Title render={<h2 className="sr-only" />}>
              {state.data?.user?.display_name || copy("leaderboard.profile_modal.loading")}
            </Dialog.Title>

            {state.loading && <ProfileSkeleton />}
            {!state.loading && state.error && (
              <div className="flex-1 flex items-center justify-center min-h-[280px]">
                <ProfileFailure error={state.error} />
              </div>
            )}
            {!state.loading && !state.error && !state.data && (
              <div className="flex-1 flex items-center justify-center min-h-[280px]">
                <p className="text-sm text-oai-gray-500 dark:text-oai-gray-400">
                  {copy("leaderboard.profile_modal.empty")}
                </p>
              </div>
            )}
            {!state.loading && !state.error && state.data && (
              <TokenFormatModeOverride mode={TOKEN_FORMAT_MODES.COMPACT}>
                <ProfileContent data={state.data} currency={currency} rate={rate} onClose={onClose} />
              </TokenFormatModeOverride>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
