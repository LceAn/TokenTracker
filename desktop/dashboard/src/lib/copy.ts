import copyRegistry from "virtual:tokentracker-copy-registry";
import zhCore from "../content/i18n/zh/core.json";
import zhDashboard from "../content/i18n/zh/dashboard.json";
import zhMarketing from "../content/i18n/zh/marketing.json";
import {
  DE_LOCALE,
  EN_LOCALE,
  FR_LOCALE,
  getInitialLocalePreference,
  normalizeResolvedLocale,
  resolvePreferredLocale,
  JA_LOCALE,
  KO_LOCALE,
  ZH_CN_LOCALE,
  ZH_TW_LOCALE,
} from "./locale";

type AnyRecord = Record<string, any>;
type TranslationRegistry = Record<string, string>;

// English (the registry above) and Simplified Chinese are part of the entry
// chunk: they are what this fork's pages are read in. The other five languages
// are about 750 KB of catalog that every start would otherwise download, parse
// and keep in memory for a language the reader may never pick, so each is a
// chunk of its own (./copy-catalogs), fetched the moment it becomes the page's
// language. copy() stays synchronous: a language counts as present once its
// catalog is in memory, and answers in English until then.
const registries: Record<string, TranslationRegistry> = {
  [ZH_CN_LOCALE]: {
    ...zhCore,
    ...zhDashboard,
    ...zhMarketing,
  },
};

const catalogLoaders: Record<string, () => Promise<{ default: TranslationRegistry }>> = {
  [ZH_TW_LOCALE]: () => import("./copy-catalogs/zh-TW.js"),
  [JA_LOCALE]: () => import("./copy-catalogs/ja.js"),
  [KO_LOCALE]: () => import("./copy-catalogs/ko.js"),
  [DE_LOCALE]: () => import("./copy-catalogs/de.js"),
  [FR_LOCALE]: () => import("./copy-catalogs/fr.js"),
};

const catalogLoads = new Map<string, Promise<void>>();

let currentLocale = resolvePreferredLocale(getInitialLocalePreference());

export function isCopyLocaleLoaded(locale: any): boolean {
  const normalized = normalizeResolvedLocale(locale);
  return normalized === EN_LOCALE || Object.hasOwn(registries, normalized);
}

/**
 * Makes sure a language's catalog is in memory. Settles at once for English,
 * Simplified Chinese and a language already fetched. A catalog that could not
 * be loaded is asked for again by the next call; until it arrives the page
 * stays in English.
 */
export function loadCopyLocale(locale: any): Promise<void> {
  const normalized = normalizeResolvedLocale(locale);
  if (isCopyLocaleLoaded(normalized)) return Promise.resolve();
  const pending = catalogLoads.get(normalized);
  if (pending) return pending;
  const loader = catalogLoaders[normalized];
  if (!loader) return Promise.resolve();
  const load = loader()
    .then((module) => {
      registries[normalized] = module.default;
    })
    .catch(() => {
      /* English is the fallback; the next call asks again */
    })
    .finally(() => {
      catalogLoads.delete(normalized);
    });
  catalogLoads.set(normalized, load);
  return load;
}

function getLocaleRegistry() {
  return registries[currentLocale] || ({} as TranslationRegistry);
}

function getTranslatedText(key: any) {
  const value = getLocaleRegistry()[String(key)];
  return typeof value === "string" && value.trim() ? value : null;
}

function interpolate(text: any, params?: AnyRecord) {
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match: string, key: string) => {
    if (params[key] == null) return match;
    return String(params[key]);
  });
}

function normalizeText(text: any) {
  return String(text).replace(/\\n/g, "\n");
}

export function setCopyLocale(locale: any) {
  currentLocale = normalizeResolvedLocale(locale);
  loadCopyLocale(currentLocale);
}

// The resolved locale that copy() is currently translating into. Mirrors the
// same module-level state copy() reads, so components can localize non-string
// output (e.g. date-fns formatting) without depending on LocaleProvider context.
export function getCopyLocale() {
  return currentLocale;
}

export function copy(key: any, params?: AnyRecord) {
  const normalizedKey = String(key);
  const baseText = Object.hasOwn(copyRegistry, normalizedKey)
    ? copyRegistry[normalizedKey]
    : undefined;
  if (typeof baseText !== "string" && import.meta?.env?.DEV) {
    console.warn(`Missing copy key: ${normalizedKey}`);
  }
  const text = getTranslatedText(normalizedKey) || baseText || normalizedKey;
  return interpolate(normalizeText(text), params);
}

// The page's language is known before anything renders; a language that is not
// part of the entry starts loading now, so main.jsx is not what asks for it.
loadCopyLocale(currentLocale);
