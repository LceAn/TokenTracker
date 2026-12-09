import React, { createContext, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isCopyLocaleLoaded, loadCopyLocale, setCopyLocale } from "../../lib/copy";
import {
  EN_LOCALE,
  getInitialLocalePreference,
  normalizeLocalePreference,
  persistLocalePreference,
  resolvePreferredLocale,
  SYSTEM_LOCALE,
} from "../../lib/locale";
import { isNativeEmbed, setNativeSetting } from "../../lib/native-bridge.js";

export const LocaleContext = createContext(null);

function getInitialResolvedLocale() {
  const resolved = resolvePreferredLocale(getInitialLocalePreference());
  // Four languages are chunks outside the entry (lib/copy), and one of them
  // cannot be rendered in before its catalog is in memory. main.jsx waits for
  // the page's language, so only another entry can start here: the page then
  // opens in English and switches when the catalog has arrived, the same way
  // it switches for a language picked later.
  return isCopyLocaleLoaded(resolved) ? resolved : EN_LOCALE;
}

function applyDocumentLanguage(locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
}

function syncResolvedLocale(locale, setResolvedLocale) {
  setCopyLocale(locale);
  setResolvedLocale((prev) => (prev === locale ? prev : locale));
}

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(getInitialLocalePreference);
  const [resolvedLocale, setResolvedLocale] = useState(getInitialResolvedLocale);
  // Which language change is the latest one; a catalog that arrives late must
  // not apply over a choice made after it was asked for.
  const switchId = useRef(0);

  const switchTo = useCallback((next) => {
    switchId.current += 1;
    const id = switchId.current;
    if (isCopyLocaleLoaded(next)) {
      syncResolvedLocale(next, setResolvedLocale);
      return;
    }
    // Four languages are not part of the entry chunk (lib/copy). The page keeps
    // its current language until the new one is in memory, then changes in one
    // step; nothing passes through English on the way.
    loadCopyLocale(next).then(() => {
      if (switchId.current !== id) return;
      syncResolvedLocale(next, setResolvedLocale);
    });
  }, []);

  useLayoutEffect(() => {
    applyDocumentLanguage(resolvedLocale);
  }, [resolvedLocale]);

  useLayoutEffect(() => {
    // Opened in a language whose catalog is still on its way (see
    // getInitialResolvedLocale): ask for it now. The first render only; a
    // language picked later goes through setLocale, and that asks by itself.
    const wanted = resolvePreferredLocale(locale);
    if (wanted !== resolvedLocale) switchTo(wanted);
  }, []);

  useLayoutEffect(() => {
    if (!isNativeEmbed()) return;
    setNativeSetting("locale", locale);
  }, [locale]);

  useLayoutEffect(() => {
    if (locale !== SYSTEM_LOCALE || typeof window === "undefined") return undefined;
    const handleChange = () => switchTo(resolvePreferredLocale(SYSTEM_LOCALE));
    window.addEventListener("languagechange", handleChange);
    return () => window.removeEventListener("languagechange", handleChange);
  }, [locale, switchTo]);

  const setLocale = useCallback((value) => {
    const next = normalizeLocalePreference(value);
    switchTo(resolvePreferredLocale(next));
    setLocaleState(next);
    persistLocalePreference(next);
    if (isNativeEmbed()) {
      setNativeSetting("locale", next);
    }
  }, [switchTo]);

  const contextValue = useMemo(
    () => ({ locale, setLocale, resolvedLocale }),
    [locale, resolvedLocale, setLocale],
  );

  return <LocaleContext.Provider value={contextValue}>{children}</LocaleContext.Provider>;
}
