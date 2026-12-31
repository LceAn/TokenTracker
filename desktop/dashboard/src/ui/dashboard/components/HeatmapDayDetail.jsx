import React, { useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { copy } from "../../../lib/copy";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";

function getAITooltipMessage(level, value, formatter = (next) => Number(next).toLocaleString()) {
  const formatVal = formatter(value);
  if (level >= 4) {
    const index = Math.floor(Math.random() * 3) + 1;
    return copy(`heatmap.3d.voxel.joke.${index}`, { value: formatVal });
  } else if (level === 3) {
    return copy("heatmap.3d.voxel.level3", { value: formatVal });
  } else if (level === 2) {
    return copy("heatmap.3d.voxel.level2", { value: formatVal });
  } else if (level === 1) {
    return copy("heatmap.3d.voxel.level1", { value: formatVal });
  } else {
    return copy("heatmap.3d.voxel.level0");
  }
}

// Inline charts escape scroll/transform clipping. The fullscreen chart uses
// its own coordinate system, including during the modal's entrance animation.
export function HeatmapDayDetail({ cell, colors, anchor, host }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const detail = useRef(null);
  const models = Object.entries(cell.models || {}).sort((a, b) => b[1] - a[1]);
  // Keep the pointer-transparent card short and account for the long tail.
  if (models.length > 5) {
    const rest = models.splice(4);
    models.push([copy("share.card.stats.others"), rest.reduce((sum, [, n]) => sum + Number(n), 0)]);
  }
  const message = useMemo(
    () => cell.grain ? null : getAITooltipMessage(cell.level, cell.value, formatTokens),
    [cell.grain, cell.level, cell.value, formatTokens],
  );

  useLayoutEffect(() => {
    const box = detail.current;
    const width = host ? host.current.clientWidth : window.innerWidth;
    const height = host ? host.current.clientHeight : window.innerHeight;
    const left = Math.min(width - box.offsetWidth - 8, anchor.x - box.offsetWidth / 2);
    const above = anchor.y - box.offsetHeight - 12;
    const top = above >= 8 ? above : Math.min(anchor.bottom + 12, height - box.offsetHeight - 8);
    box.style.left = `${Math.max(8, left)}px`;
    box.style.top = `${Math.max(8, top)}px`;
  }, [anchor, cell, host]);

  const content = (
    <div
      ref={detail}
      role="tooltip"
      className={`${host ? "absolute" : "fixed"} z-[9999] pointer-events-none w-60 max-w-[calc(100%-16px)] rounded-xl border border-oai-gray-200/70 dark:border-white/10 bg-white/95 dark:bg-oai-gray-900/95 px-3 py-2.5 shadow-xl backdrop-blur-md text-oai-gray-900 dark:text-oai-white`}
      style={{ position: host ? "absolute" : "fixed" }}
    >
      <div className="flex items-center justify-between text-[11px] text-oai-gray-500 dark:text-oai-gray-300">
        <span>{cell.day}</span>
        {cell.future || cell.missing ? copy(cell.future ? "heatmap.range.future" : "heatmap.range.missing") : (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-[2px]" style={{ background: colors[cell.level] }} />
            {copy("heatmap.tooltip.level", { level: cell.level })}
          </span>
        )}
      </div>
      {!cell.future && !cell.missing && <>
        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <strong className="text-lg tabular-nums" title={formatTokensTooltip(cell.value)}>
            {formatTokens(cell.value)}
          </strong>
          <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{copy("heatmap.unit.tokens")}</span>
        </div>
        {models.length ? (
          <div className="mt-1.5 space-y-1.5 border-t border-oai-gray-200 dark:border-white/10 pt-1.5 text-[11px]">
            <div className="text-oai-gray-500 dark:text-oai-gray-400">{copy("heatmap.tooltip.model_breakdown")}</div>
            {models.map(([name, value]) => {
              const pct = Math.round((Number(value) / (cell.value || 1)) * 100);
              return (
                <div key={name}>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="flex-1 truncate">{name}</span>
                    <span>{formatTokens(value)}</span>
                    <span className="text-oai-gray-500 dark:text-oai-gray-400">{pct}%</span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-oai-gray-100 dark:bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: colors[3] }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
        {!models.length && message && (
          <p className="mt-1 text-[11px] text-oai-gray-600 dark:text-oai-gray-300">{message}</p>
        )}
      </>}
    </div>
  );
  return host ? content : createPortal(content, document.getElementById("root") || document.body);
}
