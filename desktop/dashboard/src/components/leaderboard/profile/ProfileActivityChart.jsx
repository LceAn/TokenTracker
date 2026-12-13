import React, { useId, useMemo, useState } from "react";
import { copy, getCopyLocale } from "../../../lib/copy";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import {
  ACTIVITY_BUCKET_COUNTS,
  axisLabelIndexes,
  bucketActivity,
  bucketLabel,
  chooseRange,
  offeredRanges,
} from "../../../lib/profile-activity.js";
import { cn } from "../../../lib/cn";
import { SegmentedControl } from "../../../ui/components/SegmentedControl.jsx";

const RANGE_LABEL = {
  month: "leaderboard.profile_page.trend.range.month",
  week: "leaderboard.profile_page.trend.range.week",
  day: "leaderboard.profile_page.trend.range.day",
};

/**
 * A profile's days as bars: by month, by week or by day, the latest on the
 * right. The range a period opens on follows from how long the period is;
 * the others are there to choose while they have bars enough to show. The
 * tallest bar and the one still going on are drawn apart, and a bar that is
 * pointed at, or walked to by the arrows, says what it is.
 *
 * @param {object} props
 * @param {Array<{date: string, total_tokens: number}>} props.days one point per day, as the server sends them
 */
export function ProfileActivityChart({ days }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const [asked, setAsked] = useState(null);
  // The bar that is pointed at or walked to; none while the pointer is elsewhere.
  const [active, setActive] = useState(null);
  const locale = getCopyLocale();
  const groupId = useId();

  const list = useMemo(() => (Array.isArray(days) ? days : []), [days]);
  const offered = useMemo(() => offeredRanges(list), [list]);
  const range = chooseRange(offered, asked, list.length);
  const { buckets, total } = useMemo(() => {
    const all = bucketActivity(list, range);
    return { buckets: all.buckets.slice(-(ACTIVITY_BUCKET_COUNTS[range] || 12)), total: all.total };
  }, [list, range]);

  if (!range || buckets.length === 0) {
    return <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{copy("leaderboard.profile_page.trend.empty")}</p>;
  }

  const max = buckets.reduce((most, bucket) => Math.max(most, bucket.tokens), 0);
  const peak = buckets.reduce((top, bucket, index) => (bucket.tokens > buckets[top].tokens ? index : top), 0);
  const named = axisLabelIndexes(buckets.length);
  // A bar says a month with its year when pointed at; on the axis it has one bar's width.
  const labels = buckets.map((bucket) => bucketLabel(range, bucket, locale));
  const axisLabels = buckets.map((bucket) => bucketLabel(range, bucket, locale, { axis: true }));
  const shown = active !== null && active < buckets.length ? active : null;
  const barId = (index) => `${groupId}-${index}`;

  const walk = (event) => {
    const last = buckets.length - 1;
    let to = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") to = shown === null ? 0 : Math.min(last, shown + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") to = shown === null ? last : Math.max(0, shown - 1);
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = last;
    if (to === null) return;
    event.preventDefault();
    setActive(to);
  };

  // The name of a bar stands over its middle, kept inside the chart at either end.
  const centre = shown === null ? 0 : (shown + 0.5) / buckets.length;
  const shift = centre < 0.12 ? -15 : centre > 0.88 ? -85 : -50;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="leading-none">
          <div className="text-[11px] font-medium text-oai-gray-500 dark:text-oai-gray-400">{copy("leaderboard.profile_page.trend.total")}</div>
          <div title={formatTokensTooltip(total)} className="mt-1.5 text-xl font-black tabular-nums tracking-tight text-oai-black dark:text-white">
            {formatTokens(total)}
          </div>
        </div>
        {offered.length > 1 ? (
          <SegmentedControl
            options={offered.map((id) => ({ id, label: copy(RANGE_LABEL[id]) }))}
            value={range}
            onChange={(id) => {
              setAsked(id);
              setActive(null);
            }}
            ariaLabel={copy("leaderboard.profile_page.trend.range_aria")}
          />
        ) : null}
      </div>

      {/* The plot takes the height of the row it shares, which a long list of tools can make
          tall — up to a point: twelve bars stretched over more than that read as thin lines. */}
      <div
        tabIndex={0}
        role="group"
        aria-label={copy("leaderboard.profile_page.trend.title")}
        aria-activedescendant={shown === null ? undefined : barId(shown)}
        className="relative max-h-[26rem] min-h-40 flex-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500/50"
        onMouseLeave={() => setActive(null)}
        onKeyDown={walk}
        onBlur={() => setActive(null)}
      >
        <div
          className="absolute inset-0 flex items-stretch gap-[3px] border-b border-oai-gray-200/80 dark:border-oai-gray-800 sm:gap-1.5"
        >
          {buckets.map((bucket, index) => {
            const height = max > 0 ? (bucket.tokens / max) * 100 : 0;
            const lit = shown === index;
            return (
              <div
                key={bucket.key}
                id={barId(index)}
                role="img"
                aria-label={copy("leaderboard.profile_page.trend.bar_aria", { label: labels[index], value: formatTokens(bucket.tokens) })}
                className={cn(
                  "relative flex-1 rounded-sm transition-colors",
                  lit ? "bg-oai-gray-100 dark:bg-oai-gray-800/70" : "hover:bg-oai-gray-50 dark:hover:bg-oai-gray-900/50",
                )}
                onMouseEnter={() => setActive(index)}
              >
                {bucket.tokens > 0 ? (
                  <span
                    className={cn(
                      "absolute inset-x-0 bottom-0 min-h-[3px] rounded-t-[3px] transition-colors",
                      lit || index === peak
                        ? "bg-oai-brand-600 dark:bg-oai-brand-300"
                        : bucket.latest
                          ? "bg-oai-brand-300 dark:bg-oai-brand-500/50"
                          : "bg-oai-brand-500/75 dark:bg-oai-brand-400/70",
                    )}
                    style={{ height: `${height}%` }}
                  />
                ) : (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-oai-gray-200/80 dark:bg-oai-gray-800" />
                )}
              </div>
            );
          })}
        </div>
        {shown !== null ? (
          <div
            className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-oai-black px-2 py-1 text-[11px] leading-4 text-white shadow-md dark:bg-oai-gray-800 dark:text-oai-gray-100"
            style={{
              left: `${centre * 100}%`,
              bottom: `calc(${(buckets[shown].tokens / Math.max(max, 1)) * 100}% + 6px)`,
              transform: `translateX(${shift}%)`,
            }}
          >
            {labels[shown]}
            <span className="ml-1.5 font-semibold tabular-nums">{formatTokens(buckets[shown].tokens)}</span>
            {buckets[shown].latest ? (
              <span className="ml-1.5 text-oai-gray-400 dark:text-oai-gray-500">{copy("leaderboard.profile_page.trend.latest")}</span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div aria-hidden className="mt-1.5 flex gap-[3px] text-[10px] leading-4 text-oai-gray-400 dark:text-oai-gray-500 sm:gap-1.5 sm:text-[11px]">
        {buckets.map((bucket, index) => (
          <span
            key={bucket.key}
            className={cn(
              "min-w-0 flex-1 truncate",
              !named.includes(index) && "invisible",
              index === 0 && "text-left",
              index === buckets.length - 1 && "text-right",
              index > 0 && index < buckets.length - 1 && "text-center",
            )}
          >
            {axisLabels[index]}
          </span>
        ))}
      </div>
    </div>
  );
}

export default ProfileActivityChart;
