// This fork: the theme the page wears, in the tt-theme/v1 format. The choice
// is kept in this browser's storage, so it holds for the site or for the app
// on this machine, and follows into other windows that are open. A theme is
// written into one style element as the variables the rest of the interface
// reads, on the first render, so the page never shows one look and then
// another. Without a theme nothing is written and the interface is what its
// style sheets say.
//
// The look — the glass, the corners and the backdrop — is worn with a theme,
// and can be changed under the default look too, so what was changed is kept
// in a key of its own and written into a second style element.
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { BUILT_IN_THEMES, builtInTheme } from "../../content/themes/built-ins.js";
import { windowsPackSettings } from "../../components/widgets/widget-data.js";
import { isNativeEmbed, isNativeWindowsApp, setNativePetSetting, setNativeSetting } from "../../lib/native-bridge";
import { isTheme, parseThemeText, serializeTheme } from "../../lib/theme/schema";
import { useThemeUnlock } from "../../hooks/use-theme-unlock.js";
import { useMaterialDesktop } from "../../hooks/use-interface-style.js";
import { unlockOf } from "../theme/unlock.js";
import { LOOK_STORAGE_KEY, lookCss, lookOf, mergeLook, parseLookValue, wornTheme } from "../../lib/theme/look";
import { DEFAULT_LAYOUT, DEFAULT_WIDGET, DEFAULT_PET, parseLayout, parsePack, parseWidget, parsePet } from "../../lib/theme/pack";
import { DEFAULT_MENUBAR, nativeMenuSettings, parseMenuBar } from "../../lib/theme/chrome";
import "./pack-layout.css";
import { themeCss } from "../../lib/theme/tokens";

export const THEME_STORAGE_KEY = "tokentracker-theme-schema.v1";
export const MODULE_STORAGE_KEY = "tokentracker-theme-modules.v1";

function readModules() {
  let raw;
  try { raw = JSON.parse(window.localStorage.getItem(MODULE_STORAGE_KEY)); } catch { /* defaults */ }
  return {
    layout: parseLayout(raw?.layout) ?? DEFAULT_LAYOUT,
    widget: parseWidget(raw?.widget) ?? DEFAULT_WIDGET,
    pet: parsePet(raw?.pet) ?? DEFAULT_PET,
    menubar: parseMenuBar(raw?.menubar) ?? DEFAULT_MENUBAR,
  };
}

function saveModules(modules) {
  try { window.localStorage.setItem(MODULE_STORAGE_KEY, JSON.stringify(modules)); } catch { /* this window only */ }
}

const THEME_STYLE_ID = "tt-theme";
const LOOK_STYLE_ID = "tt-look";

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

/** What was changed of the look, or null while it is the theme's own. */
function readKeptLook() {
  try {
    const text = window.localStorage.getItem(LOOK_STORAGE_KEY);
    // What is kept and cannot be read is dropped: a look half read is worse than the theme's own.
    return text ? parseLookValue(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

function storeLook(look) {
  try {
    if (look) window.localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify(look));
    else window.localStorage.removeItem(LOOK_STORAGE_KEY);
  } catch {
    // The current window wears the look all the same.
  }
}

function readDark() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

/** What the page wears now. `theme` is null for the default look; `look` is what is worn with it. */
export function useThemeSchema() {
  return useContext(ThemeContext);
}

// Behind the page, for the glass to show: an aurora drawn in the theme's own
// colours, or a picture the theme carries.
function Backdrop({ kind, image }) {
  if (kind === "aurora") return <div data-tt-aurora aria-hidden="true" />;
  if (kind === "image" && image) {
    return (
      <div data-tt-backdrop-image aria-hidden="true">
        <img src={image} alt="" draggable={false} />
      </div>
    );
  }
  return null;
}

export function ThemeSchemaProvider({ children }) {
  const [modules, setModules] = useState(readModules);
  const { layout } = modules;
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.ttFont = layout.font;
    root.dataset.ttCards = layout.cards;
    root.dataset.ttEdge = layout.edge ?? "plain";
    if (layout.scale !== 100) {
      root.dataset.ttScale = String(layout.scale);
      root.style.setProperty("--tt-type-scale", layout.scale + "%");
    }
    return () => {
      delete root.dataset.ttFont;
      delete root.dataset.ttCards;
      delete root.dataset.ttEdge;
      delete root.dataset.ttScale;
      root.style.removeProperty("--tt-type-scale");
    };
  }, [layout]);
  const [kept, setThemeState] = useState(readTheme);
  const [keptLook, setKeptLook] = useState(readKeptLook);
  // This fork: a theme that comes with the app may ask for a badge, and is
  // worn only while the account holds it. While the badges are being brought
  // it stays on, so one that is earned does not flash off and on at every
  // opening; once they are brought and do not open it, the page goes back to
  // the default look, and the theme stays where it is kept.
  const gate = useThemeUnlock(BUILT_IN_THEMES);
  const themeIsOpen = gate.open;
  const theme = Boolean(kept) && gate.settled && !themeIsOpen(kept) ? null : kept;
  const [dark, setDark] = useState(readDark);
  const css = useMemo(() => (theme ? themeCss(theme) : ""), [theme]);
  const look = useMemo(() => keptLook ?? lookOf(theme), [keptLook, theme]);
  const material = useMaterialDesktop();
  const lookStyle = useMemo(() => lookCss(look), [look]);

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

  // The root says what is worn, for the style sheets that draw the glass and
  // the backdrop; before the first paint, so the page never shows one and then the other.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.ttStyle = material ? "material" : "standard";
    root.dataset.ttSurfaces = look.glass.surfaces ? "on" : "off";
    root.dataset.ttBackdrop = look.backdrop.kind;
    return () => {
      delete root.dataset.ttStyle;
      delete root.dataset.ttSurfaces;
      delete root.dataset.ttBackdrop;
    };
  }, [material, look.glass.surfaces, look.backdrop.kind]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== LOOK_STORAGE_KEY && event.key !== MODULE_STORAGE_KEY && event.key !== null) return;
      setThemeState(readTheme());
      setKeptLook(readKeptLook());
      setModules(readModules());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // A theme is checked again on its way in, wherever it comes from — and one
  // of the app's own that asks for a badge is refused until it is held.
  const setTheme = useCallback((next, { keepLook = false } = {}) => {
    if (!isTheme(next) || !themeIsOpen(next)) return false;
    setThemeState(next);
    storeTheme(next);
    // A theme brings its own look; what was changed on the one before goes with
    // that one — unless the look is being kept, as when only the colours change.
    // A built-in theme may be using its implicit look (no separate saved
    // override). Freeze that exact look before changing the palette.
    const retained = keepLook ? look : null;
    setKeptLook(retained);
    storeLook(retained);
    return true;
  }, [look, themeIsOpen]);

  /** Some of the look changed, under the theme worn or under the default look. */
  const setLook = useCallback((patch) => {
    const next = mergeLook(look, patch);
    setKeptLook(next);
    storeLook(next);
  }, [look]);

  const resetTheme = useCallback(({ keepLook = false } = {}) => {
    const retained = keepLook ? look : null;
    if (!keepLook) {
      const next = { ...modules, layout: DEFAULT_LAYOUT };
      setModules(next);
      saveModules(next);
    }
    setThemeState(null);
    storeTheme(null);
    setKeptLook(retained);
    storeLook(retained);
  }, [look, modules]);

  // Validate all sections and the badge gate before changing any window.
  // Only an explicit application sends commands, never mounting or browsing.
  const applyPack = useCallback((input) => {
    const pack = parsePack(input);
    if (!pack) return false;
    const next = { ...modules };
    const part = pack.dashboard;
    if (part) {
      if (part.theme) {
        if (!setTheme(part.theme)) return false;
      } else {
        setThemeState(null);
        storeTheme(null);
        setKeptLook(part.look);
        storeLook(part.look);
      }
      next.layout = parseLayout(part);
    }
    if (pack.widget) {
      next.widget = pack.widget;
      const { accent, bar, showReset } = pack.widget;
      if (!isNativeWindowsApp()) setNativeSetting("widgetTheme", JSON.stringify({ accent, bar, showReset }));
    }
    if (pack.menubar) {
      next.menubar = pack.menubar;
      if (isNativeEmbed()) {
        for (const [key,value] of nativeMenuSettings(pack.menubar)) setNativeSetting(key, value);
      }
    }
    if (isNativeWindowsApp()) {
      for (const [key, value] of windowsPackSettings(pack)) setNativeSetting(key, value);
    }
    if (pack.pet) {
      next.pet = pack.pet;
      for (const key of ["character", "size", "botColor"]) setNativePetSetting(key, pack.pet[key]);
    }
    setModules(next);
    saveModules(next);
    return true;
  }, [modules, setTheme]);

  /** Text that should hold a theme — a paste, a file. It is applied only when it does; a theme kept shut says what opens it. */
  const applyThemeText = useCallback((text) => {
    const { theme: next, problems } = parseThemeText(text);
    if (next && !themeIsOpen(next)) return { theme: null, problems: [{ path: "unlock", reason: "locked", ask: unlockOf(next) }] };
    if (next && setTheme(next)) return { theme: next, problems: [] };
    return { theme: null, problems };
  }, [setTheme, themeIsOpen]);

  // The macOS window's own tint follows the transparency of the glass. (The
  // Windows host reads the look's variables instead, from the page.)
  const transparency = look.glass.transparency;
  useEffect(() => {
    if (isNativeEmbed()) setNativeSetting("glassTransparency", transparency);
  }, [transparency]);

  const mode = dark ? "dark" : "light";
  const duneGlass = look.backdrop.kind === "dunes" && look.glass.surfaces;
  // Canvas switches cannot inherit the shell's CSS accent.
  const accent = theme?.colors[mode].accent ?? (duneGlass ? builtInTheme("amber")?.colors[mode].accent : null);
  // A theme as it is worn, with the look: what is given out.
  const worn = useMemo(() => (theme ? wornTheme(theme, look) : null), [look, theme]);
  const value = useMemo(
    () => ({ theme, mode, accent, look, worn, modules, applyPack, setTheme, setLook, resetTheme, applyThemeText }),
    [accent, applyPack, applyThemeText, modules, look, mode, resetTheme, setLook, setTheme, theme, worn],
  );

  return (
    <ThemeContext.Provider value={value}>
      <Backdrop kind={look.backdrop.kind} image={look.backdrop.image} />
      {children}
      {css ? <style id={THEME_STYLE_ID} data-tt-theme={theme ? theme.id : undefined}>{css}</style> : null}
      <style id={LOOK_STYLE_ID}>{lookStyle}</style>
    </ThemeContext.Provider>
  );
}
