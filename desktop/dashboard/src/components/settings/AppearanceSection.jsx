import React, { useMemo } from "react";
import { Check, Info, Languages, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../../hooks/useTheme.js";
import { useLocale } from "../../hooks/useLocale.js";
import { useCurrency } from "../../hooks/useCurrency.js";
import { useTokenFormat } from "../../hooks/useTokenFormat.js";
import { useOverviewPeriodPref } from "../../hooks/use-overview-period-pref.js";
import { useModelCards, useUsageLayout } from "../../hooks/use-usage-layout.js";
import "../../ui/dashboard/usage-layout.css";
import { ModelCard, providerCardColumns } from "../../ui/dashboard/components/ModelCard.jsx";
import { useSidebarVisible } from "../../hooks/use-sidebar-visible.js";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useSectionView } from "../../hooks/use-section-view.js";
import { DE_LOCALE, EN_LOCALE, FR_LOCALE, JA_LOCALE, KO_LOCALE, SYSTEM_LOCALE, ZH_CN_LOCALE, ZH_TW_LOCALE } from "../../lib/locale";
import { CURRENCY_USD, getSupportedCurrencies } from "../../lib/currency";
import { copy } from "../../lib/copy";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import { OVERVIEW_PERIODS } from "../../lib/overview-period-pref.js";
import { Select } from "../../ui/components";
import { SectionCard, SegmentedControl, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { SectionTabs } from "./SectionTabs.jsx";
import { SidebarNavManager } from "./SidebarNavManager.jsx";
import { SidebarLayoutRow } from "./SidebarLayoutRow.jsx";
// This fork: the Theme page.
import { GlassSettingsPage, ThemePalette } from "./ThemePalette.jsx";
import { formatTokenTooltip, TOKEN_FORMAT_MODES, TOKEN_GROUPINGS, TOKEN_UNIT_SYSTEMS } from "../../lib/token-format.js";

function buildThemeOptions() {
  return [
    { value: "light", label: copy("settings.appearance.theme.light"), Icon: Sun },
    { value: "dark", label: copy("settings.appearance.theme.dark"), Icon: Moon },
    { value: "system", label: copy("settings.appearance.theme.system"), Icon: Monitor },
  ];
}

function buildOverviewPeriodOptions() {
  return OVERVIEW_PERIODS.map((period) => ({
    value: period,
    label: copy(`usage.period.${period}`),
  }));
}

// Language choices use autonyms so users can recognize their language even
// when the rest of the interface is in an unfamiliar language.
export function buildLanguageOptions() {
  return [
    { value: SYSTEM_LOCALE, label: copy("settings.appearance.language.system") },
    { value: EN_LOCALE, label: "English" },
    { value: ZH_CN_LOCALE, label: "简体中文" },
    { value: ZH_TW_LOCALE, label: "繁體中文" },
    { value: JA_LOCALE, label: "日本語" },
    { value: KO_LOCALE, label: "한국어" },
    { value: DE_LOCALE, label: "Deutsch" },
    { value: FR_LOCALE, label: "Français" },
  ];
}

function formatUpdatedAt(ts) {
  if (!ts) return null;
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString();
  } catch {
    return null;
  }
}

function buildSourceTooltip(rateSource, rateFetchedAt) {
  const source = copy(`settings.appearance.currency.rate_source.${rateSource}`);
  const updatedAt = formatUpdatedAt(rateFetchedAt);
  const when = updatedAt
    ? copy("settings.appearance.currency.rate_updated", { when: updatedAt })
    : copy("settings.appearance.currency.rate_never");
  return `${source} · ${when}`;
}

function LanguageDropdown({ locale, setLocale }) {
  const options = buildLanguageOptions();
  return (
    <Select
      compactWidth="!w-36"
      value={locale}
      onValueChange={setLocale}
      options={options}
      ariaLabel={copy("settings.appearance.language.label")}
      className="px-2.5 py-1.5 text-xs font-medium"
      leadingIcon={
        <Languages
          className="h-3.5 w-3.5 text-oai-gray-500 dark:text-oai-gray-400"
          aria-hidden
        />
      }
    />
  );
}

function CurrencyDropdown({ currency, setCurrency }) {
  const options = getSupportedCurrencies().map((opt) => ({
    value: opt.code,
    label: copy(opt.labelKey),
  }));
  return (
    <Select
      compactWidth="!w-36"
      value={currency}
      onValueChange={setCurrency}
      options={options}
      ariaLabel={copy("settings.appearance.currency.label")}
      className="px-3 py-1.5 text-xs font-medium"
    />
  );
}

function CurrencyHint({ currency, rate, rateSource, rateFetchedAt }) {
  if (currency === CURRENCY_USD) {
    return <>{copy("settings.appearance.currency.hint")}</>;
  }
  const tooltip = buildSourceTooltip(rateSource, rateFetchedAt);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{`1 USD = ${rate.toFixed(4)} ${currency}`}</span>
      <span
        role="img"
        aria-label={tooltip}
        title={tooltip}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center text-oai-gray-400 hover:text-oai-gray-600 dark:text-oai-gray-500 dark:hover:text-oai-gray-300"
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </span>
    </span>
  );
}

// Keep the existing "theme" link for language and number formats.
const USAGE_VIEW = "usage";
const PALETTE_VIEW = "palette";
const GLASS_VIEW = "glass";
const THEME_VIEW = "theme";
const SIDEBAR_VIEW = "sidebar";
const ALERTS_VIEW = "alerts";
const VIEWS = [PALETTE_VIEW, GLASS_VIEW, USAGE_VIEW, SIDEBAR_VIEW, THEME_VIEW, ALERTS_VIEW];
const VIEW_OPTIONS = [
  { id: PALETTE_VIEW, label: "settings.appearance.view.palette" },
  { id: GLASS_VIEW, label: "settings.appearance.view.glass" },
  { id: USAGE_VIEW, label: "settings.appearance.view.usage" },
  { id: SIDEBAR_VIEW, label: "settings.appearance.view.sidebar" },
  { id: THEME_VIEW, label: "settings.appearance.view.theme" },
  { id: ALERTS_VIEW, label: "settings.appearance.view.alerts" },
];

function CardDensityPicker({ value, onChange }) {
  const label = copy("settings.usage.density");
  const modes = [
    ["standard", copy("settings.usage.standard")],
    ["compact", copy("settings.usage.compact")],
    ["list", copy("settings.usage.list")],
  ];
  return (
    <div className="tt-density-row" data-settings-label={label}>
      <h3 className="text-sm font-medium">{label}</h3>
      <p className="mt-1 text-[13px] leading-5 text-oai-gray-500 dark:text-oai-gray-400">
        {copy("settings.usage.density_hint")}
      </p>
      <div role="group" aria-label={label} className="tt-density-options">
        {modes.map(([mode, name]) => (
          <button key={mode} type="button" aria-pressed={value === mode} onClick={() => onChange(mode)}>
            <span className="tt-density-sketch" data-choice={mode} aria-hidden="true">
              <i /><i /><i /><i />
              {mode === "compact" && <><i /><i /></>}
            </span>
            <span className="flex items-center justify-between gap-1">
              {name}
              {value === mode && <Check size={15} strokeWidth={2.5} className="shrink-0" aria-hidden />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Stable illustrative data, so a new installation has the same useful preview.
const tools = [
  { label: "CLAUDE", usage: 6120000, usd: 18.36, totalPercentValue: 51 },
  { label: "CODEX", usage: 3960000, usd: 7.92, totalPercentValue: 33 },
  { label: "GEMINI", usage: 1920000, usd: 2.88, totalPercentValue: 16 },
];
const identityOptions = [
  { value: "both", label: "settings.cards.both" },
  { value: "logo", label: "settings.cards.logo" },
  { value: "name", label: "settings.cards.name" },
];
const sizeOptions = [
  { value: "auto", label: "settings.cards.auto" },
  { value: "small", label: "settings.cards.small" },
  { value: "large", label: "settings.cards.large" },
];
const metricKeys = [
  ["share", "settings.cards.share"], ["tokens", "settings.cards.tokens"],
  ["cost", "settings.cards.cost"], ["bar", "settings.cards.bar"],
];

function CardControls() {
  const { options, setDensity, setIdentity, setSize, toggle, reset, iconsOnly } = useModelCards();
  const onlyIcons = options.identity === "logo" && !options.share && !options.bar && !options.cost && !options.tokens;
  function field(key, values, value, onChange) {
    return <SettingsRow label={copy(key)}
      control={<SegmentedControl ariaLabel={copy(key)} value={value} onChange={onChange}
        options={values.map((item) => ({ ...item, label: copy(item.label) }))} />} />;
  }
  return (
    <SectionCard title={copy("settings.cards.title")} subtitle={copy("settings.cards.hint")}
      action={<button type="button" className="tt-card-reset tt-focus-ring" onClick={reset}>
        {copy("settings.cards.reset")}
      </button>}>
      <div className="tt-cards-demo" data-model-density={options.density}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <span className="text-xs font-medium">{copy("settings.cards.preview")}</span>
          <button type="button" className="tt-card-action tt-focus-ring" onClick={iconsOnly}
            data-settings-label={copy("settings.cards.iconsOnly")} disabled={onlyIcons}>
            {copy("settings.cards.iconsOnly")}
          </button>
        </div>
        <div className="tt-tool-layout">
          <div className="tt-tool-grid grid min-w-0 gap-3" style={providerCardColumns(tools.length)}>
            {tools.map((provider, index) => <ModelCard key={provider.label} provider={provider} index={index} options={options} />)}
          </div>
        </div>
      </div>
      <CardDensityPicker value={options.density} onChange={setDensity} />
      {field("settings.cards.identity", identityOptions, options.identity, setIdentity)}
      {options.identity !== "name" && field("settings.cards.size", sizeOptions, options.size, setSize)}
      <div className="tt-card-fields">
        {metricKeys.map(([id, key]) => (
          <SettingsRow key={id} label={copy(key)}
            control={<ToggleSwitch ariaLabel={copy(key)} checked={options[id]} onChange={() => toggle(id)} />} />
        ))}
      </div>
    </SectionCard>
  );
}

function UsageAppearance() {
  const { period: overviewPeriod, setOverviewPeriod } = useOverviewPeriodPref();
  const [layout, setLayout] = useUsageLayout();
  return (
    <SectionCard title={copy("settings.usage.layout")}>
      <div className="tt-layout-choices grid grid-cols-2 gap-3 pb-4">
        {["classic", "toolbar"].map(mode => (
          <button
            key={mode}
            type="button"
            className="tt-layout-choice tt-focus-ring"
            aria-pressed={layout === mode}
            onClick={() => setLayout(mode)}
          >
            <span className="tt-layout-sketch" data-choice={mode} aria-hidden="true">
              <i /><i /><i /><i />
            </span>
            <span className="flex items-center justify-between gap-1 text-sm font-semibold">
              {copy(`settings.usage.${mode}`)}
              {layout === mode && <Check size={16} strokeWidth={2.5} className="shrink-0" aria-hidden />}
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-oai-gray-600 dark:text-oai-gray-400">
              {copy(`settings.usage.${mode}_hint`)}
            </span>
          </button>
        ))}
      </div>
      <SettingsRow
        label={copy("settings.appearance.overview_period.label")}
        hint={copy("settings.appearance.overview_period.hint")}
        control={
          <SegmentedControl
            ariaLabel={copy("settings.appearance.overview_period.label")}
            options={buildOverviewPeriodOptions()}
            value={overviewPeriod}
            onChange={setOverviewPeriod}
          />
        }
      />
    </SectionCard>
  );
}

export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLocale();
  const { currency, rate, rateSource, rateFetchedAt, setCurrency } = useCurrency();
  const {
    mode: tokenFormatMode,
    setMode: setTokenFormatMode,
    unitSystem: tokenUnitSystem,
    setUnitSystem: setTokenUnitSystem,
    grouping: tokenGrouping,
    setGrouping: setTokenGrouping,
  } = useTokenFormat();
  const sidebar = useSidebarVisible();
  const { available: nativeAvailable, settings: nativeSettings, setSetting: setNativeSetting } = useNativeSettings();
  // The Windows app has neither effect, and a browser has no app to show them.
  const showAlerts =
    nativeAvailable && !isNativeWindowsApp() && nativeSettings?.platform !== "windows";
  const views = useMemo(() => (showAlerts ? VIEWS : VIEWS.slice(0, -1)), [showAlerts]);
  const { view, selectView } = useSectionView(views);
  const toastOnReset = nativeSettings?.toastOnReset !== false;
  const confettiOnReset = nativeSettings?.confettiOnReset !== false;

  return (
    <div className="space-y-4">
      <SectionTabs
        ariaLabel="settings.appearance.view.label"
        options={VIEW_OPTIONS.filter((option) => views.includes(option.id))}
        value={view}
        onChange={selectView}
      />
      {view === PALETTE_VIEW && (
        <ThemePalette
          modeControl={
            <SegmentedControl ariaLabel={copy("settings.appearance.theme.label")}
              options={buildThemeOptions()} value={theme} onChange={setTheme} />
          }
        />
      )}
      {view === GLASS_VIEW && <GlassSettingsPage />}
      {view === USAGE_VIEW && <><CardControls /><UsageAppearance /></>}
      {view === THEME_VIEW && (
        <>
          <SectionCard title={copy("settings.appearance.display")}>
            <SettingsRow
              label={copy("settings.appearance.language.label")}
              hint={copy("settings.appearance.language.hint")}
              control={<LanguageDropdown locale={locale} setLocale={setLocale} />}
            />
            <SettingsRow
              label={copy("settings.appearance.currency.label")}
              hint={
                <CurrencyHint
                  currency={currency}
                  rate={rate}
                  rateSource={rateSource}
                  rateFetchedAt={rateFetchedAt}
                />
              }
              control={<CurrencyDropdown currency={currency} setCurrency={setCurrency} />}
            />
          </SectionCard>
          <SectionCard title={copy("settings.appearance.numbers")} action={
            <output aria-label={copy("settings.appearance.preview")}
              className="tt-number-sample inline-flex flex-wrap items-center gap-2 rounded-lg px-3 py-1.5 text-xs tabular-nums">
              <span>{copy("settings.appearance.preview")}</span>
              <strong className="font-mono text-sm font-semibold">
                {formatTokenTooltip(12345678, { mode: tokenFormatMode, unitSystem: tokenUnitSystem, grouping: tokenGrouping })}
              </strong>
            </output>
          }>
            <SettingsRow
              label={copy("settings.appearance.token_format.label")}
              hint={copy("settings.appearance.token_format.hint")}
              control={
                <SegmentedControl
                  ariaLabel={copy("settings.appearance.token_format.label")}
                  options={[
                    {
                      value: TOKEN_FORMAT_MODES.COMPACT,
                      label: copy("settings.appearance.token_format.compact"),
                    },
                    {
                      value: TOKEN_FORMAT_MODES.FULL,
                      label: copy("settings.appearance.token_format.full"),
                    },
                  ]}
                  value={tokenFormatMode}
                  onChange={setTokenFormatMode}
                />
              }
            />
            <SettingsRow
              label={copy("settings.appearance.token_unit.label")}
              hint={copy("settings.appearance.token_unit.hint")}
              control={
                <SegmentedControl
                  ariaLabel={copy("settings.appearance.token_unit.label")}
                  disabled={tokenFormatMode !== TOKEN_FORMAT_MODES.COMPACT}
                  options={[
                    {
                      value: TOKEN_UNIT_SYSTEMS.ENGLISH,
                      label: copy("settings.appearance.token_unit.english"),
                    },
                    {
                      value: TOKEN_UNIT_SYSTEMS.CHINESE,
                      label: copy("settings.appearance.token_unit.chinese"),
                    },
                  ]}
                  value={tokenUnitSystem}
                  onChange={setTokenUnitSystem}
                />
              }
            />
            <SettingsRow
              label={copy("settings.appearance.token_grouping.label")}
              hint={copy("settings.appearance.token_grouping.hint")}
              control={
                <SegmentedControl
                  ariaLabel={copy("settings.appearance.token_grouping.label")}
                  options={[
                    {
                      value: TOKEN_GROUPINGS.THOUSAND,
                      label: copy("settings.appearance.token_grouping.thousand"),
                    },
                    {
                      value: TOKEN_GROUPINGS.WAN,
                      label: copy("settings.appearance.token_grouping.wan"),
                    },
                  ]}
                  value={tokenGrouping}
                  onChange={setTokenGrouping}
                />
              }
            />
          </SectionCard>
        </>
      )}
      {view === SIDEBAR_VIEW && (
        <>
          <SectionCard title={copy("settings.appearance.view.sidebar")}>
            <SettingsRow
              label={copy("settings.appearance.sidebar.label")}
              hint={copy("settings.appearance.sidebar.hint")}
              control={
                <ToggleSwitch
                  checked={sidebar.visible}
                  // The switch hands over its click event; the sidebar wants a value.
                  onChange={() => sidebar.setVisible(!sidebar.visible)}
                  ariaLabel={copy("settings.appearance.sidebar.label")}
                />
              }
            />
            <SidebarLayoutRow />
          </SectionCard>
          <SectionCard
            title={copy("settings.appearance.sidebar.items")}
            subtitle={copy("settings.appearance.sidebar.itemsHint")}
          >
            <SidebarNavManager />
          </SectionCard>
        </>
      )}
      {view === ALERTS_VIEW && (
        <SectionCard title={copy("settings.appearance.view.alerts")}>
          <SettingsRow
            label={copy("settings.menubar.toastOnReset")}
            hint={copy("settings.menubar.toastOnResetHint")}
            control={
              <ToggleSwitch
                checked={toastOnReset}
                onChange={() => setNativeSetting("toastOnReset", !toastOnReset)}
                ariaLabel={copy("settings.menubar.toastOnReset")}
              />
            }
          />
          <SettingsRow
            label={copy("settings.menubar.confettiOnReset")}
            hint={copy("settings.menubar.confettiOnResetHint")}
            control={
              <ToggleSwitch
                checked={confettiOnReset}
                onChange={() => setNativeSetting("confettiOnReset", !confettiOnReset)}
                ariaLabel={copy("settings.menubar.confettiOnReset")}
              />
            }
          />
        </SectionCard>
      )}
    </div>
  );
}
