import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeContext } from "../../../foundation/ThemeProvider.jsx";
import { TokenFormatContext } from "../../../foundation/TokenFormatProvider.jsx";
import {
  TOKEN_FORMAT_MODES,
  formatTokenCount,
  formatTokenTooltip,
} from "../../../../lib/token-format.js";
import { ActivityHeatmap } from "../ActivityHeatmap.jsx";
import { buildUsageHeatmap } from "../../../../lib/usage-heatmap";

const themeValue = {
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
};

function renderHeatmap({ tokenFormatValue = null, ...props } = {}) {
  const heatmap = {
    to: "2026-05-02",
    weeks: [
      [
        { day: "2026-04-26", value: 0, total_tokens: 0, level: 0 },
        { day: "2026-04-27", value: 120, total_tokens: 120, level: 1 },
        { day: "2026-04-28", value: 240, total_tokens: 240, level: 2 },
        { day: "2026-04-29", value: 480, total_tokens: 480, level: 3 },
        { day: "2026-04-30", value: 960, total_tokens: 960, level: 4 },
        { day: "2026-05-01", value: 180, total_tokens: 180, level: 1 },
        { day: "2026-05-02", value: 360, total_tokens: 360, level: 2 },
      ],
    ],
  };

  const content = (
    <ThemeContext.Provider value={themeValue}>
      <ActivityHeatmap heatmap={heatmap} timeZoneShortLabel="UTC" {...props} />
    </ThemeContext.Provider>
  );

  return render(
    tokenFormatValue
      ? <TokenFormatContext.Provider value={tokenFormatValue}>{content}</TokenFormatContext.Provider>
      : content,
  );
}

describe("ActivityHeatmap", () => {
  afterEach(() => {
    window.localStorage.removeItem("tt:heatmap-view");
    window.localStorage.removeItem("tt:heatmap-palette");
  });

  it("navigates across short rows and excludes upcoming intervals from the expanded statistics", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({
      day: `2024-04-0${i + 1}`, total_tokens: 5, future: i >= 6,
    }));
    const heatmap = buildUsageHeatmap({ period: "custom", from: rows[0].day, to: rows[7].day, rows });
    const { container, getByRole } = renderHeatmap({ heatmap, periodCost: "$0.72" });
    const cells = container.querySelectorAll("[data-day]");
    expect(cells.length).toBe(8);
    expect(cells[5].tabIndex).toBe(0);
    fireEvent.keyDown(cells[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(cells[7]);
    expect(cells[7].getAttribute("aria-label")).toContain("Upcoming");
    fireEvent.click(getByRole("button", { name: "Expand to full screen" }));
    const modal = getByRole("dialog");
    expect(modal.querySelectorAll("[data-day]")).toHaveLength(8);
    expect(modal.textContent).toContain("100.0%");
    expect(modal.textContent).toContain("$0.72");
    expect(modal.textContent).toContain("2024-04-01 – 2024-04-08");
  });

  it("keeps the 2D day detail card transparent to pointer movement", async () => {
    const { container } = renderHeatmap();
    const firstCell = container.querySelector(".heatmap-scroll-thin span[style*='background']");

    fireEvent.mouseEnter(firstCell);

    const tooltip = await waitFor(() => {
      const match = document.body.querySelector("div.fixed");
      expect(match).toBeTruthy();
      return match;
    });

    expect(tooltip.className).toContain("pointer-events-none");
    expect(tooltip.className).not.toContain("pointer-events-auto");
  });

  it("reserves scrollbar clearance only for the standalone 2D view", () => {
    const standalone = renderHeatmap();
    expect(standalone.container.querySelector(".heatmap-scroll-thin").className).toContain("pb-1");
    standalone.unmount();

    const embedded = renderHeatmap({ embedded: true });
    expect(embedded.container.querySelector(".heatmap-scroll-thin").className).not.toContain("pb-1");
  });

  it("forces 2D when embedded, ignoring the persisted 3D dashboard preference", () => {
    // Reproduces the leaderboard-modal regression: picking 3D on the standalone
    // dashboard persists "3d" to localStorage, which the embedded modal instance
    // would otherwise read and render in 3D.
    window.localStorage.setItem("tt:heatmap-view", "3d");

    const { container } = renderHeatmap({ embedded: true });

    // The 2D scroll container only renders in 2D view, so its presence proves
    // the embedded instance stayed 2D despite the persisted 3D preference.
    expect(container.querySelector(".heatmap-scroll-thin")).toBeTruthy();
    // Embedded hosts expose no 2D/3D toggle.
    expect(container.querySelector("[role='tablist']")).toBeNull();
    // The embedded instance must not clobber the dashboard's persisted choice.
    expect(window.localStorage.getItem("tt:heatmap-view")).toBe("3d");
  });

  it("keeps the 3D modal's left-side token metrics compact in full-number mode", () => {
    const fullNumberFormat = {
      mode: TOKEN_FORMAT_MODES.FULL,
      setMode: () => {},
      formatTokens: (value, options = {}) =>
        formatTokenCount(value, { mode: TOKEN_FORMAT_MODES.FULL, ...options }),
      formatTokensTooltip: (value, options = {}) =>
        formatTokenTooltip(value, { mode: TOKEN_FORMAT_MODES.FULL, ...options }),
    };
    const heatmap = {
      to: "2026-05-02",
      weeks: [[
        {
          day: "2026-05-02",
          value: 12_345_678,
          total_tokens: 12_345_678,
          level: 4,
        },
      ]],
    };

    const { getAllByText, getByRole, getByTitle } = renderHeatmap({
      heatmap,
      tokenFormatValue: fullNumberFormat,
    });

    fireEvent.click(getByRole("tab", { name: "3D" }));
    fireEvent.click(getByTitle("Click to enter 3D fullscreen rotation analysis mode"));

    expect(getAllByText("12.35M")).toHaveLength(2);
  });

  it("uses one keyboard stop and moves between weeks without dropping any days", () => {
    const { container, getByRole, queryByRole } = renderHeatmap();
    expect(container.querySelectorAll("[data-day]")).toHaveLength(364);
    expect(container.querySelectorAll("[data-day][tabindex='0']")).toHaveLength(1);
    const latest = container.querySelector("[data-day='2026-05-02']");
    fireEvent.keyDown(latest, { key: "ArrowLeft" });
    expect(document.activeElement.dataset.day).toBe("2026-04-25");
    expect(getByRole("tooltip").textContent).toContain("2026-04-25");
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(queryByRole("tooltip")).toBeNull();
  });

  it("shares the palette between the expanded calendar and both dashboard views", () => {
    const { getByRole, container, unmount } = renderHeatmap();
    const peak = container.querySelector("[data-day='2026-04-30']");
    const before = peak.style.background;
    fireEvent.click(getByRole("button", { name: "Emerald City" }));
    expect(peak.style.background).not.toBe(before);
    expect(localStorage.getItem("tt:heatmap-palette")).toBe("emerald");
    fireEvent.click(getByRole("button", { name: "Expand to full screen" }));
    const modal = getByRole("dialog");
    expect(modal.querySelector("[data-day='2026-04-30']").style.background).toBe(peak.style.background);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.animationEnd(modal);
    fireEvent.click(getByRole("tab", { name: "3D" }));
    expect(getByRole("button", { name: "Emerald City" }).getAttribute("aria-pressed")).toBe("true");
    unmount();
    const reloaded = renderHeatmap();
    expect(reloaded.getByRole("button", { name: "Emerald City" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("falls back to ocean for an invalid stored palette", () => {
    localStorage.setItem("tt:heatmap-palette", "constructor");
    const { getByRole } = renderHeatmap();
    expect(getByRole("button", { name: "Ocean Abyss" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the remainder of a long model list in the day total", () => {
    const day = "2026-05-02";
    const { container, getByRole } = renderHeatmap({
      heatmap: { to: day, weeks: [[{ day, value: 100, models: { a: 30, b: 24, c: 20, d: 13, e: 8, f: 5 } }]] },
    });
    fireEvent.mouseEnter(container.querySelector(`[data-day="${day}"]`));
    expect(getByRole("tooltip").textContent).toContain("Other models1313%");
  });
});
