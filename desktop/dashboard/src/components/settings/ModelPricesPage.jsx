import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { useSectionView } from "../../hooks/use-section-view.js";
import { isLocalDashboardHost } from "../../lib/host-mode";
import { SectionTabs } from "./SectionTabs.jsx";
import { SectionCard } from "./Controls.jsx";
import { PricingRulesCard } from "./PricingRulesCard.jsx";
import { ModelGroupsCard } from "./ModelGroupsCard.jsx";

const VIEWS = [
  { id: "table", label: "settings.prices.view.table" },
  { id: "rules", label: "settings.prices.rules.title" },
  { id: "groups", label: "settings.prices.view.groups" },
];
const HOSTED_VIEWS = VIEWS.filter(({ id }) => id !== "rules");

const SHOWN = 80;
const MONEY = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });

function money(value) {
  return typeof value === "number" && Number.isFinite(value) ? MONEY.format(value) : "—";
}

const CELL = "px-3 py-1.5 align-middle text-xs text-oai-gray-700 dark:text-oai-gray-300";
const HEAD = "px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400";
const NUM = `${CELL} text-right tabular-nums`;
const MUTED = "text-oai-gray-500 dark:text-oai-gray-400";

// Inactive forms stay mounted so a price lookup never erases a draft.
// Their data requests are gated by the current subpage.
export function ModelPricesPage({ active = true } = {}) {
  const local = isLocalDashboardHost();
  const options = local ? VIEWS : HOSTED_VIEWS;
  const ids = useMemo(() => options.map((entry) => entry.id), [options]);
  const { view, selectView } = useSectionView(ids);
  const [ruleAttempt, retryRules] = React.useReducer((count) => count + 1, 0);
  const [groupAttempt, retryGroups] = React.useReducer((count) => count + 1, 0);

  return (
    <div className="space-y-4">
      <SectionTabs ariaLabel="settings.section.prices" options={options} value={view} onChange={selectView} />
      <div hidden={view !== "table"}>
        <BuiltInPrices active={active && view === "table"} />
      </div>
      {local && (
        <div hidden={view !== "rules"}>
          <PricingRulesCard key={ruleAttempt} active={active && view === "rules"} onRetry={retryRules} />
        </div>
      )}
      <div hidden={view !== "groups"}>
        <ModelGroupsCard key={groupAttempt} active={active && view === "groups"} onRetry={retryGroups} />
      </div>
    </div>
  );
}

function BuiltInPrices({ active }) {
  const [state, setState] = useState({ status: "idle", data: null });
  const [query, setQuery] = useState("");
  const loaded = useRef(false);
  const locale = getCopyLocale();

  useEffect(() => {
    // Leaving a section cancels its pending result. A return must still be
    // able to load the price table until a request has actually succeeded.
    if (!active || loaded.current) return undefined;
    let cancelled = false;
    setState({ status: "loading", data: null });
    fetch(`${import.meta.env.BASE_URL || "/"}model-prices.json`, { cache: "no-cache" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data) => {
        if (cancelled) return;
        loaded.current = true;
        setState({ status: "ready", data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const models = state.data?.models || [];
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter((model) =>
      model.id.toLowerCase().includes(needle) || (model.provider || "").toLowerCase().includes(needle));
  }, [models, query]);
  const shown = matches.slice(0, SHOWN);
  const isCapped = SHOWN < matches.length;

  return (
    <SectionCard
      title={copy("settings.prices.title")}
      subtitle={copy("settings.prices.subtitle", { count: models.length })}
    >
      <div className="flex items-center gap-2 px-3 pt-3">
        <Search className={`h-3.5 w-3.5 shrink-0 ${MUTED}`} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={copy("settings.prices.search")}
          aria-label={copy("settings.prices.search")}
          className="w-full rounded-lg border border-oai-gray-200 bg-white px-3 py-1.5 text-sm text-oai-gray-800 placeholder:text-oai-gray-400 focus:border-oai-gray-400 focus:outline-none dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-oai-gray-200"
        />
      </div>

      {state.status === "loading" ? (
        <p role="status" className={`px-3 py-4 text-sm ${MUTED}`}>{copy("settings.prices.loading")}</p>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" className={`px-3 py-4 text-sm ${MUTED}`}>{copy("settings.prices.error")}</p>
      ) : null}

      {state.status === "ready" ? (
        <div className="mt-2 overflow-x-auto">
          <table className="tt-model-prices w-full border-collapse">
            <thead>
              <tr className="border-y border-oai-gray-200 dark:border-oai-gray-800">
                <th scope="col" className={HEAD}>{copy("settings.prices.column.model")}</th>
                <th scope="col" className={`${HEAD} text-right`}>{copy("settings.prices.column.input")}</th>
                <th scope="col" className={`${HEAD} text-right`}>{copy("settings.prices.column.output")}</th>
                <th scope="col" className={`${HEAD} text-right`}>{copy("settings.prices.column.cache")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((model) => (
                <tr key={model.id} className="border-b border-oai-gray-100 last:border-0 dark:border-oai-gray-800/60">
                  <td className={CELL}>
                    <span className="font-mono text-[11px]">{model.id}</span>
                  </td>
                  <td className={NUM} data-label={copy("settings.prices.column.input")}>{money(model.input)}</td>
                  <td className={NUM} data-label={copy("settings.prices.column.output")}>{money(model.output)}</td>
                  <td className={NUM} data-label={copy("settings.prices.column.cache")}>{money(model.cacheRead)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {state.status === "ready" && matches.length === 0 ? (
        <p className={`px-3 py-4 text-sm ${MUTED}`}>{copy("settings.prices.empty")}</p>
      ) : null}
      {isCapped && state.status === "ready" ? (
        <p className={`px-3 py-3 text-[11px] ${MUTED}`}>
          {copy("settings.prices.capped", { shown: SHOWN, total: matches.length })}
        </p>
      ) : null}

      {state.data?.generatedAt ? (
        <p className={`px-3 pb-3 text-[11px] ${MUTED}`}>
          {copy("settings.prices.note", {
            date: new Date(state.data.generatedAt).toLocaleDateString(locale, { dateStyle: "medium" }),
          })}
        </p>
      ) : null}
    </SectionCard>
  );
}
