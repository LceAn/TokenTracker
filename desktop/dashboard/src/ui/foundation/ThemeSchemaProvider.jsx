// This fork: the theme the page wears, in the tt-theme/v1 format. The choice
// is kept in this browser's storage, so it holds for the site or for the app
// on this machine, and follows into other windows that are open. A theme is
// written into one style element as the variables the rest of the interface
// reads, on the first render, so the page never shows one look and then
// another. Without a theme nothing is written and the interface is what its
// style sheets say.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isTheme, parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { themeCss } from "../../lib/theme/tokens";

export const THEME_STORAGE_KEY = "tokentracker-theme-schema.v1";
const THEME_STYLE_ID = "tt-theme";

const ThemeContext = createContext(null);

function readTheme() {
  try {
    const text = window.localStorage.getItem(THEME_STORAGE_KEY);
    // What is stored and cannot be read as a theme is left where it is: a
    // later version may know it. Until then the page wears the default.
    return text ? parseThemeText(text).theme : null;
  } catch {
    return null;
  }
}

function storeTheme(theme) {
  try {
    if (theme) window.localStorage.setItem(THEME_STORAGE_KEY, serializeTheme(theme));
    else window.localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // The current window keeps the theme all the same.
  }
}

function readDark() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

/** What the page wears now. `theme` is null for the default look. */
export function useThemeSchema() {
  return useContext(ThemeContext);
}

export function ThemeSchemaProvider({ children }) {
  const [theme, setThemeState] = useState(readTheme);
  const [dark, setDark] = useState(readDark);
  const css = useMemo(() => (theme ? themeCss(theme) : ""), [theme]);

  // The dark half of a theme is read by the root's own class, the one the
  // appearance sets; it is watched rather than passed down, so the provider
  // need not know who changes it.
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return undefined;
    const root = document.documentElement;
    const observer = new MutationObserver(() => setDark(readDark()));
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme.id;
    else delete document.documentElement.dataset.theme;
  }, [theme]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      setThemeState(readTheme());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // A theme is checked again on its way in, wherever it comes from.
  const setTheme = useCallback((next) => {
    if (!isTheme(next)) return false;
    setThemeState(next);
    storeTheme(next);
    return true;
  }, []);

  const resetTheme = useCallback(() => {
    setThemeState(null);
    storeTheme(null);
  }, []);

  /** Text that should hold a theme — a paste, a file. It is applied only when it does. */
  const applyThemeText = useCallback((text) => {
    const { theme: next, problems } = parseThemeText(text);
    if (next && setTheme(next)) return { theme: next, problems: [] };
    return { theme: null, problems };
  }, [setTheme]);

  const mode = dark ? "dark" : "light";
  // The accent of the mode in use, as the theme writes it; null by default.
  const accent = theme ? theme.colors[mode].accent : null;
  const value = useMemo(
    () => ({ theme, mode, accent, setTheme, resetTheme, applyThemeText }),
    [accent, mode, theme, setTheme, resetTheme, applyThemeText],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {css ? <style id={THEME_STYLE_ID} data-tt-theme={theme ? theme.id : undefined}>{css}</style> : null}
    </ThemeContext.Provider>
  );
}
