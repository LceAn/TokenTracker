import React from "react";
import { copy } from "../../../lib/copy";
import { formatUsdCurrency } from "../../../lib/format";
import { toolColumn } from "../../../lib/leaderboard-columns";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { cn } from "../../../lib/cn";
import { ProviderIcon } from "../../../ui/dashboard/components/ProviderIcon.jsx";

// What a model's tokens are: the five parts the server counts, each in its
// own colour wherever a profile page shows them.
const COMPOSITION = [
  { field: "input_tokens", label: "dashboard.projects.detail.comp_input", colour: "bg-oai-brand-500 dark:bg-oai-brand-400" },
  { field: "cached_input_tokens", label: "dashboard.projects.detail.comp_cached", colour: "bg-oai-brand-300 dark:bg-oai-brand-700" },
  { field: "cache_creation_input_tokens", label: "dashboard.projects.detail.comp_cache_write", colour: "bg-amber-400 dark:bg-amber-400/80" },
  { field: "output_tokens", label: "dashboard.projects.detail.comp_output", colour: "bg-sky-500 dark:bg-sky-400" },
  { field: "reasoning_output_tokens", label: "dashboard.projects.detail.comp_reasoning", colour: "bg-violet-500 dark:bg-violet-400" },
];

const count = (value) => Math.max(0, Number(value) || 0);

/** A share of the whole as it is written beside a bar: never a share rounded to nothing. */
export function shareLabel(share) {
  const value = Number(share) || 0;
  if (value <= 0) return "0%";
  if (value < 0.005) return "<1%";
  return `${Math.round(value * 100)}%`;
}

/**
 * The models of a profile, each as long as its share of the tokens, and
 * coloured by what its tokens are: input, cached input, cache writes, output
 * and reasoning. A model the server counts no parts for is one bar of one
 * colour.
 */
export function ProfileModelsChart({ models, currency, rate }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const list = Array.isArray(models) ? models.filter((model) => model && model.model_name) : [];
  if (list.length === 0) return null;
  const total = list.reduce((sum, model) => sum + count(model.total_tokens), 0);
  const partsOf = (model) => COMPOSITION.map((part) => ({ ...part, tokens: count(model[part.field]) })).filter((part) => part.tokens > 0);
  const legend = COMPOSITION.filter((part) => list.some((model) => count(model[part.field]) > 0));

  return (
    <div>
      {legend.length > 0 ? (
        <ul aria-label={copy("leaderboard.profile_page.models.legend_aria")} className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-oai-gray-500 dark:text-oai-gray-400">
          {legend.map((part) => (
            <li key={part.field} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={cn("h-2 w-2 rounded-[3px]", part.colour)} />
              {copy(part.label)}
            </li>
          ))}
        </ul>
      ) : null}
      <ol className="mt-2 divide-y divide-oai-gray-100 dark:divide-oai-gray-800/70">
        {list.map((model, index) => {
          const tokens = count(model.total_tokens);
          const share = total > 0 ? tokens / total : 0;
          const parts = partsOf(model);
          const name = String(model.model_name);
          return (
            <li
              key={name}
              className="grid grid-cols-[1.5rem_minmax(0,1fr)_4.25rem] grid-rows-[auto_auto] items-center gap-x-3 gap-y-1.5 py-2.5 sm:grid-cols-[1.75rem_minmax(0,11rem)_minmax(0,1fr)_5rem_5.5rem] sm:grid-rows-1"
            >
              <span aria-hidden className="col-start-1 row-start-1 text-xs font-semibold tabular-nums text-oai-gray-300 dark:text-oai-gray-600">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span title={name} className="col-start-2 row-start-1 min-w-0 truncate font-mono text-xs text-oai-gray-900 dark:text-oai-gray-100 sm:text-[13px]">
                {name}
              </span>
              <span className="relative col-start-2 row-start-2 flex h-1.5 items-center sm:col-start-3 sm:row-start-1 sm:h-2">
                <span aria-hidden className="absolute inset-0 rounded-full bg-oai-gray-100/80 dark:bg-oai-gray-800/70" />
                <span
                  className="relative flex h-full items-stretch overflow-hidden rounded-full"
                  style={{ width: `${share * 100}%`, minWidth: tokens > 0 ? "0.25rem" : 0 }}
                >
                  {parts.length > 0 ? (
                    parts.map((part) => (
                      <span key={part.field} className={cn("h-full", part.colour)} style={{ flexGrow: part.tokens }} />
                    ))
                  ) : (
                    <span className="h-full w-full bg-oai-brand-500 dark:bg-oai-brand-400" />
                  )}
                </span>
              </span>
              <span
                title={formatTokensTooltip(tokens)}
                className="col-start-3 row-start-1 text-right text-xs tabular-nums text-oai-gray-800 dark:text-oai-gray-200 sm:col-start-4 sm:text-[13px]"
              >
                {formatTokens(tokens)}
              </span>
              <span
                title={copy("leaderboard.profile_page.models.share", { share: shareLabel(share) })}
                className="hidden col-start-5 row-start-1 text-right text-xs tabular-nums text-oai-gray-500 dark:text-oai-gray-400 sm:block"
              >
                {formatUsdCurrency(model.estimated_cost_usd, { currency, rate })}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * The tools a profile used, each with its share of the tokens: the name and
 * the tokens on one line, the bar and the share under them — a line that fits
 * a card a third of the page wide.
 */
export function ProfileToolsList({ tools }) {
  const { formatTokens, formatTokensTooltip } = useTokenFormat();
  const list = Array.isArray(tools) ? tools.filter((tool) => tool && tool.source) : [];
  if (list.length === 0) {
    return <p className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{copy("leaderboard.profile_modal.providers.none")}</p>;
  }
  return (
    <ul className="space-y-2.5">
      {list.map((tool) => {
        const tokens = count(tool.total_tokens);
        const share = Math.max(0, Math.min(1, Number(tool.percent) || 0));
        const label = toolColumn(tool.source).label;
        return (
          <li key={tool.source} className="text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
                <ProviderIcon provider={String(tool.source).toUpperCase()} size={14} />
              </span>
              <span title={label} className="min-w-0 flex-1 truncate text-oai-gray-800 dark:text-oai-gray-200">
                {label}
              </span>
              <span title={formatTokensTooltip(tokens)} className="shrink-0 font-medium tabular-nums text-oai-black dark:text-white">
                {formatTokens(tokens)}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 pl-6">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-oai-gray-100 dark:bg-oai-gray-800/80">
                <span
                  className="block h-full rounded-full bg-oai-brand-500 transition-[width] dark:bg-oai-brand-400"
                  style={{ width: `${share * 100}%` }}
                />
              </span>
              <span className="w-9 shrink-0 text-right tabular-nums text-oai-gray-500 dark:text-oai-gray-400">{shareLabel(share)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
