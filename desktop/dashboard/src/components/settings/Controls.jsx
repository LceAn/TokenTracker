import React, { useId, useState } from "react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { Card } from "../../ui/components";
import { useGlass } from "../../ui/foundation/AppearanceProvider.jsx";
// This fork: the theme the page wears.
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { ControlledChoice, useCanvasControls, useChoiceFocus } from "../../ui/components/GlassControls.jsx";

export function ToggleSwitch({ checked, onChange, disabled, ariaLabel, ariaDescribedBy, id }) {
  const controls = useCanvasControls();
  const focusRef = useChoiceFocus();
  // This fork: a theme's accent is the colour the glass switch turns when on;
  // with no theme the kit's own colour stays.
  const accent = useThemeSchema()?.accent || undefined;
  if (controls && !id && !ariaDescribedBy && ariaLabel) {
    return (
      <ControlledChoice
        component={controls.Switch}
        focusRef={focusRef}
        className="tt-glass-switch inline-flex min-h-11 shrink-0 items-center justify-center"
        size="sm"
        label={ariaLabel}
        checked={checked}
        onChange={() => onChange()}
        disabled={disabled}
        color={accent}
      />
    );
  }
  return (
    <button
      ref={focusRef}
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onClick={onChange}
      disabled={disabled}
      className="tt-focus-ring relative inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={cn(
          "tt-toggle-track relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-oai-brand-500" : "bg-oai-gray-300 dark:bg-oai-gray-700",
        )}
      >
        <span className={cn(
          "tt-toggle-thumb inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform",
          checked ? "translate-x-[18px]" : "translate-x-[3px]",
        )} />
      </span>
    </button>
  );
}

export function SettingsRow({ label, hint, control, searchLabel }) {
  return (
    <div data-settings-label={searchLabel || (typeof label === "string" ? label : undefined)}
      className="tt-settings-row flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-oai-gray-900 dark:text-oai-gray-200">{label}</div>
        {hint ? (
          <div className="mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{hint}</div>
        ) : null}
      </div>
      {control && <div className="tt-setting-control min-w-0 max-w-full shrink-0">{control}</div>}
    </div>
  );
}

export function SectionCard({ title, subtitle, action, children }) {
  return (
    <Card className="tt-settings-card" data-settings-label={typeof title === "string" ? title : undefined}>
      <div className={cn("tt-settings-card-header flex flex-wrap items-center justify-between gap-3", subtitle ? "mb-4" : "mb-1")}>
        <div className="min-w-0 flex-auto">
          <h2 className="text-base font-semibold text-oai-gray-900 dark:text-oai-gray-100">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-1 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">
              {subtitle}
            </p>
          ) : null}
        </div>
        {action ? <div className="max-w-full">{action}</div> : null}
      </div>
      <div className="-mb-3 divide-y divide-oai-gray-200/60 dark:divide-oai-gray-800/60">
        {children}
      </div>
    </Card>
  );
}

export function PriceSettingsStatus({ loading, onRetry }) {
  return (
    <Card className="tt-settings-card">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        {loading ? <span role="status">{copy("settings.prices.loading_settings")}</span> : (
          <>
            <span role="alert">{copy("settings.prices.unavailable")}</span>
            <button type="button" onClick={onRetry} className="rounded-lg border px-3 py-2">
              {copy("cloud.action.retry")}
            </button>
          </>
        )}
      </div>
    </Card>
  );
}

export const SETTINGS_INPUT_CLASS =
  "w-full rounded-md border border-oai-gray-300 bg-transparent px-2.5 py-1.5 text-sm text-oai-black outline-none transition-colors focus:border-oai-brand-500 focus:ring-1 focus:ring-inset focus:ring-oai-brand-500 dark:border-oai-gray-700 dark:text-white";

export function SegmentedControl({ options, value, onChange, disabled = false, ariaLabel }) {
  const kit = useGlass();
  if (kit && !disabled) {
    return (
      <kit.GlassTabs
        size="sm"
        aria-label={ariaLabel || options.map((option) => option.label).join(" / ")}
        value={value == null ? null : String(value)}
        onValueChange={(next) => {
          const selected = options.find((option) => String(option.value) === next);
          if (selected) onChange(selected.value);
        }}
        className="tt-glass-segments"
        options={options.map(({ value, label, Icon }) => ({
          value: String(value), label, icon: Icon ? <Icon aria-hidden /> : undefined,
        }))}
      />
    );
  }
  return (
    <div role="group" aria-label={ariaLabel} className="tt-setting-options inline-flex max-w-full items-center rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-0.5 dark:border-oai-gray-800 dark:bg-oai-gray-900">
      {options.map(({ value: optionValue, label, Icon }) => {
        const active = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            onClick={() => onChange(optionValue)}
            aria-pressed={active}
            disabled={disabled}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 disabled:cursor-not-allowed disabled:opacity-50",
              active
                ? "bg-white text-oai-black shadow-sm dark:bg-oai-gray-800 dark:text-white"
                : "text-oai-gray-500 hover:text-oai-black dark:text-oai-gray-400 dark:hover:text-white",
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Drag for a live preview, or type an exact number. A half-typed value
// never reaches the persistent theme. The input and slider have distinct names.
export function Slider({ label, value, min, max, step = 1, text, onChange }) {
  const along = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const [draft, setDraft] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();

  function cancel() {
    setDraft(null);
    setInvalid(false);
  }

  function commit() {
    if (draft === null) return;
    const next = Number(draft);
    if (!draft.trim() || !Number.isInteger(next) || next < min || next > max || (next - min) % step) {
      setInvalid(true);
      return;
    }
    cancel();
    if (next !== value) onChange(next);
  }

  return (
    <span className="tt-settings-slider">
      <input
        type="range"
        className="tt-range min-w-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500"
        aria-label={label}
        aria-valuetext={text}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => { cancel(); onChange(Number(event.target.value)); }}
        style={{ "--tt-fill": along * 100 + "%" }}
      />
      <span className="tt-slider-field">
        <input
          type="number"
          inputMode="numeric"
          className="tt-settings-entry tabular-nums"
          min={min}
          max={max}
          step={step}
          value={draft ?? value}
          aria-label={copy("settings.theme.look.number", { label })}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
            } else if (event.key === "Escape") {
              event.preventDefault();
              cancel();
            }
          }}
        />
        <span aria-hidden="true">{text.replace(String(value), "").trim()}</span>
      </span>
      {invalid && (
        <span role="alert" id={errorId}>{copy("settings.theme.look.bounds", { min, max })}</span>
      )}
    </span>
  );
}
