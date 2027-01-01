import { copy } from "../../lib/copy";

export const WIDGET_DEFAULTS = {
  view: "quota", size: "standard", surface: "glass", theme: "auto", period: "30",
  primary: "tokens", secondary: "cost", topmost: true, locked: false,
  trayStats: true, trayPrimary: "tokens", traySecondary: "cost", trayIcon: "auto",
  trayClick: "dashboard", trayDesign: "symbol", trayResetToast: false, trayResetEffect: false,
};

export const WIDGET_VIEWS = {
  quota: "widgets.limits.name",
  summary: "widgets.summary.name",
  trend: "widgets.win.trend",
  heatmap: "widgets.heatmap.name",
  models: "widgets.topModels.name",
  activity: "widgets.win.activity",
};

export const WIDGET_METRICS = {
  tokens: "menubar.metric.today_tokens",
  cost: "menubar.metric.today_cost",
  conversations: "widgets.win.conversations",
  week: "widgets.win.week",
  month: "widgets.win.month",
  average: "widgets.win.average",
  active: "widgets.win.active",
  totalTokens: "menubar.metric.total_tokens",
  totalCost: "menubar.metric.total_cost",
};

// Keys match TrayLimitMonitor and the macOS picker. Use the current locale
// for both platforms, including menu slots whose provider supplied no label.
export const LIMIT_METRICS = {
  claude5h: "menubar.metric.claude_5h", claude7d: "menubar.metric.claude_7d",
  codex5h: "menubar.metric.codex_5h", codex7d: "menubar.metric.codex_7d",
  codexCredits: "menubar.metric.codex_credits",
  codexSpark5h: "menubar.metric.codex_spark_5h", codexSpark7d: "menubar.metric.codex_spark_7d",
  antigravityClaude5h: "menubar.metric.antigravity_claude_5h",
  antigravityClaudeWeekly: "menubar.metric.antigravity_claude_7d",
  antigravityGemini5h: "menubar.metric.antigravity_gemini_5h",
  antigravityGeminiWeekly: "menubar.metric.antigravity_gemini_7d",
  cursorPlan: "limits.label.cursor_plan", cursorAuto: "limits.label.cursor_auto", cursorAPI: "limits.label.cursor_api",
  geminiPro: "limits.label.gemini_pro", geminiFlash: "limits.label.gemini_flash", geminiLite: "limits.label.gemini_lite",
  kimiWeekly: "limits.label.kimi_weekly", kimi5h: "limits.label.kimi_5h", kimiTotal: "limits.label.kimi_total",
  kiroMonth: "limits.label.kiro_month", kiroBonus: "limits.label.kiro_bonus",
  copilotPremium: "limits.label.copilot_premium", copilotChat: "limits.label.copilot_chat",
};

export function metricName(id) {
  const key = WIDGET_METRICS[id] || LIMIT_METRICS[id];
  if (!key) return "";
  if (key.startsWith("limits.label.")) {
    const provider = key.slice("limits.label.".length).split("_")[0];
    return copy("limits.provider." + provider) + " · " + copy(key);
  }
  return copy(key);
}

export function metricPairs(usage, primary, secondary) {
  return [primary, secondary].filter((id, index, ids) =>
    (Object.hasOwn(WIDGET_METRICS, id) || Object.hasOwn(LIMIT_METRICS, id)) && ids.indexOf(id) === index,
  ).map(id => ({ id, label: metricName(id), value: usage?.[id] ?? usage?.limits?.[id] ?? "—" }));
}

export function widgetSize(options) {
  if (options.size === "wide") return [408, 184];
  if (options.size === "compact") return [280, 136];
  return [320, options.view === "quota" ? 144 : 160];
}

export function hasPeriod(view) {
  return ["trend", "heatmap", "activity"].includes(view);
}

// A null dataset means unavailable. A successful empty response is different,
// as is a complete calendar in which every day has a measured zero.
export function widgetStatus(view, usage, failed = false) {
  if (!usage) return failed ? "quota.stale" : "widgets.win.pending";
  const rows = view === "models" ? usage.models : hasPeriod(view) ? usage.daily : undefined;
  if (view === "models" || hasPeriod(view)) {
    if (!Array.isArray(rows)) return "quota.stale";
    if (rows.length === 0) return "widgets.win.empty";
  }
  return null;
}

export function widgetSeries(days, period) {
  const requested = ["7", "30", "90"].includes(period) ? Number(period) : 30;
  const cells = days.slice(-requested);
  const total = cells.reduce((sum, { tokens }) => sum + tokens, 0);
  const peak = Math.max(0, ...cells.map(({ tokens }) => tokens));
  const active = cells.filter(cell => cell.tokens > 0).length;
  return { cells, total, peak, active, requested };
}
