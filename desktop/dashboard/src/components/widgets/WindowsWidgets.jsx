import React, { useEffect, useState } from "react";
import {
  Activity, ArrowUpRight, BatteryFull, CalendarDays, CalendarRange, ChartNoAxesCombined, Check, Clock, Timer,
  ChevronUp, Gauge, LayoutDashboard, PanelBottom, RefreshCw, RotateCcw, Rows3,
  Volume2, Wifi,
} from "lucide-react";
import { copy } from "../../lib/copy";
import { LATEST_RELEASE_URL } from "../../lib/release-repo";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { Select } from "../../ui/components";
import { ToggleSwitch } from "../settings/Controls.jsx";
import { CompactLimits, WidgetFace } from "./WidgetFace.jsx";
import { WidgetShell } from "./WidgetShell.jsx";
import {
  hasPeriod, isInstrument, LIMIT_METRICS, metricName, readWidgetDesign, metricPairs, widgetSize, widgetStatus, WIDGET_DEFAULTS, WIDGET_METRICS, WIDGET_VIEWS,
} from "./widget-data.js";
import "./widgets-page.css";

const VIEW_ICONS = { quota: Gauge, summary: LayoutDashboard, trend: ChartNoAxesCombined,
  heatmap: CalendarDays, models: Rows3, activity: Activity, clock: Clock, focus: Timer, calendar: CalendarRange };
const SIZES = { compact: "settings.usage.compact", standard: "settings.usage.standard", wide: "widgets.win.wide", square: "studio.frame.square" };
const SURFACES = { glass: "settings.appearance.glass.label", solid: "widgets.win.solid",
  dunes: "settings.theme.look.backdrop_dunes", ocean: "widgets.win.ocean" };
const TONES = { auto: "widgets.win.follows", light: "settings.appearance.theme.light", dark: "settings.appearance.theme.dark" };

// Sample values belong to the editor only. The native overlay has no fallback
// data and never imports this page.
const SAMPLE = {
  limits: Object.fromEntries(Object.keys(LIMIT_METRICS).map((id, i) => [id, (72 + 17 * i) % 100 + "%"])),
  totalTokens: "3.2B", totalCost: "$926.08",
  tokens: "6.8M", cost: "$18.42", conversations: "26", week: "36.2M", month: "126.5M",
  average: "5.5M", active: "6",
  daily: Array.from({ length: 90 }, (_, index) => ({
    day: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
    tokens: index % 7 === 0 || index % 13 === 0 ? 0 : Math.round(
      3400000 * (1.15 + Math.sin(index * 0.85) * 0.47 + Math.cos(index * 0.27 + 1) * 0.63)),
  })),
  models: [
    { name: "Claude Sonnet", percent: 48.2 }, { name: "GPT-5.4", percent: 33.5 },
    { name: "Gemini Pro", percent: 12.8 }, { name: "DeepSeek", percent: 5.5 },
  ],
};

function sampleLimits() {
  return [["claude", 72, 1, 42], ["codex", 46, 3, 10]].map(([id, remaining, hours, minutes]) => ({
    id, remaining, label: copy(id === "claude" ? "limits.provider.claude" : "limits.provider.codex"),
    reading: String(remaining), reset: copy("widgets.preview.reset_hours_minutes", { hours, minutes }),
  }));
}

function Row({ label, children, className = "" }) {
  return <div className={"tt-wc-row " + className}><span>{copy(label)}</span>{children}</div>;
}

function Choices({ label, options, value, set, swatch = false }) {
  return (
    <Row label={label} className={swatch ? "tt-wc-swatches" : ""}>
      <div className="tt-wc-choices" role="group" aria-label={copy(label)}>
        {Object.entries(options).map(([id, key]) => (
          <button key={id} type="button" aria-pressed={value === id} className="tt-focus-ring" onClick={() => set(id)}>
            {swatch && <span data-swatch={id} aria-hidden />}
            <span>{key ? copy(key) : copy("wrapped.days", { count: Number(id) })}</span>
          </button>
        ))}
      </div>
    </Row>
  );
}

function MetricControls({ tray, options, change, disabled }) {
  const primary = tray ? "trayPrimary" : "primary";
  const secondary = tray ? "traySecondary" : "secondary";
  const hasNote = [primary, secondary].some(field => {
    return Object.hasOwn(LIMIT_METRICS, options[field]) || ["totalCost", "totalTokens"].includes(options[field]);
  });
  return (
    <div className="tt-wc-metrics" role="group" aria-label={copy("widgets.win.metric")}>
      {[primary, secondary].map((field, index) => {
        const label = copy(index ? "widgets.win.secondary" : "widgets.win.primary");
        const items = Object.keys({ ...WIDGET_METRICS, ...LIMIT_METRICS }).filter(key => !index || key !== options[primary])
          .map(value => ({ value, label: metricName(value) }));
        if (index) items.push({ value: "none", label: copy("menubar.metric.none") });
        return (
          <div className="tt-wc-field" key={field}>
            <span>{label}</span>
            <Select value={options[field]} ariaLabel={label} options={items} disabled={disabled}
              onValueChange={value => change(field, value)} className="w-full justify-between px-3 py-2 text-sm font-medium" />
          </div>
        );
      })}
      {hasNote && (
        <p className="tt-wc-hint" style={{ gridColumn: "1 / -1", marginTop: 0 }}>{copy("widgets.win.metrics_hint")}</p>
      )}
    </div>
  );
}

function WidgetPicker({ value, onChange }) {
  return (
    <div className="tt-wc-picker" role="group" aria-label={copy("widgets.win.view")}>
      {Object.entries(WIDGET_VIEWS).map(([id, label]) => {
        const Icon = VIEW_ICONS[id];
        return (
          <button type="button" key={id} aria-pressed={value === id} data-widget={id}
            className="tt-focus-ring" onClick={() => onChange(id)}>
            <Icon size={19} aria-hidden strokeWidth={1.8} />
            <span>{copy(label)}</span>
            {value === id && <Check size={13} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

function TrayPreview({ options, usage, darkGlyph }) {
  const metrics = metricPairs(usage, options.trayPrimary, options.traySecondary);
  return (
    <div className="tt-wc-tray" data-dark-glyph={darkGlyph} aria-label={copy("widgets.win.system")}>
      <div>
        <strong><img src="/app-icon.png" width={19} height={19} alt="" />{copy("shared.app_name")}</strong>
        {options.trayStats && metrics.map(({ id, label, value }) => (
          <span key={id}><span>{label}</span><strong>{value}</strong></span>
        ))}
      </div>
      <div aria-hidden>
        <ChevronUp size={16} />
        <span className="tt-wc-glyph" data-tray-design={options.trayDesign} />
        <Wifi size={16} /><Volume2 size={16} /><BatteryFull size={18} />
        <span>{new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date())}</span>
      </div>
    </div>
  );
}

function WidgetPreview({ options, settings, tray }) {
  const { view } = options;
  const light = options.theme === "auto" ? (settings?.widgetLight ?? !document.documentElement.classList.contains("dark")) : options.theme === "light";
  const darkGlyph = options.trayIcon === "auto" ? (settings?.trayDarkGlyph ?? light) : options.trayIcon === "dark";
  const isQuota = !tray && view === "quota";
  const sample = isQuota || !settings?.widgetUsage || (!tray && widgetStatus(view, settings?.widgetUsage) === "quota.stale");
  const usage = sample ? SAMPLE : settings.widgetUsage;
  const status = !tray && isInstrument(view) ? "settings.appearance.preview" : sample ? "widgets.win.sample" : settings.widgetUsageFailed ? "quota.stale" : "widgets.win.live";
  const [width, height] = widgetSize(options);
  return (
    <div className="tt-wc-stage" data-light={tray ? darkGlyph : light}>
      <div className="tt-wc-stage-info">
        <span>{copy(status)}</span>
        {!tray && <span>{width + " × " + height}</span>}
      </div>
      {tray ? <TrayPreview options={options} usage={usage} darkGlyph={darkGlyph} /> : (
        <div className="tt-wc-render" style={{ width, height }}>
          <WidgetShell light={light} options={options} stale={!sample && !isInstrument(view) && settings?.widgetUsageFailed}>
            {isQuota ? <CompactLimits limits={sampleLimits()} /> : <WidgetFace usage={usage} options={options} />}
          </WidgetShell>
        </div>
      )}
    </div>
  );
}

function updateLocal(options, key, value) {
  const changes = { [key]: value };
  if (key === "design") changes.designs = { ...options.designs, [options.view]: value };
  if (key === "view") changes.design = options.designs?.[value];
  const secondary = key === "primary" ? "secondary" : key === "trayPrimary" ? "traySecondary" : null;
  if (secondary && options[secondary] === value) changes[secondary] = options[key];
  return { ...options, ...changes };
}

export function WindowsWidgets({ browserOnly = false }) {
  const { available, settings, setSetting, runAction } = useNativeSettings();
  const [tray, setTray] = useState(false);
  const [local, setLocal] = useState(WIDGET_DEFAULTS);
  const [feedback, setFeedback] = useState("");
  const connected = !browserOnly && available && settings?.desktopWidgetVersion >= 1;
  const options = connected ? { ...WIDGET_DEFAULTS, ...settings.widgetOptions } : local;
  const enabled = connected && Boolean(settings.widgetEnabled);
  const change = (key, value) => {
    if (!connected) setLocal(current => updateLocal(current, key, value));
    else setSetting(key.startsWith("tray") ? key : "widget" + key[0].toUpperCase() + key.slice(1), value);
  };
  useEffect(() => {
    if (!feedback) return undefined;
    const timer = setTimeout(() => setFeedback(""), 2200);
    return () => clearTimeout(timer);
  }, [feedback]);

  const action = (id, message) => {
    runAction(id);
    setFeedback(message);
  };
  function toggle(key, title) {
    return (
      <Row label={title}>
        <ToggleSwitch ariaLabel={copy(title)} checked={!!options[key]} onChange={() => change(key, !options[key])} />
      </Row>
    );
  }
  const design = readWidgetDesign(options);
  const saveDesign = patch => change("design", JSON.stringify({
    bar: "round", accent: "auto", ...design, kind: options.view, ...patch,
  }));
  const hint = options.view === "quota" ? "widgets.win.quota_hint" : options.locked ? "widgets.win.locked_hint" : "widgets.win.desktop_hint";
  return (
    <main className="tt-widget-center text-oai-black dark:text-oai-white" data-tt-widget-page>
      <div className="tt-wc-head">
        <h1>{copy("widgets.win.title")}</h1>
        {connected ? (
          <div className="tt-wc-enable">
            {copy("widgets.win.enabled")}
            <ToggleSwitch ariaLabel={copy("widgets.win.enabled")} checked={enabled}
              onChange={() => setSetting("widgetEnabled", !enabled)} />
          </div>
        ) : (
          <a className="tt-wc-download tt-focus-ring" href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer">
            {copy("widgets.win.get")}<ArrowUpRight size={15} aria-hidden />
          </a>
        )}
      </div>
      {!connected && <p role="status" className="tt-wc-note">{copy("widgets.win.upgrade")}</p>}
      {settings?.widgetSaveFailed && <p role="alert" className="tt-wc-note">{copy("widgets.win.save_failed")}</p>}
      <div className="tt-wc-tabs" role="group" aria-label={copy("widgets.win.title")}>
        <button type="button" aria-pressed={!tray} className="tt-focus-ring" onClick={() => setTray(false)}>
          <LayoutDashboard size={16} aria-hidden />{copy("widgets.gallery.section.title")}
        </button>
        <button type="button" aria-pressed={tray} className="tt-focus-ring" onClick={() => setTray(true)}>
          <PanelBottom size={16} aria-hidden />{copy("widgets.win.tray")}
        </button>
      </div>
      <div className="tt-wc-workspace">
        <section className="tt-wc-preview tt-wc-card" data-tt-card aria-label={copy("settings.appearance.preview")}>
          <WidgetPreview options={options} settings={settings} tray={tray} />
          {tray ? (
            <p className="tt-wc-hint">{copy("widgets.win.tray_hint")}</p>
          ) : (
            <>
              <h2>{copy("widgets.win.view")}</h2>
              <WidgetPicker value={options.view} onChange={value => change("view", value)} />
              {hasPeriod(options.view) && <Choices label="widgets.win.period" value={options.period}
                options={{ 7: null, 30: null, 90: null }} set={value => change("period", value)} />}
              {options.view === "summary" && <MetricControls options={options} change={change} />}
              {options.view === "clock" && (
                <Row label="studio.seconds">
                  <ToggleSwitch checked={!!design?.seconds} ariaLabel={copy("studio.seconds")}
                    onChange={() => saveDesign({ seconds: !design?.seconds })} />
                </Row>
              )}
              {options.view === "focus" && (
                <Row label="studio.minutes">
                  <div className="tt-wc-choices" role="group" aria-label={copy("studio.minutes")}>
                    {[...new Set([15, 25, 45, 60, design?.minutes ?? 25])].sort((a, b) => a - b).map(minutes => (
                      <button key={minutes} type="button" className="tt-focus-ring" aria-pressed={(design?.minutes ?? 25) === minutes}
                        onClick={() => saveDesign({ minutes })}>{minutes}</button>
                    ))}
                  </div>
                </Row>
              )}
              {options.view === "quota" && (
                <Row label="studio.showReset">
                  <ToggleSwitch checked={design?.showReset !== false} ariaLabel={copy("studio.showReset")}
                    onChange={() => saveDesign({ showReset: design?.showReset === false })} />
                </Row>
              )}
              {!isInstrument(options.view) && <p className="tt-wc-hint">{copy(hint)}</p>}
            </>
          )}
        </section>
        <div className="tt-wc-stack">
          {tray ? (
            <>
              <section data-tt-card className="tt-wc-card">
                <h2>{copy("widgets.win.metric")}</h2>
                {toggle("trayStats", "widgets.win.tray_stats")}
                {options.trayStats && <MetricControls tray options={options} change={change} />}
              </section>
              <section data-tt-card className="tt-wc-card">
                <h2>{copy("widgets.win.tray")}</h2>
                <Choices label="settings.menubar.iconStyle" value={options.trayDesign}
                  options={{ symbol: "widgets.win.symbol", brand: "widgets.win.brand", bars: "widgets.win.bars" }}
                  set={value => change("trayDesign", value)} />
                {options.trayDesign !== "brand" && (
                  <Choices label="widgets.win.tray_icon" value={options.trayIcon} options={{ ...TONES, auto: "widgets.win.icon_auto" }}
                    set={value => change("trayIcon", value)} />
                )}
                <Choices label="widgets.win.left_click" value={options.trayClick}
                  options={{ dashboard: "widgets.win.dashboard", widget: "widgets.win.toggle" }}
                  set={value => change("trayClick", value)} />
                {toggle("trayResetToast", "settings.menubar.toastOnReset")}
                {toggle("trayResetEffect", "widgets.win.resetEffect")}
                <p className="tt-wc-hint">{copy("widgets.win.resetNote")}</p>
              </section>
            </>
          ) : (
            <>
              <section data-tt-card className="tt-wc-card">
                <h2>{copy("settings.section.appearance")}</h2>
                <Choices label="widgets.win.size" value={options.size} options={SIZES} set={value => change("size", value)} />
                <Choices label="widgets.win.theme" value={options.theme} options={TONES} set={value => change("theme", value)} />
                <Choices label="widgets.win.surface" swatch value={options.surface}
                  options={SURFACES} set={value => change("surface", value)} />
              </section>
              <section data-tt-card className="tt-wc-card">
                <h2>{copy("widgets.win.behavior")}</h2>
                {toggle("topmost", "widgets.win.topmost")}
                {toggle("locked", "widgets.win.locked")}
                {connected && (
                  <div className="tt-wc-actions">
                    <button type="button" className="tt-focus-ring" onClick={() => action("resetWidgetPosition", "widgets.win.positioned")}>
                      <RotateCcw size={14} aria-hidden />{copy("widgets.win.recenter")}
                    </button>
                    <button type="button" className="tt-focus-ring" disabled={!enabled} onClick={() => action("refreshWidget", "widgets.win.refreshed")}>
                      <RefreshCw size={14} aria-hidden />{copy("usage.button.refresh")}
                    </button>
                    <span role="status">{feedback && copy(feedback)}</span>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
