import React, { useId } from "react";
import { copy } from "../../lib/copy";
import { formatTokensCompact } from "../../lib/format-tokens.js";
import { RunningWidget } from "../../ui/theme/RunningWidget.jsx";
import { hasPeriod, isInstrument, metricPairs, readWidgetDesign, widgetSeries, widgetStatus } from "./widget-data.js";
import "./widget-face.css";

function Trend({ cells, peak }) {
  const id = useId().replaceAll(":", "");
  const y = tokens => 47 - (peak ? 44 * tokens / peak : 0);
  const points = cells.map((cell, index) => {
    const x = cells.length === 1 ? 144 : index * 286 / (cells.length - 1) + 1;
    return x + "," + y(cell.tokens);
  }).join(" ");
  return (
    <svg className="tt-wf-plot" viewBox="0 0 288 50" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".34" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <polygon fill={"url(#" + id + ")"} points={"1,50 " + points + " 287,50"} />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={cells.length === 1 ? 144 : 286} cy={y(cells.at(-1).tokens)} r={2.3} fill="currentColor" />
    </svg>
  );
}

function Heatmap({ cells, peak }) {
  const columns = cells.length <= 7 ? cells.length : cells.length <= 30 ? 10 : 15;
  return (
    <span className="tt-wf-heat" style={{ gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))" }} aria-hidden="true">
      {cells.map(({ day, tokens }) => (
        <span key={day} title={day + " · " + formatTokensCompact(tokens)} style={{
          backgroundColor: tokens ? "var(--wf-accent)" : "var(--wf-line)",
          opacity: tokens ? 0.23 + Math.sqrt(tokens / peak) * 0.77 : 1,
        }} />
      ))}
    </span>
  );
}

function SeriesFace({ view, series }) {
  const { cells, active, total, requested } = series;
  const days = copy("wrapped.days", { count: active });
  const range = copy("wrapped.days", { count: requested });
  if (view === "activity") {
    return (
      <span className="tt-wf-activity">
        <span className="tt-wf-ring" style={{ "--wf-ratio": (active / requested) * 360 + "deg" }}>
          <strong>{Math.round(active / requested * 100) + "%"}</strong>
        </span>
        <span className="tt-wf-stats">
          <strong>{days}</strong>
          <span>{cells[0].day.slice(5) + " – " + cells.at(-1).day.slice(5)}</span>
          <span>{formatTokensCompact(total) + " · " + range}</span>
        </span>
      </span>
    );
  }
  return (
    <span className="tt-wf-series">
      <span className="tt-wf-sum">
        <strong>{formatTokensCompact(total)}</strong>
        <span>{copy("widgets.preview.heatmap_summary", { days: active })}</span>
      </span>
      {view === "trend" ? <Trend {...series} /> : <Heatmap {...series} />}
      <span className="tt-wf-dates"><span>{cells[0].day.slice(5)}</span><span>{cells.at(-1).day.slice(5)}</span></span>
    </span>
  );
}

function ModelsFace({ models, count }) {
  return (
    <span className="tt-wf-models">
      {models.slice(0, count).map(({ name, source, percent }, i) => {
        const score = Math.max(0, Math.min(100, parseFloat(percent) || 0));
        return (
          <span key={name + source + i} className="tt-wf-model">
            <span title={name}>{name}</span>
            <span className="tt-wf-track"><span style={{ width: score + "%" }} /></span>
            <strong>{score + "%"}</strong>
          </span>
        );
      })}
    </span>
  );
}

export function WidgetSummary({ pairs }) {
  return (
    <span className="tt-wf-balance">
      {pairs.map(({ id, label, value }) => (
        <span className="tt-wf-reading" key={id}>
          <span title={label}>{label}</span>
          <strong title={String(value)} data-length={String(value).length > 8 ? "long" : undefined}>{value}</strong>
        </span>
      ))}
    </span>
  );
}

export function CompactLimits({ limits, empty }) {
  if (!limits.length) {
    return <span className="tt-wf-message">{empty}</span>;
  }
  return (
    <span className="tt-wf-limits">
      {limits.map(({ id, label, remaining, reading, reset, details, title }) => (
        <span key={id} className="tt-wf-limit" data-low={remaining <= 10 || undefined} title={title}>
          <span>{label}</span>
          <strong>{reading}<small>{copy("quota.percent")}</small></strong>
          <span title={details}>{reset}</span>
          <span className="tt-wf-track" style={{ "--wf-progress": remaining + "%" }}><span style={{ width: remaining + "%" }} /></span>
        </span>
      ))}
    </span>
  );
}

export function WidgetFace({ options, usage, failed, expanded = false }) {
  const { view, period, size, primary, secondary } = options;
  if (isInstrument(view)) {
    const design = readWidgetDesign(options);
    const widget = { bar: "round", accent: "auto", ...design, kind: view, layout: size === "square" ? "square" : "wide" };
    return (
      <div className="tt-wf-instrument">
        <RunningWidget key={view + "-" + (widget.minutes ?? 25)} widget={widget} />
      </div>
    );
  }
  const status = widgetStatus(view, usage, failed);
  if (status) {
    return <span role="status" className="tt-wf-message">{copy(status)}</span>;
  }
  const series = hasPeriod(view) ? widgetSeries(usage.daily, period) : null;
  const pairs = metricPairs(usage, primary, secondary);
  return (
    <span className="tt-wf-content">
      {series && <SeriesFace series={series} view={view} />}
      {view === "models" && <ModelsFace models={usage.models} count={expanded ? 5 : size === "wide" ? 4 : 3} />}
      {view === "summary" && <WidgetSummary pairs={pairs} />}
      {expanded && (
        <span className="tt-wf-details">
          {(series ? [
            { id: "high", label: copy("widgets.win.high"), value: formatTokensCompact(series.peak) },
            ...metricPairs(usage, "tokens", "cost"),
          ] : view === "models" ? metricPairs(usage, "month", "average")
            : [...metricPairs(usage, "tokens", "cost"), ...metricPairs(usage, "conversations", "week"),
              ...metricPairs(usage, "month", "average"), ...metricPairs(usage, "active")].filter(
                item => !pairs.some(pair => pair.id === item.id))).map(({ id, label, value }) => (
            <span key={id}><span>{label}</span><strong>{value}</strong></span>
          ))}
        </span>
      )}
    </span>
  );
}

export function widgetPeriodText({ view, period }) {
  if (view === "models") return copy("wrapped.days", { count: 30 });
  return hasPeriod(view) ? copy("wrapped.days", { count: Number(period) }) : null;
}
