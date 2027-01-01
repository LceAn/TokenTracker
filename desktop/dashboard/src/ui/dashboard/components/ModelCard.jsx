import React from "react";
import { useCurrency } from "../../../hooks/useCurrency.js";
import { useTokenFormat } from "../../../hooks/useTokenFormat.js";
import { copy } from "../../../lib/copy";
import { CURRENCY_USD, getCurrencySymbol } from "../../../lib/currency";
import { formatUsdCurrency } from "../../../lib/format";
import { formatProviderDisplayName } from "../../../lib/provider-display";
import { ProviderIcon } from "./ProviderIcon.jsx";

function formatPositiveTokens(formatter, value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? formatter(n) : null;
}

function formatCost(value, currency, rate) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const symbol = getCurrencySymbol(currency);
  const converted = currency === CURRENCY_USD ? n : n * rate;
  if (converted < 0.01) return `<${symbol}0.01`;
  return formatUsdCurrency(n, { decimals: 2, currency, rate });
}

// Provider color mapping for visual distinction
const PROVIDER_COLORS = {
  ACODE: "var(--brand-primary-light)",
  CODEX: "var(--tt-provider-codex)",     // blue-500
  DSH: "var(--community-deepseek)", // DeepSeek Harness brand blue
  CLAUDE: "var(--tt-provider-claude)",    // Anthropic Japonica orange-red
  OPENCODE: "var(--tt-provider-opencode)",  // amber-500
  GEMINI: "var(--tt-provider-gemini)",    // Google Gemini bright blue
  KIMI: "var(--tt-provider-kimi)",      // violet-400
  "KILO-CLI": "var(--tt-provider-kilo-cli)",   // yellow-400 (Kilo brand yellow)
  "KILO-CODE": "var(--tt-provider-kilo-code)",
  MIMO: "var(--tt-provider-mimo)",         // Xiaomi MiMo brand orange
  DROID: "var(--tt-provider-droid)",        // red-500 (Factory brand)
  ZCODE: "var(--tt-provider-zcode)",        // teal-500 (Z.ai / GLM — distinct from the blues)
  ANYTHINGLLM: "var(--provider-anythingllm)", // AnythingLLM primary cyan
  LMSTUDIO: "var(--provider-lmstudio)", // LM Studio icon gradient lead
  OLLAMA: "var(--provider-ollama)", // Ollama neutral gray
  MLX: "var(--provider-mlx)", // Apple MLX dark slate
  UNSLOTH: "var(--provider-unsloth)",  // Unsloth green
};

function getProviderColor(label, index) {
  const normalized = label?.toUpperCase?.() || "";
  return PROVIDER_COLORS[normalized] || `hsl(${150 + index * 40}, 60%, 45%)`;
}

function getProviderPercentValue(provider) {
  const rawValue = Number(provider?.totalPercentValue ?? provider?.totalPercent);
  return Number.isFinite(rawValue) ? Math.max(0, rawValue) : 0;
}

function formatProviderPercent(provider) {
  const value = getProviderPercentValue(provider);
  if (value > 0 && !(value >= 0.01)) return copy("usage.overview.percent_below_threshold");
  return value.toFixed(2);
}

// One decimal is enough to compare cards. Tiny shares keep the precise form,
// which the aria label and the bar's tooltip always use.
function formatCardPercent(provider) {
  const value = getProviderPercentValue(provider);
  return value >= 0.1 ? value.toFixed(1) : formatProviderPercent(provider);
}

// Balance the final two rows without making more rows. For example, four
// tools in a three-column space read better as 2+2 than as 3+1.
function providerCardColumns(count) {
  const fit = (capacity) => Math.ceil(count / Math.ceil(count / capacity));
  return { "--cols-2": fit(2), "--cols-3": fit(3), "--cols-4": fit(4), "--cols-5": fit(5) };
}

export { formatCost, formatPositiveTokens, formatProviderPercent, getProviderColor, getProviderPercentValue, providerCardColumns };

// Preview and live cards intentionally share formatting, layout and brand icons.
export function ModelCard({ provider, index, options, expanded = false, onToggle }) {
  const { currency, rate } = useCurrency();
  const { formatTokens } = useTokenFormat();
  const displayLabel = formatProviderDisplayName(provider.label);
  const color = getProviderColor(provider.label, index);
  const tokens = formatPositiveTokens(formatTokens, provider.usage);
  const cost = formatCost(provider.usd, currency, rate);
  const totals = [options.tokens && tokens, options.cost && cost].filter(Boolean).join(" · ");
  const minimal = options.identity === "logo" && !options.share && !options.tokens && !options.cost;
  const iconSize = { small: 15, large: 26, auto: minimal ? 23 : 16 }[options.size];
  const details = [displayLabel, formatProviderPercent(provider) + "%", tokens, cost].filter(Boolean).join(" · ");
  const Tag = onToggle ? "button" : "div";
  const interaction = onToggle ? {
    type: "button",
    onClick: onToggle,
    "aria-expanded": expanded,
    "aria-controls": "provider-details-" + provider.label,
    "aria-label": copy("usage.overview.provider_card_aria", {
      provider: displayLabel, percent: formatProviderPercent(provider),
      tokens: tokens || String(0), cost: cost || getCurrencySymbol(currency) + "0",
      action: copy(expanded ? "usage.overview.collapse" : "usage.overview.expand"),
    }),
  } : { role: "img", "aria-label": details };

  return (
    <Tag {...interaction}
      className="tt-tool-toggle tt-provider-card min-w-0 text-left p-3 rounded-lg border"
      style={{ "--tool-color": color }}
      data-identity={options.identity}
      data-icon-only={minimal || undefined}
      data-has-share={options.share}
      data-has-totals={Boolean(totals)}
      title={options.identity === "logo" ? details : undefined}
    >
      <div className="tt-provider-name flex items-center gap-1.5 mb-1 min-w-0">
        {options.identity !== "name" && <ProviderIcon provider={provider.label} size={iconSize} color={color}
          className="text-oai-gray-700 dark:text-oai-gray-300 shrink-0" />}
        {options.identity !== "logo" && (
          <span className="text-xs font-medium text-oai-black dark:text-oai-white truncate" title={displayLabel}>{displayLabel}</span>
        )}
      </div>
      {options.share && (
        <div className="tt-provider-share flex items-center justify-between gap-2 text-lg font-semibold text-oai-black dark:text-oai-white tabular-nums">
          <span>{formatCardPercent(provider)}%</span>
          {!options.bar && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
        </div>
      )}
      {totals && (
        <div className="tt-provider-totals mt-0.5 min-w-0 truncate text-xs text-oai-gray-600 dark:text-oai-gray-300 tabular-nums" title={totals}>
          {totals}
        </div>
      )}
      {options.bar && (
        <div className="tt-card-meter" aria-hidden="true"><i style={{ width: Math.min(100, getProviderPercentValue(provider)) + "%" }} /></div>
      )}
    </Tag>
  );
}
