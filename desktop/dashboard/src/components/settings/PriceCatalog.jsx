import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Copy, Search, X } from "lucide-react";
import { copy, getCopyLocale } from "../../lib/copy";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { showToast } from "../../ui/components/Toast.jsx";
import { SectionCard } from "./Controls.jsx";
import "./price-catalog.css";

const PAGE_SIZE = 25;
const EMPTY = [];
const COLUMNS = [
  ["id", "settings.prices.column.model"],
  ["input", "settings.prices.column.input"],
  ["output", "settings.prices.column.output"],
  ["cacheRead", "settings.prices.column.cache"],
];

// Prefixes are part of the published IDs, not a guess at who bills a model.
// The bundled snapshot can omit its provider field entirely.
function prefixOf(model) {
  const slash = model.id.indexOf("/");
  return slash > 0 ? model.id.slice(0, slash) : "";
}

function compare(a, b, key, direction, collator) {
  if (key === "id") return direction * collator.compare(a.id, b.id);
  const left = a[key];
  const right = b[key];
  // An unknown rate is different from zero and belongs last in both orders.
  if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
  if (!Number.isFinite(right)) return -1;
  return direction * (left - right);
}

function ModelId({ id }) {
  const label = copy("settings.prices.copy_id", { model: id });
  async function copyId() {
    const copied = await safeWriteClipboard(id);
    showToast({
      title: copied ? copy("settings.prices.copied") : copy("settings.prices.copy_failed"),
      timeout: copied ? 2000 : 4500,
    });
  }
  return (
    <span className="tt-price-id">
      <span>{id}</span>
      <button type="button" onClick={copyId} title={label} aria-label={label}>
        <Copy size={14} aria-hidden="true" />
      </button>
    </span>
  );
}

function useCatalog(active) {
  const [state, setState] = useState({ status: "idle" });
  const [attempt, retry] = React.useReducer((n) => n + 1, 0);
  const ready = state.status === "ready";
  useEffect(() => {
    if (!active || ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    setState({ status: "loading" });
    async function load() {
      try {
        const response = await fetch((import.meta.env.BASE_URL || "/") + "model-prices.json", {
          cache: "no-cache", signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        const data = await response.json();
        if (!Array.isArray(data?.models) || !data.models.every((model) => typeof model?.id === "string")) {
          throw new Error("Invalid price table");
        }
        if (!signal.aborted) setState({ status: "ready", data });
      } catch {
        if (!signal.aborted) setState({ status: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [active, attempt, ready]);
  return { ...state, retry };
}

function Pager({ page, total, onChange }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages < 2) return null;
  return (
    <div className="tt-price-pager">
      <button type="button" aria-label={copy("settings.prices.previous")} disabled={!page}
        onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} aria-hidden />
      </button>
      <select aria-label={copy("settings.prices.page")} value={page}
        onChange={(event) => onChange(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, index) => (
          <option key={index} value={index}>{index + 1} / {pages}</option>
        ))}
      </select>
      <button type="button" aria-label={copy("settings.prices.next")} disabled={page + 1 >= pages}
        onClick={() => onChange(page + 1)}>
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  );
}

export function PriceCatalog({ active }) {
  const { data, status, retry } = useCatalog(active);
  const [query, setQuery] = useState("");
  const [prefix, setPrefix] = useState("*");
  const [sort, setSort] = useState("id");
  const [direction, setDirection] = useState(1);
  const [page, setPage] = useState(0);
  const viewport = useRef(null);
  const search = useRef(null);
  const locale = getCopyLocale();
  const models = data?.models || EMPTY;
  const money = useMemo(() => new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 6,
  }), [locale]);
  const prefixes = useMemo(() => [...new Set(models.map(prefixOf))].sort(), [models]);
  const matches = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    return models.filter((model) => {
      if (prefix !== "*" && prefixOf(model) !== prefix) return false;
      const name = (model.id + " " + (model.provider || "")).toLowerCase();
      return terms.every((term) => name.includes(term));
    }).sort((a, b) => compare(a, b, sort, direction, collator));
  }, [models, locale, query, prefix, sort, direction]);
  const shown = matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const hasPrefixes = prefixes.length > 1;
  const hasMatches = shown.length > 0;
  const date = data?.generatedAt && new Date(data.generatedAt);
  const Direction = direction === 1 ? ArrowUp : ArrowDown;

  function go(next = 0) {
    if (viewport.current) viewport.current.scrollTop = 0;
    setPage(next);
  }
  function clear() {
    setQuery("");
    setPrefix("*");
    go();
    search.current?.focus();
  }

  return (
    <SectionCard
      title={copy("settings.prices.title")}
      subtitle={data ? copy("settings.prices.subtitle", { count: models.length }) : undefined}
      action={<Pager page={page} total={matches.length} onChange={go} />}
    >
      <div className="tt-price-tools">
        <div className="tt-price-query">
          <Search size={15} aria-hidden />
          <input ref={search} type="search" value={query}
            onChange={(event) => { setQuery(event.target.value); go(); }}
            placeholder={copy("settings.prices.search")} aria-label={copy("settings.prices.search")} />
          {query && (
            <button type="button" aria-label={copy("settings.search.clear")}
              onClick={() => { setQuery(""); go(); search.current?.focus(); }}>
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
        {hasPrefixes && (
          <select value={prefix} aria-label={copy("settings.prices.prefix")}
            onChange={(event) => { setPrefix(event.target.value); go(); }}>
            <option value="*">{copy("settings.prices.prefix")}</option>
            {prefixes.map((value) => (
              <option key={value} value={value}>{value || copy("settings.prices.no_prefix")}</option>
            ))}
          </select>
        )}
        <div className="tt-price-order">
          <select value={sort} aria-label={copy("settings.prices.sort")}
            onChange={(event) => { setSort(event.target.value); setDirection(1); go(); }}>
            {COLUMNS.map(([key, label]) => <option key={key} value={key}>{copy(label)}</option>)}
          </select>
          <button type="button" aria-label={direction === 1 ? copy("settings.prices.desc") : copy("settings.prices.asc")}
            onClick={() => { setDirection(-direction); go(); }}>
            <Direction size={16} aria-hidden />
          </button>
        </div>
      </div>
      {status === "loading" && <p role="status" className="py-4 text-sm">{copy("settings.prices.loading")}</p>}
      {status === "error" && (
        <div className="tt-price-notice">
          <span role="alert">{copy("settings.prices.error")}</span>
          <button type="button" onClick={retry}>{copy("cloud.action.retry")}</button>
        </div>
      )}
      {status === "ready" && !matches.length && (
        <div className="tt-price-notice">
          <span role="status">{copy("settings.prices.empty")}</span>
          {(query || prefix !== "*") && <button type="button" onClick={clear}>{copy("settings.prices.clear")}</button>}
        </div>
      )}
      {hasMatches && (
        <div ref={viewport} role="region" tabIndex={0} aria-label={copy("settings.prices.view.table")} className="tt-price-viewport">
          <table className="tt-model-prices">
            <thead>
              <tr>
                {COLUMNS.map(([key, label]) => (
                  <th key={key} scope="col" aria-sort={sort === key ? (direction === 1 ? "ascending" : "descending") : undefined}>
                    {copy(label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((model) => (
                <tr key={model.id}>
                  <td className="font-mono"><ModelId id={model.id} /></td>
                  {COLUMNS.slice(1).map(([key, label]) => (
                    <td key={key} data-label={copy(label)}>
                      {Number.isFinite(model[key]) ? money.format(model[key]) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {status === "ready" && (
        <div className="tt-price-foot text-oai-gray-500 dark:text-oai-gray-400">
          {date && Number.isFinite(date.getTime()) && (
            <span>{copy("settings.prices.note", { date: date.toLocaleDateString(locale, { dateStyle: "medium" }) })}</span>
          )}
          {hasMatches && (
            <span role="status" className="tabular-nums">
              {copy("settings.prices.range", {
                start: page * PAGE_SIZE + 1, end: page * PAGE_SIZE + shown.length, total: matches.length,
              })}
            </span>
          )}
        </div>
      )}
    </SectionCard>
  );
}
