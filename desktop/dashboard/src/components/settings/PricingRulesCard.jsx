import React, { useId, useState } from "react";
import { copy } from "../../lib/copy";
import { formatProviderDisplayName } from "../../lib/provider-display";
import { Button } from "../../ui/components/Button.jsx";
import { Select } from "../../ui/components/Select.jsx";
import { PriceSettingsStatus, SectionCard, SegmentedControl, SETTINGS_INPUT_CLASS } from "./Controls.jsx";
import { usePricingRules } from "../../hooks/use-pricing-rules.js";

// The prices the user sets: the saved rules, and a
// form that adds one. Each rule prices one model under one tool, and every
// save sends the whole list, which replaces the saved one.

// The four rates of a rule, each typed in its own field.
const RATE_FIELDS = ["input", "output", "cache_read", "cache_write"];

const NUMBER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
const formatNumber = (value) => (Number.isFinite(value) ? NUMBER.format(value) : String(value));

const EMPTY_DRAFT = {
  source: "*",
  model: "",
  kind: "alias",
  alias: "",
  input: "",
  output: "",
  cache_read: "",
  cache_write: "",
  multiplier: "",
};

// A price typed in the form: nothing typed is 0, and anything that is not a
// plain non-negative number is null.
function parseRate(text) {
  const trimmed = String(text).trim();
  if (!trimmed) return 0;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value <= 100000 ? value : null;
}

// What is wrong with the rule the form is about to send, in words, or null
// when it can go. The server checks the same things; this spares the round
// trip.
function formError(draft, rules) {
  const model = draft.model.trim();
  if (!model) return { field: "model", message: copy("settings.prices.rules.error.model") };
  const modelKey = model.toLowerCase();
  if (rules.some((rule) => rule.source === draft.source && rule.model.toLowerCase() === modelKey)) {
    return { field: "model", message: copy("settings.prices.rules.error.duplicate") };
  }
  if (draft.kind === "alias") {
    const alias = draft.alias.trim();
    if (!alias) return { field: "alias", message: copy("settings.prices.rules.error.alias") };
    if (alias.toLowerCase() === modelKey) return { field: "alias", message: copy("settings.prices.rules.error.alias_same") };
    return null;
  }
  if (draft.kind === "multiplier") {
    const multiplier = parseRate(draft.multiplier);
    return multiplier === null || multiplier < 0.01 || multiplier > 100
      ? { field: "multiplier", message: copy("settings.prices.rules.error.multiplier") }
      : null;
  }
  const field = RATE_FIELDS.find((key) => parseRate(draft[key]) === null);
  return field ? { field, message: copy("settings.prices.rules.error.rates") } : null;
}

function ruleFromDraft(draft) {
  const { source, kind } = draft;
  const model = draft.model.trim();
  if (kind === "alias") return { source, model, alias: draft.alias.trim() };
  if (kind === "multiplier") return { source, model, multiplier: parseRate(draft.multiplier) };
  return {
    source,
    model,
    ...Object.fromEntries(RATE_FIELDS.map((field) => [field, parseRate(draft[field])])),
  };
}

// Why the server refused, in words. Its codes for what the form already says
// get the same sentences; anything else is a save that did not happen.
function serverErrorMessage(error) {
  if (!error) return null;
  if (error.code === "duplicate_rule") return copy("settings.prices.rules.error.duplicate");
  if (error.code === "alias_is_model") return copy("settings.prices.rules.error.alias_same");
  if (error.code === "no_token_price" && error.source) {
    return copy("settings.prices.rules.error.no_token_price", { tool: formatProviderDisplayName(error.source) });
  }
  return copy("settings.prices.rules.error.save");
}

function toolLabel(source) {
  return source === "*" ? copy("settings.prices.rules.any_tool") : formatProviderDisplayName(source);
}

// What a saved rule does, on one line.
function describeRule(rule) {
  if (rule.alias) return copy("settings.prices.rules.price_as", { model: rule.alias });
  if (rule.multiplier !== undefined) {
    return copy("settings.prices.rules.times", { factor: formatNumber(rule.multiplier) });
  }
  return [
    `${copy("settings.prices.column.input")} ${formatNumber(rule.input)}`,
    `${copy("settings.prices.column.output")} ${formatNumber(rule.output)}`,
    `${copy("settings.prices.column.cache")} ${formatNumber(rule.cache_read)}`,
    `${copy("settings.prices.rules.column.cache_write")} ${formatNumber(rule.cache_write)}`,
  ].join(" · ");
}

const DECIMAL_INPUT = { type: "text", inputMode: "decimal", autoComplete: "off" };
const ID_INPUT = { type: "text", autoComplete: "off", spellCheck: false, maxLength: 200 };

export function PricingRulesCard({ active = true, onRetry }) {
  const { loading, loaded, busy, error, saved, add, remove } = usePricingRules({ active });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  // What was wrong with the last rule the form sent, if anything.
  const [rejected, setRejected] = useState(null);
  const toolId = useId();
  const errorId = useId();

  if (loading || !loaded) return active ? <PriceSettingsStatus loading={loading} onRetry={onRetry} /> : null;

  const rules = loaded.rules;
  const toolOptions = [
    { value: "*", label: copy("settings.prices.rules.any_tool") },
    ...loaded.sources.map((source) => ({ value: source, label: formatProviderDisplayName(source) })),
  ];
  const kindOptions = [
    { value: "alias", label: copy("settings.prices.rules.form.kind_alias") },
    { value: "rates", label: copy("settings.prices.rules.form.kind_rates") },
    { value: "multiplier", label: copy("settings.prices.rules.form.kind_multiplier") },
  ];
  // A file that does not hold up: said once, with the rule at fault when there is one.
  const fileError = !loaded.fileError ? null
    : Number.isInteger(loaded.fileErrorIndex)
      ? copy("settings.prices.rules.file_error_rule", { n: loaded.fileErrorIndex + 1 })
      : copy("settings.prices.rules.file_error");
  const problem = rejected?.message || serverErrorMessage(error);

  const edit = (key, value) => {
    setRejected(null);
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  async function submit(event) {
    event.preventDefault();
    const wrong = formError(draft, rules);
    if (wrong) {
      setRejected(wrong);
      event.currentTarget.elements.namedItem(wrong.field)?.focus();
      return;
    }
    // The tool and the kind stay: rules often come one after another.
    if (await add(ruleFromDraft(draft))) {
      setDraft((previous) => ({ ...EMPTY_DRAFT, source: previous.source, kind: previous.kind }));
    }
  }

  function field(key, text, props = {}) {
    const invalid = rejected?.field === key;
    return (
      <label className="block min-w-0 space-y-1 text-xs text-oai-gray-600 dark:text-oai-gray-300">
        <span>{text}</span>
        <input
          {...props}
          name={key}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className={`${SETTINGS_INPUT_CLASS} h-10`}
          value={draft[key]}
          onChange={(event) => edit(key, event.target.value)}
        />
      </label>
    );
  }

  return (
    <SectionCard
      title={copy("settings.prices.rules.title")}
      subtitle={copy("settings.prices.rules.subtitle")}
    >
      {fileError && (
        <p role="status" className="py-3 text-sm text-amber-700 dark:text-amber-400">{fileError}</p>
      )}
      {rules.length === 0 ? (
        <p className="py-3 text-sm text-oai-gray-500 dark:text-oai-gray-400">
          {copy("settings.prices.rules.empty")}
        </p>
      ) : (
        <ul className="py-1">
          {rules.map((rule) => (
            <li key={`${rule.source}\0${rule.model}`} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="break-all font-mono text-xs text-oai-black dark:text-white">{rule.model}</span>
                  <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{toolLabel(rule.source)}</span>
                </div>
                <div className="mt-0.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">{describeRule(rule)}</div>
                {rule.note && (
                  <div className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                    {copy("settings.prices.rules.no_effect", { model: rule.note })}
                  </div>
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                disabled={busy}
                aria-label={copy("settings.prices.rules.remove", { model: rule.model })}
                onClick={() => void remove(rule)}
              >
                {copy("skills.action.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(event) => void submit(event)} className="space-y-3 pb-3">
        <fieldset disabled={busy} className="space-y-3">
          <legend className="sr-only">{copy("settings.prices.rules.form.title")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label htmlFor={toolId} className="block text-xs text-oai-gray-600 dark:text-oai-gray-300">
                {copy("settings.prices.rules.form.tool")}
              </label>
              <Select
                id={toolId}
                value={draft.source}
                onValueChange={(next) => edit("source", next)}
                options={toolOptions}
                matchTriggerWidth
                className="h-10 w-full px-3 text-sm"
              />
            </div>
            {field("model", copy("settings.prices.rules.form.model"), {
              ...ID_INPUT,
              placeholder: copy("settings.prices.rules.form.model_placeholder"),
            })}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs text-oai-gray-600 dark:text-oai-gray-300">
              {copy("settings.prices.rules.form.kind")}
            </div>
            <SegmentedControl
              ariaLabel={copy("settings.prices.rules.form.kind")}
              options={kindOptions}
              value={draft.kind}
              onChange={(kind) => edit("kind", kind)}
            />
          </div>
          {draft.kind === "alias" &&
            field("alias", copy("settings.prices.rules.form.alias"), {
              ...ID_INPUT,
              placeholder: copy("settings.prices.rules.form.alias_placeholder"),
            })}
          {draft.kind === "rates" && (
            <div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {field("input", copy("settings.prices.column.input"), DECIMAL_INPUT)}
                {field("output", copy("settings.prices.column.output"), DECIMAL_INPUT)}
                {field("cache_read", copy("settings.prices.column.cache"), DECIMAL_INPUT)}
                {field("cache_write", copy("settings.prices.rules.column.cache_write"), DECIMAL_INPUT)}
              </div>
              <p className="mt-1.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("settings.prices.rules.form.rates_hint")}
              </p>
            </div>
          )}
          {draft.kind === "multiplier" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {field("multiplier", copy("settings.prices.rules.form.multiplier"), DECIMAL_INPUT)}
              <p className="self-end pb-2.5 text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("settings.prices.rules.form.multiplier_hint")}
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" type="submit">{copy("settings.prices.rules.form.submit")}</Button>
            {saved && (
              <span role="status" className="text-xs text-oai-gray-500 dark:text-oai-gray-400">
                {copy("limits.customCredits.saved")}
              </span>
            )}
            {problem && (
              <p role="alert" id={errorId} className="text-xs text-red-600 dark:text-red-400">{problem}</p>
            )}
          </div>
        </fieldset>
      </form>
    </SectionCard>
  );
}
