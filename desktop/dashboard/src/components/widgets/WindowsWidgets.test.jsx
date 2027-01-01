import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copy, setCopyLocale } from "../../lib/copy";
import { WidgetsPage } from "../../pages/WidgetsPage.jsx";
import { QuotaWidget } from "../../quota.jsx";
import { FALLBACK_MENU_BAR_ITEMS } from "../../lib/menu-bar-display.js";
import { LIMIT_METRICS, metricName, metricPairs, readWidgetDesign, windowsPackSettings, widgetSeries, widgetSize, widgetStatus, WIDGET_DEFAULTS } from "./widget-data";

const days = Array.from({ length: 90 }, (_, n) => ({
  day: new Date(Date.UTC(2026, 0, n + 1)).toISOString().slice(0, 10),
  tokens: n * 1000,
}));
const usage = { tokens: "1.52M", cost: "$7.81", daily: days, models: [{ name: "example-model", percent: "32.4" }] };

function install() {
  window.history.pushState({}, "", "/widgets?app=1");
  let receive;
  const messages = [];
  window.chrome = {
    webview: {
      postMessage(value) {
        messages.push(typeof value === "string" && value.startsWith("{") ? JSON.parse(value) : value);
      },
      addEventListener(_, fn) { receive = fn; },
      removeEventListener: vi.fn(),
    },
  };
  return {
    messages,
    update: detail => act(() => window.dispatchEvent(new CustomEvent("native:settings", { detail }))),
    context: payload => act(() => receive({ data: { type: "quota:context", locale: "en", ...payload } })),
  };
}

afterEach(() => {
  setCopyLocale("en");
  window.history.pushState({}, "", "/");
  localStorage.removeItem("tokentracker_native_app");
  delete window.chrome;
});

describe("Windows widget editor", () => {
  it("adapts to the Windows host and writes only the changed choice", () => {
    const bridge = install();
    const { container } = render(<WidgetsPage />);
    const settings = { platform: "windows", desktopWidgetVersion: 1, widgetEnabled: true, widgetUsage: usage };
    bridge.update({ ...settings, widgetOptions: { view: "summary" } });
    expect(screen.getByRole("heading", { name: copy("widgets.win.title") })).toBeVisible();
    expect(screen.getByText(usage.tokens)).toBeVisible();
    expect(screen.getByText(usage.cost)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.heatmap.name") }));
    expect(bridge.messages.at(-1)).toEqual({ type: "setSetting", key: "widgetView", value: "heatmap" });
    bridge.update({ ...settings, widgetOptions: { view: "heatmap", period: "7" } });
    expect(container.querySelectorAll(".tt-wf-heat > span")).toHaveLength(7);
    const buttons = within(screen.getByRole("group", { name: copy("widgets.win.period") }));
    fireEvent.click(buttons.getByText(copy("wrapped.days", { count: 90 })));
    expect(bridge.messages.at(-1)).toEqual({ type: "setSetting", key: "widgetPeriod", value: "90" });
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.win.recenter") }));
    expect(bridge.messages.at(-1)).toEqual({ type: "action", name: "resetWidgetPosition" });
    fireEvent.click(screen.getByRole("button", { name: copy("usage.button.refresh") }));
    expect(bridge.messages.at(-1)).toEqual({ type: "action", name: "refreshWidget" });
  });

  it("previews on a previous Windows host without writing unsupported settings", () => {
    const bridge = install();
    const { container } = render(<WidgetsPage />);
    bridge.update({ platform: "windows", version: "2.2.13" });
    expect(screen.getByText(copy("widgets.win.upgrade"))).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.win.trend") }));
    expect(container.querySelector(".tt-wf-plot")).toBeTruthy();
    expect(screen.getByText(copy("widgets.win.sample"))).toBeVisible();
    expect(bridge.messages.some(m => m.type === "setSetting")).toBe(false);
    expect(screen.queryByText(copy("widgets.cta.open_gallery"))).toBeNull();
  });

  it("keeps tray controls independent, restores canonical settings, and reports save failures", () => {
    const bridge = install();
    render(<WidgetsPage />);
    const settings = {
      platform: "windows", desktopWidgetVersion: 1, widgetUsage: usage,
      widgetOptions: { view: "trend", trayPrimary: "cost", traySecondary: "none" },
    };
    bridge.update(settings);
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.win.tray") }));
    expect(screen.getByText(usage.cost)).toBeVisible();
    expect(screen.queryByText(usage.tokens)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.win.toggle") }));
    expect(bridge.messages.at(-1)).toEqual({ type: "setSetting", key: "trayClick", value: "widget" });
    bridge.update({ ...settings, widgetSaveFailed: true });
    expect(screen.getByRole("alert")).toHaveTextContent(copy("widgets.win.save_failed"));
    expect(screen.getByRole("button", { name: copy("widgets.win.dashboard") })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Windows overlay", () => {
  it.each(["summary", "heatmap", "trend", "models", "activity"])("opens %s without sample data", view => {
    const bridge = install();
    const { container } = render(<QuotaWidget />);
    bridge.context({ options: { view, locked: true } });
    expect(screen.getByText(copy("widgets.win.pending"))).toBeVisible();
    expect(screen.getByRole("button", { name: copy("widgets.win.locked") })).toBeDisabled();
    bridge.context({ options: { view, surface: "ocean" }, usage });
    expect(container.querySelector(".tt-wf")).toHaveAttribute("data-surface", "ocean");
    expect(container.querySelector(".tt-wf-content")).toBeInTheDocument();
    if (view === "models") expect(screen.getByText("example-model")).toBeVisible();
    if (view === "trend") expect(container.querySelector("polyline")).toHaveAttribute("points");
    fireEvent.click(container.querySelector(".tt-wf-body"));
    expect(bridge.messages.at(-1)).toBe("quota:expand");
    fireEvent.click(screen.getByRole("button", { name: copy("usage.button.refresh") }));
    expect(bridge.messages.at(-1)).toBe("quota:refresh");
    fireEvent.click(screen.getByRole("button", { name: copy("widgets.win.next") }));
    expect(bridge.messages.at(-1)).toBe("quota:next");
    bridge.context({ options: { view: "quota" } });
    expect(container.querySelector(".tt-wf")).toHaveAttribute("data-expanded", "false");
  });

  it("distinguishes unavailable, zero, empty and retained readings", () => {
    const bridge = install();
    render(<QuotaWidget />);
    bridge.context({ usage: { daily: [] }, options: { view: "trend" } });
    expect(screen.getByText(copy("widgets.win.empty"))).toBeVisible();
    bridge.context({ usage: { daily: null }, options: { view: "heatmap" } });
    expect(screen.getByText(copy("quota.stale"))).toBeVisible();
    bridge.context({ usage: { tokens: "0" }, options: { view: "summary", secondary: "none" }, usageFailed: true });
    expect(screen.getByText("0")).toBeVisible();
    expect(screen.getByRole("status")).toHaveAccessibleName(copy("quota.stale"));
  });

  it("offers every macOS quota slot and renders the remaining value from the Windows host", () => {
    for (const { id } of FALLBACK_MENU_BAR_ITEMS.filter(item => item.category === "limits")) {
      expect(LIMIT_METRICS[id]).toBeTruthy();
      expect(metricName(id)).toBeTruthy();
    }
    expect(metricPairs({ limits: { claude5h: "29%" } }, "claude5h", "kiroMonth")
      .map(pair => pair.value)).toEqual(["29%", "—"]);
  });

  it("translates workshop modules without enabling the overlay or overwriting other options", () => {
    const widget = { kind: "focus", minutes: 45, layout: "square", accent: "auto", bar: "round" };
    const changes = Object.fromEntries(windowsPackSettings({ widget, menubar: {
      items: ["none", "todayCost"], icon: "none",
    } }));
    expect(changes).toEqual({ widgetView: "focus", widgetSize: "square", widgetSurface: "solid",
      widgetDesign: JSON.stringify(widget), trayStats: true, trayPrimary: "cost", traySecondary: "none" });
    expect(readWidgetDesign({ view: "focus", design: changes.widgetDesign })).toMatchObject({ minutes: 45 });
    expect(readWidgetDesign({ view: "clock", design: changes.widgetDesign })).toBeNull();
    expect(readWidgetDesign({ view: "focus", design: "{invalid" })).toBeNull();
    expect(windowsPackSettings({ pet: {} })).toEqual([]);
  });

  it("runs the imported focus timer and keeps timer buttons separate from expansion", () => {
    const bridge = install();
    render(<QuotaWidget />);
    const design = JSON.stringify({ kind: "focus", minutes: 20, bar: "round", accent: "auto" });
    bridge.context({ options: { view: "focus", design } });
    expect(screen.getByText("20:00")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: copy("studio.start") }));
    expect(screen.getByRole("button", { name: copy("studio.pause") })).toBeVisible();
    expect(bridge.messages).not.toContain("quota:expand");
  });

  it("counts the selected tail of the calendar and never duplicates a metric", () => {
    expect(widgetSeries(days, "7")).toMatchObject({ total: 602000, peak: 89000, active: 7 });
    expect(widgetSeries(days, "90").active).toBe(89);
    expect(widgetSeries(days, "invalid").cells).toHaveLength(30);
    expect(metricPairs(usage, "cost", "cost")).toHaveLength(1);
    expect(metricPairs(usage, "tokens", "none")).toHaveLength(1);
    expect(widgetStatus("models", { models: [] })).toBe("widgets.win.empty");
    expect(widgetSize(WIDGET_DEFAULTS)).toEqual([320, 144]);
    expect(widgetSize({ size: "standard", view: "summary" })).toEqual([320, 160]);
    expect(widgetSize({ size: "wide" })).toEqual([408, 184]);
    expect(widgetSize({ size: "compact" })).toEqual([280, 136]);
  });
});
