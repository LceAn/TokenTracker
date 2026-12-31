import { cn } from "../../../lib/cn";
import { TabList, Tab } from "../../components/GlassControls.jsx";
import React, { useMemo, useRef, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { buildActivityHeatmap } from "../../../lib/activity-heatmap";
import { copy } from "../../../lib/copy";
import { useTheme } from "../../../hooks/useTheme.js";
import { useCurrency } from "../../../hooks/useCurrency.js";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { formatUsdCurrency } from "../../../lib/format";
import { TOKEN_FORMAT_MODES } from "../../../lib/token-format.js";
import { ActivityHeatmap3D, PALETTES } from "./ActivityHeatmap3D";
import { Maximize2, RotateCcw, X, Info, Play, Pause } from "lucide-react";

import { HeatmapCalendar } from "./HeatmapCalendar.jsx";

const accents = {
  ocean: { rawColor: "#459ce8", accentText: "text-blue-600 dark:text-blue-300" },
  emerald: { rawColor: "#10b981", accentText: "text-emerald-600 dark:text-emerald-300" },
  neon: { rawColor: "#a855f7", accentText: "text-purple-600 dark:text-purple-300" },
  amber: { rawColor: "#f59e0b", accentText: "text-amber-600 dark:text-amber-300" },
};

function PalettePicker({ palette, onChange }) {
  return (
    <div className="tt-heatmap-tools flex items-center" role="group" aria-label={copy("heatmap.3d.modal.legend.title")}>
      {Object.entries(accents).map(([key, accent]) => (
        <button
          type="button"
          key={key}
          title={copy(`heatmap.3d.modal.palette.${key}`)}
          aria-label={copy(`heatmap.3d.modal.palette.${key}`)}
          aria-pressed={palette === key}
          onClick={() => onChange(key)}
          className="tt-focus-ring grid size-6 place-items-center rounded-full"
        >
          <span
            className="size-3 rounded-full transition-transform hover:scale-110"
            style={{
              background: accent.rawColor,
              outline: palette === key ? `1.5px solid ${accent.rawColor}` : "none",
              outlineOffset: 2,
            }}
          />
        </button>
      ))}
    </div>
  );
}

export function ActivityHeatmap({
  heatmap,
  periodCost,
  periodTotal,
  loading = false,
  timeZoneLabel,
  timeZoneShortLabel,
  hideLegend = false,
  // When `true`, the heatmap renders bare: no outer card chrome (rounded
  // border + bg + padding), no inner title row (heading + 2D/3D toggle +
  // timezone label). Use this when the host already provides a section
  // wrapper (e.g. the leaderboard profile modal). Default keeps the
  // standalone dashboard appearance.
  embedded = false,
}) {
  const { resolvedTheme } = useTheme();
  const { currency, rate } = useCurrency();
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const isDark = resolvedTheme === "dark";
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [modalAutoRotate, setModalAutoRotate] = useState(false);
  const resetViewRef = useRef(null);
  const inlineViewRef = useRef(null);
  const expandRef = useRef(null);
  const [activePalette, setActivePalette] = useState(() => {
    if (embedded) return "emerald";
    try {
      const saved = window.localStorage.getItem("tt:heatmap-palette");
      return Object.hasOwn(PALETTES, saved) ? saved : "ocean";
    } catch {
      return "ocean";
    }
  });
  const activeAccent = accents[activePalette];
  const activeAccentColors = PALETTES[activePalette][isDark ? "dark" : "light"];
  const changePalette = (key) => {
    setActivePalette(key);
    try { window.localStorage.setItem("tt:heatmap-palette", key); } catch { /* session only */ }
  };

  const monthLabels = [
    copy("heatmap.month.jan"),
    copy("heatmap.month.feb"),
    copy("heatmap.month.mar"),
    copy("heatmap.month.apr"),
    copy("heatmap.month.may"),
    copy("heatmap.month.jun"),
    copy("heatmap.month.jul"),
    copy("heatmap.month.aug"),
    copy("heatmap.month.sep"),
    copy("heatmap.month.oct"),
    copy("heatmap.month.nov"),
    copy("heatmap.month.dec"),
  ];

  const handleOpenModal = () => {
    setIsClosing(false);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsClosing(true);
  };

  const finishClose = React.useCallback(() => {
    setIsModalOpen(false);
    setModalAutoRotate(false);
    expandRef.current?.focus({ preventScroll: true });
    setIsClosing(false);
  }, []);

  // WebView2 can omit animationend, especially with reduced motion.
  useEffect(() => {
    if (!isClosing) return;
    const timer = window.setTimeout(finishClose, 250);
    return () => window.clearTimeout(timer);
  }, [finishClose, isClosing]);

  // 监听全局键盘事件，按 Escape 键优雅退场
  useEffect(() => {
    if (!isModalOpen || isClosing) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleCloseModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen, isClosing]);

  const [view, setView] = useState(() => {
    // Embedded hosts (e.g. the leaderboard profile modal) have no 2D/3D
    // toggle and must always render the compact 2D grid. Ignore the persisted
    // dashboard preference so a user who picked 3D on the dashboard doesn't
    // see 3D inside the modal.
    if (embedded) return "2d";
    try {
      const stored = window.localStorage?.getItem("tt:heatmap-view");
      return stored === "3d" ? "3d" : "2d";
    } catch {
      return "2d";
    }
  });
  useEffect(() => {
    // Only the standalone dashboard owns the persisted preference; embedded
    // instances must not write it back (would clobber the dashboard's 3D pick).
    if (embedded) return;
    try { window.localStorage?.setItem("tt:heatmap-view", view); } catch { /* ignore */ }
  }, [view, embedded]);

  const weekStartsOn = heatmap?.week_starts_on === "mon" ? "mon" : "sun";

  const normalized = useMemo(() => {
    if (heatmap?.grain) return heatmap;
    const source = Array.isArray(heatmap?.weeks) ? heatmap.weeks : [];
    if (!source.length) return { weeks: [] };

    const rows = [];
    for (const week of source) {
      for (const cell of Array.isArray(week) ? week : []) {
        if (!cell?.day) continue;
        rows.push({
          day: cell.day,
          total_tokens: cell.total_tokens ?? cell.value ?? 0,
          billable_total_tokens: cell.billable_total_tokens ?? cell.value ?? cell.total_tokens ?? 0,
          models: cell.models ?? null,
        });
      }
    }

    return buildActivityHeatmap({
      dailyRows: rows,
      weeks: Math.max(52, source.length),
      to: heatmap?.to,
      weekStartsOn,
    });
  }, [heatmap, weekStartsOn]);

  const weeks = normalized?.weeks || [];

  const { grain, from, to } = normalized;
  const tiles = grain && !normalized.calendar;
  const ordered = useMemo(() => weeks.flat().filter(Boolean).sort((a, b) => a.day.localeCompare(b.day)), [weeks]);
  const stats = useMemo(() => {
    let totalTokens = 0, activeDays = 0, count = 0, streak = 0, maxStreak = 0;
    let maxSingleDay = { day: null, value: 0 };
    for (const cell of ordered) {
      if (cell.future || cell.missing) {
        streak = 0;
        continue;
      }
      count++;
      totalTokens += cell.value;
      if (cell.value > 0) {
        activeDays++;
        maxStreak = Math.max(maxStreak, ++streak);
        if (cell.value > maxSingleDay.value) maxSingleDay = cell;
      } else {
        streak = 0;
      }
    }
    const activeRate = count ? `${(activeDays / count * 100).toFixed(1)}%` : "—";
    // The summary can include records outside the available hourly/monthly detail.
    return { totalTokens: periodTotal ?? totalTokens, activeDays, activeRate, maxSingleDay, maxStreak };
  }, [ordered, periodTotal]);

  const estimatedCostLabel = periodCost || (heatmap?.total_cost_usd != null
    ? formatUsdCurrency(heatmap.total_cost_usd, { currency, rate }) : "—");
  const activeLabel = copy(grain === "hour" ? "heatmap.range.slots"
    : grain === "month" ? "heatmap.range.months" : "identity_card.streak_label");
  const range = grain && (from === to ? from : `${from} – ${to}`);

  // A time or month axis advances left to right. Group half-hours
  // within each hour so that the tick under a bar stays unambiguous.
  const sceneWeeks = useMemo(() => {
    if (grain !== "hour" && grain !== "month") return weeks;
    const depth = Math.ceil(ordered.length / 24) || 1;
    return Array.from({ length: Math.ceil(ordered.length / depth) },
      (_, i) => ordered.slice(i * depth, (i + 1) * depth));
  }, [ordered, weeks, grain]);
  const formatModalTokens = (value) =>
    formatTokens(value, { mode: TOKEN_FORMAT_MODES.COMPACT, decimals: 2 });

  const dayLabels =
    weekStartsOn === "mon"
      ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => copy(`heatmap.day.${d.toLowerCase()}`))
      : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => copy(`heatmap.day.${d.toLowerCase()}`));

  if (!weeks.length) {
    return (
      <div className="py-8 text-center text-sm text-oai-gray-500 dark:text-oai-gray-400">
        {copy(loading ? "trend.zoom.loading" : "heatmap.empty")}
      </div>
    );
  }

  const is3d = view === "3d";
  const expandLabel = copy(is3d ? "heatmap.3d.hover_tip" : "trend.zoom.open_aria");
  const zone = timeZoneShortLabel || copy("heatmap.legend.utc");
  const modalHost = isModalOpen && (document.getElementById("root") || document.body);
  const weekdays = dayLabels.map((_, i) => dayLabels[(i + (normalized.weekday || 0)) % 7]);
  const axis = tiles ? sceneWeeks.map(([cell], index) => ({
    index,
    label: grain === "day" ? weekdays[index] : grain === "month" ? cell.day.slice(2) : cell.day.slice(11, 16),
  })) : null;
  const calendar = (expanded) => (
    <HeatmapCalendar
      weeks={weeks}
      months={monthLabels}
      days={weekdays}
      tiles={tiles ? grain : null}
      monday={weekStartsOn === "mon"}
      colors={activeAccentColors}
      embedded={embedded}
      expanded={expanded}
    />
  );
  const picker = () => <PalettePicker palette={activePalette} onChange={changePalette} />;
  function legend() {
    return (
      <div className="flex items-center gap-1.5 text-[10px] text-oai-gray-500 dark:text-oai-gray-400">
        <span>{copy("heatmap.legend.less")}</span>
        <div className="flex gap-0.5">
          {activeAccentColors.map((color, i) => (
            <span key={i} className="size-2.5 rounded-[2px]" style={{ background: color }} />
          ))}
        </div>
        <span>{copy("heatmap.legend.more")}</span>
      </div>
    );
  }

  return (
    <div
      data-grain={grain}
      data-tt-card={embedded ? undefined : ""}
      className={cn("tt-activity relative", !embedded && "rounded-xl border border-oai-gray-200 dark:border-oai-gray-800 bg-white dark:bg-oai-gray-900 p-5")}
    >
      {!embedded && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-medium text-oai-gray-700 dark:text-oai-gray-200" title={timeZoneLabel || zone}>
                {copy("heatmap.title")}
              </h3>
              <span className="tt-activity-zone text-[10px] text-oai-gray-500 dark:text-oai-gray-400" title={timeZoneLabel}>{zone}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <TabList
                value={view}
                role="tablist"
                aria-label={copy("heatmap.title")}
                className="flex rounded-full bg-oai-gray-100 p-0.5 text-[11px] dark:bg-white/5"
              >
                {["2d", "3d"].map(mode => (
                  <Tab
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={view === mode}
                    onClick={() => setView(mode)}
                    className={cn(
                      "rounded-full px-3 py-1 font-medium transition-colors",
                      view === mode
                        ? "bg-white text-oai-black shadow-sm dark:bg-oai-gray-700 dark:text-oai-white"
                        : "text-oai-gray-500 hover:text-oai-gray-800 dark:text-oai-gray-400 dark:hover:text-oai-gray-200"
                    )}
                  >
                    {copy(`heatmap.view.${mode}`)}
                  </Tab>
                ))}
              </TabList>
              <button
                ref={expandRef}
                type="button"
                aria-label={expandLabel}
                title={expandLabel}
                onClick={handleOpenModal}
                className="tt-focus-ring grid size-7 place-items-center rounded-full text-oai-gray-500 hover:bg-oai-gray-100 dark:text-oai-gray-400 dark:hover:bg-white/10"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          </div>
          <div className="tt-heatmap-meta mb-4 mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-oai-gray-500 dark:text-oai-gray-400">
            <span>
              {activeLabel}{" "}
              <strong className="font-semibold text-oai-gray-800 dark:text-oai-gray-100">{stats.activeDays}</strong>
            </span>
            {stats.maxSingleDay.day && (
              <span title={copy("heatmap.tooltip.tokens", { day: stats.maxSingleDay.day, value: formatTokensTooltip(stats.maxSingleDay.value) })}>
                {copy("share.card.stats.peak")}{" "}
                <strong className="font-semibold text-oai-gray-800 dark:text-oai-gray-100">
                  {formatTokens(stats.maxSingleDay.value, { mode: TOKEN_FORMAT_MODES.COMPACT, decimals: 1 })}
                </strong>{" "}{copy("heatmap.unit.tokens")}
              </span>
            )}
          </div>
        </>
      )}

      {is3d ? (
        <div className="tt-skyline relative">
          <ActivityHeatmap3D
            weeks={sceneWeeks}
            axis={axis}
            months={monthLabels}
            isDark={isDark}
            palette={activePalette}
            interactive
            inline
            onExpand={handleOpenModal}
            onResetViewRef={inlineViewRef}
          />
          <button
            type="button"
            title={copy("heatmap.3d.modal.control.reset")}
            aria-label={copy("heatmap.3d.modal.control.reset")}
            onClick={() => inlineViewRef.current?.reset()}
            className="tt-focus-ring absolute top-0 right-0 grid size-6 place-items-center rounded-full text-oai-gray-500 hover:bg-oai-gray-100 dark:text-oai-gray-400 dark:hover:bg-white/10"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      ) : calendar(isModalOpen)}

      {!hideLegend && (
        <div className={cn("mt-3 flex flex-wrap items-center gap-2", embedded ? "justify-center" : "justify-between")}>
          {legend()}
          {!embedded && picker()}
        </div>
      )}

      {/* Keep the overlay inside #root for transparent WebView2 composition,
          but outside the card's CSS containment and scrolling ancestors. */}
      {modalHost && createPortal(
        <div
          style={{ position: "fixed" }}
          role="dialog"
          aria-modal="true"
          aria-label={copy(is3d ? "heatmap.3d.modal.title" : "heatmap.title")}
          onAnimationEnd={e => { if (e.target === e.currentTarget && isClosing) finishClose(); }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
          className="tt-heatmap-dialog fixed inset-0 z-[1000] flex items-center justify-center p-3 md:p-6 backdrop-blur-md bg-black/15 dark:bg-black/40"
          data-closing={isClosing}
        >
          {/* Modal Container */}
          <div className="relative w-full max-w-6xl h-[88vh] max-h-[760px] backdrop-blur-2xl bg-white/90 dark:bg-oai-gray-900/90 border border-oai-gray-200/50 dark:border-white/10 shadow-2xl rounded-2xl flex flex-col-reverse md:flex-row overflow-hidden">

            {/* Close Button */}
            <button
              type="button"
              autoFocus
              onClick={handleCloseModal}
              aria-label={copy("shared.dialog.close")}
              className="absolute top-4 right-4 z-50 p-2 rounded-full border border-oai-gray-200/60 dark:border-oai-gray-800/60 bg-white/50 dark:bg-oai-gray-900/50 text-oai-gray-500 dark:text-oai-gray-400 hover:text-oai-gray-900 dark:hover:text-white hover:rotate-90 hover:scale-105 active:scale-95 transition-all duration-300"
            >
              <X size={16} />
            </button>

            {/* Left Side: Stats and Controls */}
            <div className="w-full max-h-[43%] md:max-h-none md:w-[320px] shrink-0 border-b md:border-b-0 md:border-r border-zinc-200/50 dark:border-zinc-800/40 p-5 md:p-6 flex flex-col gap-6 overflow-y-auto backdrop-blur-md bg-zinc-50/50 dark:bg-zinc-950/50">

              {/* Header Badge & Title */}
              <div>
                <div className="flex items-center gap-1.5 select-none">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: activeAccent.rawColor }} />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5" style={{ backgroundColor: activeAccent.rawColor }} />
                  </span>
                  <span className="text-[9px] font-extrabold uppercase tracking-widest font-mono text-zinc-400 dark:text-zinc-500">
                    {is3d ? copy("heatmap.3d.modal.eyebrow") : copy("heatmap.view.2d")}
                  </span>
                </div>
                <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight leading-none mt-2 select-none">
                  {copy(is3d ? "heatmap.3d.modal.title" : "heatmap.title")}
                </h4>
                <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500 mt-2 font-normal select-none">
                  {range || zone}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-4 border-t border-zinc-200/50 py-4 dark:border-zinc-800/50">
                {[
                  [copy("usage.summary.total"), formatModalTokens(stats.totalTokens), formatTokensTooltip(stats.totalTokens)],
                  [copy("heatmap.range.cost"), estimatedCostLabel],
                  [activeLabel, stats.activeDays],
                  [copy("heatmap.range.rate"), stats.activeRate],
                  [copy("heatmap.range.streak"), stats.maxStreak],
                  [copy("share.card.stats.peak"), stats.maxSingleDay.value
                    ? formatModalTokens(stats.maxSingleDay.value)
                    : copy("heatmap.3d.modal.stats.no_data"), formatTokensTooltip(stats.maxSingleDay.value)],
                ].map(([label, value, exact]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{label}</dt>
                    <dd className="mt-1 break-words text-lg font-semibold tabular-nums" title={exact || String(value)}>{value}</dd>
                  </div>
                ))}
              </dl>
              {stats.maxSingleDay.day && (
                <p className="text-xs tabular-nums text-oai-gray-500 dark:text-oai-gray-400">
                  {copy("share.card.stats.peak")} · {stats.maxSingleDay.day}
                </p>
              )}

              <div className="mt-auto border-t border-zinc-200/50 dark:border-zinc-800/50 pt-4 select-none">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest font-mono">
                      {copy("heatmap.3d.modal.legend.title")}
                    </span>
                    <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      {copy(`heatmap.3d.modal.palette.${activePalette}`)}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {activeAccentColors.map((color, idx) => (
                      <div
                        key={idx}
                        className="flex-1 h-1 rounded-[2px]"
                        style={{ backgroundColor: color }}
                        title={copy("heatmap.tooltip.level", { level: idx })}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="min-h-0 min-w-0 flex-1 relative flex flex-col items-center justify-center p-4">
              <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full border border-oai-gray-200/60 dark:border-white/10 bg-white/80 dark:bg-oai-gray-900/80 px-2 py-1 shadow-sm z-30">
                {picker()}
                {is3d && (
                  <>
                    <div className="w-px h-4 bg-oai-gray-200 dark:bg-oai-gray-800" />
                    <HeatmapActions
                      playing={modalAutoRotate}
                      onPlay={() => {
                        const next = !modalAutoRotate;
                        setModalAutoRotate(next);
                        resetViewRef.current?.toggleAutoRotate(next);
                      }}
                      onReset={() => {
                        setModalAutoRotate(false);
                        resetViewRef.current?.reset();
                      }}
                      accent={activeAccent.accentText}
                    />
                  </>
                )}
              </div>
              {is3d ? (
                <>
                  <ActivityHeatmap3D
                    weeks={sceneWeeks}
                    axis={axis}
                    months={monthLabels}
                    isDark={isDark}
                    interactive
                    palette={activePalette}
                    autoRotateInit={modalAutoRotate}
                    onResetViewRef={resetViewRef}
                  />
                  <div className="absolute bottom-4 flex items-center gap-1.5 text-[11px] text-oai-gray-500 dark:text-oai-gray-400 select-none pointer-events-none">
                    <Info size={12} className={activeAccent.accentText} />
                    <span>{copy("heatmap.3d.modal.footer.tip")}</span>
                  </div>
                </>
              ) : (
                <div className="tt-activity w-full max-h-full overflow-y-auto px-2 pt-14 pb-6">
                  {calendar(false)}
                  <div className="mt-5 flex justify-center">{legend()}</div>
                </div>
              )}
            </div>
          </div>
        </div>,
        modalHost,
      )}
    </div>
  );
}

function HeatmapActions({ playing, onPlay, onReset, accent }) {
  const play = playing ? copy("heatmap.3d.modal.control.pause") : copy("heatmap.3d.modal.control.play");
  const reset = copy("heatmap.3d.modal.control.reset");
  const PlayIcon = playing ? Pause : Play;
  const button = "tt-focus-ring inline-flex items-center justify-center p-1.5 rounded-full transition-all duration-200 hover:bg-oai-gray-100 dark:hover:bg-oai-gray-800";
  const idle = "text-oai-gray-500 dark:text-oai-gray-400 hover:text-oai-gray-600 dark:hover:text-oai-gray-250";
  return (
    <div className="flex items-center gap-1 pr-1">
      <button type="button" aria-label={play} title={play} onClick={onPlay} className={cn(button, playing ? accent : idle)}>
        <PlayIcon size={12} />
      </button>
      <button type="button" aria-label={reset} title={reset} onClick={onReset} className={cn(button, idle)}>
        <RotateCcw size={12} />
      </button>
    </div>
  );
}
