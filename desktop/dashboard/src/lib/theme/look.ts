// From a theme's glass, corners and backdrop to what the page wears besides
// its colours. The look is kept apart from the theme in the browser's storage,
// so it can be changed while the default look is worn; a theme brings its own
// when it is chosen, and takes the look with it when it is given out. Pure
// functions.

import {
  DEFAULT_BACKDROP,
  DEFAULT_GLASS,
  DEFAULT_SHAPE,
  parseLook,
  type Theme,
  type ThemeBackdrop,
  type ThemeGlass,
  type ThemeLook,
  type ThemeShape,
} from "./schema";

export const LOOK_STORAGE_KEY = "tokentracker-theme-look.v1";

/** The look of the default look: what the page wears before anything is chosen. */
export const DEFAULT_LOOK: ThemeLook = Object.freeze({
  glass: DEFAULT_GLASS,
  shape: DEFAULT_SHAPE,
  // Explicitly saved looks and imported themes keep their original backdrop.
  backdrop: Object.freeze({ ...DEFAULT_BACKDROP, kind: "dunes" as const }),
});

/** The look a theme brings, each field it leaves out at its default. */
export function lookOf(theme: Theme | null): ThemeLook {
  if (!theme) return DEFAULT_LOOK;
  return {
    glass: { ...DEFAULT_GLASS, ...theme.glass },
    shape: { ...DEFAULT_SHAPE, ...theme.shape },
    backdrop: { ...DEFAULT_BACKDROP, ...theme.backdrop },
  };
}

/** What was kept of a look, read back; null for what is not one. */
export function parseLookValue(value: unknown): ThemeLook | null {
  return parseLook(value);
}

export type LookPatch = {
  glass?: Partial<ThemeGlass>;
  shape?: Partial<ThemeShape>;
  backdrop?: Partial<ThemeBackdrop>;
};

/** The look with some of it changed: each section as it was, under what the patch says of it. */
export function mergeLook(look: ThemeLook, patch: LookPatch): ThemeLook {
  return {
    glass: { ...look.glass, ...patch.glass },
    shape: { ...look.shape, ...patch.shape },
    backdrop: { ...look.backdrop, ...patch.backdrop },
  };
}

/** The theme as it is worn: its colours, with the look it is worn with. */
export function wornTheme(theme: Theme, look: ThemeLook): Theme {
  return { ...theme, glass: { ...look.glass }, shape: { ...look.shape }, backdrop: { ...look.backdrop } };
}

// The liquid strength moves four of the glass kit's settings together: the
// bend at the rim, the rim light, the light on the glass, and the colour split.
const LIQUID_FIELDS = ["refraction", "rim", "light"] as const;

/** How strong the liquid of the controls is, 0 to 2, read from the look. */
export function liquidOf(look: ThemeLook): number {
  return look.glass.refraction;
}

/** The look with the liquid strength of the controls set. */
export function withLiquid(look: ThemeLook, strength: number): ThemeLook {
  const step = Math.min(2, Math.max(0, strength));
  return mergeLook(look, {
    glass: {
      refraction: step,
      rim: step,
      light: step,
      dispersion: round(step * DEFAULT_GLASS.dispersion),
    },
  });
}

/**
 * What the glass controls take from the look, as the kit reads it on every
 * frame. Nothing while the liquid is the default one, so the kit's own
 * settings hold there, as they did before there were themes.
 */
export function opticsOf(look: ThemeLook): { refraction: number; dispersion: number; rim: number; light: number } | null {
  const { refraction, dispersion, rim, light } = look.glass;
  const unchanged = LIQUID_FIELDS.every((field) => look.glass[field] === DEFAULT_GLASS[field]) && dispersion === DEFAULT_GLASS.dispersion;
  if (unchanged) return null;
  return { refraction, dispersion, rim, light };
}

const round = (value: number) => Math.round(value * 10000) / 10000;

/**
 * The look as the variables the style sheets read. Those of the window are
 * what its own frost takes: the Windows host's tint and blur, which were fixed
 * before there were themes, are the same at the default transparency (0.35),
 * blur (18) and saturation (1.3) as they were then.
 */
export function lookVariables(look: ThemeLook): Record<string, string> {
  const { glass, shape } = look;
  return {
    "--tt-glass-alpha": String(round(glass.transparency)),
    "--tt-glass-blur": `${round(glass.blur)}px`,
    "--tt-glass-sat": String(round(glass.saturation)),
    "--tt-glass-rim": String(round(glass.rim)),
    "--tt-glass-light": String(round(glass.light)),
    "--tt-radius": String(round(shape.radius)),
    // The window's tint: 0.72 in dark and 0.55 in light at the default, as the
    // Windows host painted them, and never quite clear: the sidebar's words sit
    // on it alone.
    "--tt-window-tint-dark": String(round(Math.max(0.2, 1 - glass.transparency * (0.28 / 0.35)))),
    "--tt-window-tint-light": String(round(Math.max(0.1, 1 - glass.transparency * (0.45 / 0.35)))),
    "--tt-window-blur": `${round(glass.blur * (28 / 18))}px`,
    "--tt-window-sat": `${round(glass.saturation * (135 / 1.3))}%`,
    // The corners the style sheet names, as the theme's radius has them.
    "--radius-sm": "calc(4px * var(--tt-radius))",
    "--radius-md": "calc(8px * var(--tt-radius))",
    "--radius-lg": "calc(12px * var(--tt-radius))",
    "--radius-xl": "calc(16px * var(--tt-radius))",
  };
}

function block(selector: string, vars: Record<string, string>): string {
  const lines = Object.entries(vars).map(([name, value]) => `  ${name}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}\n`;
}

/**
 * The look as a style sheet, on the root. It is written on its own, without a
 * theme's colours, so it holds for the default look too.
 */
export function lookCss(look: ThemeLook): string {
  return block("html:root", lookVariables(look));
}
