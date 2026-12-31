import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { copy, getCopyLocale } from "../../../lib/copy";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { HeatmapDayDetail } from "./HeatmapDayDetail.jsx";
import "./heatmap.css";

// Start each label on the first week of the month. Allow a partial
// month at the left edge of either band without crowding its neighbour.
export function monthTicks(weeks, labels, minimumGap = 3) {
  const ticks = [];
  let previous = null;
  weeks.forEach((week, index) => {
    const day = week.find(cell => cell?.day)?.day;
    if (!day) return;
    const month = Number(day.slice(5, 7)) - 1;
    if (month !== previous) {
      previous = month;
      if (index && weeks.length - index < 2) return;
      if (index < minimumGap) ticks.length = 0;
      ticks.push({ index, label: labels[month] });
    }
  });
  return ticks;
}

export function HeatmapCalendar({ weeks, months, days, colors, embedded, expanded }) {
  const { formatTokensTooltip } = useTokenFormat();
  const scroll = useRef(null);
  const [split, setSplit] = useState(false);
  const [detail, setDetail] = useState(null);
  const [focusDay, setFocusDay] = useState(null);
  const latest = weeks.at(-1).filter(Boolean).at(-1)?.day;
  // Formatting a full year of localized values should not be part of a
  // pointer move. Recompute only when the data or formatting changes.
  const locale = getCopyLocale();
  const labels = useMemo(() => {
    const byDay = new Map();
    for (const week of weeks) {
      for (const cell of week) {
        if (!cell) continue;
        byDay.set(cell.day, copy("heatmap.tooltip.tokens", {
          day: cell.day,
          value: formatTokensTooltip(cell.value),
        }));
      }
    }
    return byDay;
  }, [weeks, formatTokensTooltip, locale]);
  const activeDay = labels.has(focusDay) ? focusDay : latest;

  useLayoutEffect(() => {
    const el = scroll.current;
    if (embedded || !window.ResizeObserver) return;
    const resize = () => {
      setSplit(el.clientWidth < weeks.length * 10 + 32);
      setDetail(null);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [embedded, weeks.length]);

  useLayoutEffect(() => {
    scroll.current.scrollLeft = scroll.current.scrollWidth;
    setDetail(null);
  }, [weeks, split]);

  function inspect(target, cell) {
    const box = target.getBoundingClientRect();
    setDetail({ cell, anchor: { x: box.left + box.width / 2, y: box.top, bottom: box.bottom } });
  }

  function navigate(event) {
    if (event.key === "Escape") return setDetail(null);
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const cells = scroll.current.querySelectorAll("[data-day]");
    const next = Array.prototype.indexOf.call(cells, event.target) + step;
    cells[next]?.focus();
  }

  const count = split ? Math.ceil(weeks.length / 2) : weeks.length;
  const bands = split ? [weeks.slice(0, count), weeks.slice(count)] : [weeks];
  return (
    <div
      className={`heatmap-scroll-thin tt-calendar overflow-x-auto overflow-y-hidden${embedded ? " tt-calendar-mini" : " pb-1"}`}
      ref={scroll}
      style={{ "--weeks": count, "--heat": colors[3] }}
      onScroll={() => setDetail(null)}
      onKeyDown={navigate}
      onMouseLeave={() => setDetail(null)}
    >
      {bands.map((band, index) => (
        <div key={index} className="tt-calendar-band text-oai-gray-500 dark:text-oai-gray-400">
          <div className="tt-calendar-months">
            {monthTicks(band, months).map(tick => (
              <span key={tick.index} style={{ gridColumn: tick.index + 1 }}>{tick.label}</span>
            ))}
          </div>
          <div className={`tt-calendar-weekdays${embedded ? " tt-heatmap-label bg-white dark:bg-oai-gray-900" : ""}`}>
            {days.map((day, i) => (
              <span key={i}>{i % 2 === 1 && day}</span>
            ))}
          </div>
          <div className="tt-calendar-grid" onMouseMove={event => {
            const grid = event.currentTarget;
            const rect = grid.getBoundingClientRect();
            grid.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
            grid.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
          }}>
            {band.map((week, col) => week.map((cell, row) => {
              if (!cell) return null;
              return (
                <span
                  key={cell.day}
                  data-day={cell.day}
                  data-level={cell.level}
                  role="img"
                  tabIndex={activeDay === cell.day ? 0 : -1}
                  aria-label={labels.get(cell.day)}
                  className="tt-calendar-cell"
                  style={{
                    background: colors[cell.level],
                    gridColumn: col + 1,
                    gridRow: row + 1,
                    "--delay": `${col * 6 + row * 9}ms`,
                  }}
                  onMouseEnter={event => inspect(event.currentTarget, cell)}
                  onFocus={event => {
                    setFocusDay(cell.day);
                    inspect(event.currentTarget, cell);
                  }}
                  onBlur={() => setDetail(null)}
                />
              );
            }))}
          </div>
        </div>
      ))}
      {detail && !expanded && <HeatmapDayDetail {...detail} colors={colors} />}
    </div>
  );
}
