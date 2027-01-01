import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check } from "lucide-react";
import { CompactLimits, WidgetFace } from "./components/widgets/WidgetFace.jsx";
import { WidgetShell } from "./components/widgets/WidgetShell.jsx";
import { isInstrument, WIDGET_DEFAULTS } from "./components/widgets/widget-data.js";
import { copy, isCopyLocaleLoaded, loadCopyLocale, setCopyLocale } from "./lib/copy";
import { desktopQuotaRows, selectQuotaRows, mergeQuotaSnapshot, quotaPeriodLabel, quotaResetCountdown, quotaRunout } from "./lib/desktop-quota.js";
import { limitProviderName } from "./lib/limits-providers.js";
import { parseWidget } from "./lib/theme/pack";
import "./quota.css";

function send(message) { window.chrome?.webview?.postMessage(message); }
function remaining(row) { return row.remaining !== 0 && Math.floor(row.remaining) === 0 ? "<1" : String(Math.round(row.remaining)); }
export function QuotaWidget() {
  const [context, setContext] = useState({ limits: null, failed: false, selected: [], light: false });
  const [expanded, setExpanded] = useState(false);
  const [settings, setSettings] = useState(false);
  const [now, setNow] = useState(Date.now());
  const currentView = useRef("quota");
  useEffect(() => {
    const receive = event => {
      if (event.data?.type !== "quota:context") return;
      const view = event.data.options?.view || "quota";
      if (currentView.current !== view) {
        currentView.current = view;
        setExpanded(false);
        setSettings(false);
      }
      setNow(Date.now());
      setCopyLocale(event.data.locale);
      setContext(previous => ({ ...event.data, limits: mergeQuotaSnapshot(previous.limits, event.data.limits) }));
      // Four languages are not part of the entry chunk (lib/copy). One of them
      // shows English for the moment its catalog takes to arrive, then again.
      if (!isCopyLocaleLoaded(event.data.locale)) loadCopyLocale(event.data.locale).then(() => setContext(previous => ({ ...previous })));
    };
    window.chrome?.webview?.addEventListener("message", receive);
    send("quota:ready");
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => { clearInterval(timer); window.chrome?.webview?.removeEventListener("message", receive); };
  }, []);
  useEffect(() => {
    const onKey = event => { if (event.key === "Escape") { setExpanded(false); setSettings(false); send("quota:collapse"); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const label = row => quotaPeriodLabel(row, context.locale) || row.label || copy(row.labelKey);
  const rows = desktopQuotaRows(context.limits);
  const selected = Array.isArray(context.selected) ? context.selected : [];
  const snapshotStale = context.failed || now - Date.parse(context.limits?.fetched_at) > 180000;
  const compact = selectQuotaRows(rows, selected, now, snapshotStale);
  const stale = snapshotStale || compact.some(row => row.stale);
  const resetText = (row, absolute = false) => {
    if (snapshotStale || row.stale) return copy("quota.stale");
    if (!Number.isFinite(row.resetMs)) return copy("quota.no_reset");
    if (row.resetMs <= now) return copy("quota.awaiting");
    if (!absolute) return copy("quota.reset_in", { time: quotaResetCountdown(row.resetMs, now, context.locale) });
    const time = new Intl.DateTimeFormat(context.locale || undefined, {
      hour: "2-digit", minute: "2-digit", month: "short", day: "numeric",
    }).format(new Date(row.resetMs));
    return copy("quota.resets", { time });
  };
  const toggle = () => { const next = !expanded; setExpanded(next); setSettings(false); send(next ? "quota:expand" : "quota:collapse"); };
  const pick = id => {
    const current = selected.length ? selected : compact.map(row => row.id);
    const next = current.includes(id) ? current.filter(item => item !== id) : [...current.slice(-1), id];
    setContext(value => ({ ...value, selected: next }));
    send(JSON.stringify({ type: "quota:select", ids: next }));
  };
  const options = { ...WIDGET_DEFAULTS, ...context.options };
  const quota = options.view === "quota";
  const legacySkin = parseWidget(context.theme);
  if (legacySkin && !options.design) options.design = JSON.stringify(legacySkin);
  const limits = compact.map(row => ({
    id: row.id,
    label: limitProviderName(row.provider),
    remaining: row.remaining,
    reading: remaining(row),
    title: [limitProviderName(row.provider), label(row), copy("quota.remaining")].join(" · "),
    reset: resetText(row),
    details: resetText(row, true),
  }));
  const empty = copy(stale ? "quota.stale" : context.limits ? rows.length ? "quota.unavailable" : "quota.empty" : "quota.loading");
  return (
    <WidgetShell options={options} light={context.light} onSend={send} toggle={toggle}
      expanded={expanded} stale={quota ? stale : !isInstrument(options.view) && context.usageFailed} saveFailed={context.saveFailed}
      picking={settings} onPick={() => setSettings(value => !value)}>
      {!quota && (
        <WidgetFace options={options} usage={context.usage} failed={context.usageFailed} expanded={expanded} />
      )}
      {quota && !expanded && (
        <CompactLimits limits={limits} empty={empty} />
      )}
      {quota && expanded && (
      <div className="quota-content">
        {settings ? rows.map(row => <button className="quota-choice" key={row.id} onClick={() => pick(row.id)} aria-pressed={compact.some(item => { return item.id === row.id; })}><span>{limitProviderName(row.provider)}<small>{label(row)}</small></span>{compact.some(item => { return item.id === row.id; }) && <Check size={14} />}</button>) : compact.map(row => <section className={row.remaining <= 10 ? "low" : ""} key={row.id}>
          <div className="row-title"><span>{limitProviderName(row.provider)}</span><span className="window-label">{label(row)}</span></div>
          <div className="row-value"><strong>{remaining(row)}<small>{copy("quota.percent")}</small></strong><span>{copy("quota.remaining")}</span></div>
          <div className="quota-track" role="meter" aria-label={`${limitProviderName(row.provider)} ${label(row)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.remaining}><span style={{ width: `${row.remaining}%` }} /></div>
          <div className="reset">{resetText(row, true)}</div>
          {!snapshotStale && quotaRunout(row, now) && <div className="reset">{copy("quota.runout")}</div>}
        </section>)}
        {!rows.length && <p className="quota-empty">{empty}</p>}
        {Boolean(rows.length) && !compact.length && !settings && <p className="quota-empty">{copy("quota.unavailable")}</p>}
      </div>
      )}
    </WidgetShell>
  );
}

const root = document.getElementById("quota-root");
if (root) createRoot(root).render(<QuotaWidget />);
