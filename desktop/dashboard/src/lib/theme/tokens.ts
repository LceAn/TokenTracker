// From a theme to what the page wears: the two scales a theme's six colours
// grow into, for light and for dark, and the style sheet that hands them to
// the rest of the interface. Pure functions.

import { clamp, neutralHue, oklchToHex, parseHex, srgbToOklch, toHex, type Oklch, type Rgb } from "./color";
import type { Theme, ThemeColorKey, ThemeColors, ThemeModeName } from "./schema";
// Colours as data, beside the themes' own files.
import accents from "../../content/themes/accents.json";
import defaultPreview from "../../content/themes/default-preview.json";

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof STEPS)[number];
export type Scale = Record<Step, string>;

export type ModeTokens = {
  /** The accent, grown lighter one way and darker the other. */
  brand: Scale;
  /** The greys between the page and its words. */
  gray: Scale;
  /**
   * Near-black and near-white as the interface's own two colours name them,
   * and the same way round in either mode: the classes are written as
   * "black in light, white in dark", so white has to stay light on a dark page.
   */
  black: string;
  white: string;
  /** The colour of the words in this mode, and of the page behind them: what the style sheet's own two names mean, which swap in dark. */
  ink: string;
  page: string;
  /** Plain white as the rest of the interface names it: the surface in light, and white in dark, so that words meant to sit on a coloured button stay light. */
  plainWhite: string;
};

export type ThemeTokens = Record<ThemeModeName, ModeTokens>;

// The lightness of each grey, from the lightest: the shape of the scale the
// interface was drawn with, which the classes that name a step expect.
const NEUTRAL_LIGHTNESS: Record<Step, number> = {
  50: 0.985, 100: 0.962, 200: 0.918, 300: 0.872, 400: 0.705, 500: 0.553,
  600: 0.452, 700: 0.371, 800: 0.269, 900: 0.216, 950: 0.148,
};
// How much of the background's own tint each grey takes.
const NEUTRAL_CHROMA: Record<Step, number> = {
  50: 0.5, 100: 0.65, 200: 0.8, 300: 0.9, 400: 1, 500: 1, 600: 0.95, 700: 0.85, 800: 0.7, 900: 0.6, 950: 0.5,
};
// The accent sits at 600 in both modes, where a button takes it, and the
// other steps are so much lighter or darker than it. The scale keeps one shape
// in dark as in light: the classes that want a brighter accent on a dark page
// name a higher step themselves.
const BRAND_ANCHOR: Step = 600;
// The lightness a button needs: dark enough for white words on it, and enough
// of it to stand out. An accent outside this window keeps its hue and how
// saturated it is, and takes this lightness.
const BRAND_ANCHOR_LIGHTNESS: [number, number] = [0.45, 0.67];
const BRAND_LIGHTNESS: Record<Step, number> = {
  50: 0.40, 100: 0.32, 200: 0.24, 300: 0.16, 400: 0.08, 500: 0.035, 600: 0, 700: -0.06, 800: -0.12, 900: -0.18, 950: -0.25,
};
const BRAND_CHROMA: Record<Step, number> = {
  50: 0.25, 100: 0.5, 200: 0.75, 300: 0.9, 400: 1, 500: 1, 600: 1, 700: 0.95, 800: 0.85, 900: 0.7, 950: 0.55,
};

const MIN_STEP = 0.008;

/**
 * Still one step at a time, lightest to darkest. Where a later step has come
 * too close to the one before it, the steps before are moved lighter, not the
 * later one darker: a colour the theme put somewhere stays where it was put.
 */
function descending(values: number[]): number[] {
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] <= values[index - 1] - MIN_STEP) continue;
    for (let before = index - 1; before >= 0; before -= 1) {
      values[before] = Math.max(values[before], values[before + 1] + MIN_STEP);
    }
  }
  return values;
}

/** The lightness of each step of a grey scale, with the theme's colours set where the interface reads them: four places in light, four in dark. */
function neutralLightness(mode: ThemeModeName, colours: ThemeColors): number[] {
  const l = (key: ThemeColorKey) => srgbToOklch(parseHex(colours[key]) as Rgb).l;
  const at: Partial<Record<Step, number>> = mode === "light"
    ? {
      50: clamp(l("bg"), 0.94, 0.995),
      200: clamp(l("border"), 0.84, 0.95),
      500: clamp(l("muted"), 0.40, 0.65),
      950: clamp(l("text"), 0.10, 0.30),
    }
    // In dark the page is the darkest grey, a card the one above it and a
    // border the next; the dim words sit where the theme put them, and the
    // light end stays light.
    : {
      950: clamp(l("bg"), 0.08, 0.30),
      900: clamp(l("surface"), l("bg") + MIN_STEP, 0.36),
      800: clamp(l("border"), l("surface") + MIN_STEP, 0.44),
      400: clamp(l("muted"), 0.55, 0.80),
    };
  return descending(STEPS.map((step) => at[step] ?? NEUTRAL_LIGHTNESS[step]));
}

function neutralScale(mode: ThemeModeName, colours: ThemeColors): Scale {
  const background = srgbToOklch(parseHex(colours.bg) as Rgb);
  const accent = srgbToOklch(parseHex(colours.accent) as Rgb);
  const tint = neutralHue(background, accent);
  const chroma = clamp(background.c, 0, 0.02);
  const lightness = neutralLightness(mode, colours);
  const scale = {} as Scale;
  for (const [index, step] of STEPS.entries()) {
    scale[step] = oklchToHex({ l: lightness[index], c: chroma * NEUTRAL_CHROMA[step], h: tint.h });
  }
  return scale;
}

function brandScale(colours: ThemeColors): Scale {
  const accent = srgbToOklch(parseHex(colours.accent) as Rgb);
  const anchorLightness = clamp(accent.l, ...BRAND_ANCHOR_LIGHTNESS);
  const lightness = descending(STEPS.map((step) => clamp(anchorLightness + BRAND_LIGHTNESS[step], 0.10, 0.985)));
  const scale = {} as Scale;
  for (const [index, step] of STEPS.entries()) {
    // An accent the window lets in is, at its own step, the accent as it was
    // given, not what a detour through another space makes of it.
    const exact = step === BRAND_ANCHOR && accent.l === anchorLightness;
    scale[step] = exact
      ? toHex(parseHex(colours.accent) as Rgb)
      : oklchToHex({ l: lightness[index], c: accent.c * BRAND_CHROMA[step], h: accent.h });
  }
  return scale;
}

/** A theme's two scales and its colours, for each mode. */
export function expandTheme(theme: Theme): ThemeTokens {
  const make = (mode: ThemeModeName): ModeTokens => {
    const colours = theme.colors[mode];
    const text = toHex(parseHex(colours.text) as Rgb);
    const page = toHex(parseHex(colours.bg) as Rgb);
    return {
      brand: brandScale(colours),
      gray: neutralScale(mode, colours),
      black: mode === "light" ? text : page,
      white: mode === "light" ? toHex(parseHex(colours.surface) as Rgb) : text,
      ink: text,
      page,
      plainWhite: mode === "light" ? toHex(parseHex(colours.surface) as Rgb) : defaultPreview.white,
    };
  };
  return { light: make("light"), dark: make("dark") };
}

function triplet(hex: string): string {
  const { r, g, b } = parseHex(hex) as Rgb;
  return `${r} ${g} ${b}`;
}

/**
 * The variables a theme sets, for each mode, as text ready for a style
 * sheet. Those the interface's classes read are named after them
 * (`--tt-rgb-oai-gray-500`); those the style sheet's own names read are set
 * from these.
 */
export function themeVariables(theme: Theme): Record<ThemeModeName, Record<string, string>> {
  const tokens = expandTheme(theme);
  const make = (mode: ThemeModeName): Record<string, string> => {
    const t = tokens[mode];
    const vars: Record<string, string> = {};
    for (const step of STEPS) {
      vars[`--tt-rgb-oai-gray-${step}`] = triplet(t.gray[step]);
      vars[`--tt-rgb-oai-brand-${step}`] = triplet(t.brand[step]);
      // The style sheet's names for the same steps.
      vars[`--oai-gray-${step}`] = `rgb(var(--tt-rgb-oai-gray-${step}))`;
      vars[`--brand-${step}`] = `rgb(var(--tt-rgb-oai-brand-${step}))`;
    }
    vars["--tt-rgb-oai-black"] = triplet(t.black);
    vars["--tt-rgb-oai-white"] = triplet(t.white);
    vars["--tt-rgb-ink"] = triplet(t.ink);
    vars["--tt-rgb-page"] = triplet(t.page);
    vars["--tt-rgb-white"] = triplet(t.plainWhite);
    // The style sheet's two names are the words and the page of this mode.
    vars["--oai-black"] = "rgb(var(--tt-rgb-ink))";
    vars["--oai-white"] = "rgb(var(--tt-rgb-page))";
    // The style sheet's few names for the accent. In dark it reads one step
    // up from light, as it did before there were themes.
    const main = mode === "light" ? "600" : "500";
    vars["--brand-primary"] = `rgb(var(--tt-rgb-oai-brand-${main}))`;
    vars["--brand-primary-dark"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "700" : "600"}))`;
    vars["--brand-primary-light"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "500" : "400"}))`;
    vars["--forest"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "500" : "400"}))`;
    vars["--forest-dark"] = `rgb(var(--tt-rgb-oai-brand-${main}))`;
    vars["--forest-light"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "400" : "300"}))`;
    vars["--oai-blue"] = `rgb(var(--tt-rgb-oai-brand-${main}))`;
    vars["--oai-blue-dark"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "700" : "600"}))`;
    vars["--oai-blue-light"] = `rgb(var(--tt-rgb-oai-brand-${mode === "light" ? "500" : "400"}))`;
    vars["--oai-info"] = `rgb(var(--tt-rgb-oai-brand-${main}))`;
    // What the glass kit's own style sheet reads for white and for the dark
    // tint of a control, so those follow the theme with everything else's.
    vars["--color-white"] = "rgb(var(--tt-rgb-white))";
    if (mode === "dark") vars["--color-neutral-700"] = "rgb(var(--tt-rgb-oai-gray-700))";
    // The tint of a glass control (glass-controls.css names these; a theme
    // sets them here): the surface in light, and a step above a dark card.
    vars["--tt-control-tint"] = mode === "light" ? "rgb(var(--tt-rgb-white))" : "rgb(var(--tt-rgb-oai-gray-700))";
    vars["--tt-control-tint-hover"] = mode === "light" ? "rgb(var(--tt-rgb-oai-gray-100))" : "rgb(var(--tt-rgb-oai-gray-800))";
    return vars;
  };
  return { light: make("light"), dark: make("dark") };
}

function block(selector: string, vars: Record<string, string>): string {
  const lines = Object.entries(vars).map(([name, value]) => `  ${name}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}\n`;
}

/**
 * The whole of a theme as a style sheet: light on the root, dark on the root
 * in dark. The root is named `html:root` so that this, coming after the other
 * style sheets, is read over any rule of theirs that names the same variable
 * with a class on the root — the glass controls' tints among them.
 */
export function themeCss(theme: Theme): string {
  const vars = themeVariables(theme);
  return `${block("html:root", vars.light)}${block("html:root.dark", vars.dark)}`;
}

export type ThemeTone = "gray" | "warm" | "cool" | "accent";

const TONE_TINT: Record<ThemeTone, { c: number; h: number | null }> = {
  gray: { c: 0, h: null },
  warm: { c: 0.014, h: 75 },
  cool: { c: 0.012, h: 255 },
  accent: { c: 0.014, h: null },
};

/** The accents the settings page offers to start from. */
export const ACCENT_PRESETS: readonly string[] = Object.freeze(accents);

/** The id a theme made on the settings page carries, so the page knows its own. */
export const CUSTOM_THEME_ID = "my-accent";

/**
 * Which tone of grey a theme's greys are, as the settings page offers them —
 * read back from the colour of the page, so a theme chosen earlier shows its
 * own tone and can be changed from there.
 */
export function toneOf(theme: Theme): ThemeTone {
  const page = srgbToOklch(parseHex(theme.colors.light.bg) as Rgb);
  const accent = srgbToOklch(parseHex(theme.colors.light.accent) as Rgb);
  if (page.c < 0.004) return "gray";
  const apart = Math.abs(page.h - accent.h);
  if (Math.min(apart, 360 - apart) < 14) return "accent";
  if (page.h >= 50 && page.h <= 130) return "warm";
  if (page.h >= 190 && page.h <= 330) return "cool";
  return "gray";
}

/**
 * A whole theme from an accent and the tint of the greys that go with it —
 * what the settings page offers to pick. The greys of a tone are the same
 * ones a theme made by hand would name.
 */
export function themeFromAccent({ accent, accentDark = "", tone = "gray", id = "my-accent", name = "" }: {
  accent: string;
  accentDark?: string;
  tone?: ThemeTone;
  id?: string;
  name?: string;
}): Theme {
  const light = parseHex(accent) as Rgb | null;
  const main = light ?? parseHex(ACCENT_PRESETS[0]) as Rgb;
  const ok = srgbToOklch(main);
  const tintSource = TONE_TINT[tone] ?? TONE_TINT.gray;
  const tint = { c: tintSource.c, h: tintSource.h ?? ok.h };
  const darkAccent = accentDark && parseHex(accentDark)
    ? toHex(parseHex(accentDark) as Rgb)
    : oklchToHex({ l: clamp(ok.l + 0.14, 0.12, 0.82), c: ok.c, h: ok.h });
  const grey = (l: number, c: number) => oklchToHex({ l, c: tint.c * c, h: tint.h });
  return {
    schema: "tt-theme/v1",
    id,
    name,
    author: "",
    version: 1,
    colors: {
      light: { accent: toHex(main), bg: grey(0.985, 0.6), surface: defaultPreview.white, text: grey(0.17, 0.35), muted: grey(0.55, 0.8), border: grey(0.905, 0.8) },
      dark: { accent: darkAccent, bg: grey(0.155, 0.55), surface: grey(0.215, 0.6), text: grey(0.965, 0.25), muted: grey(0.71, 0.7), border: grey(0.31, 0.6) },
    },
    glass: { controls: true, surfaces: true, transparency: 0.35, blur: 18, saturation: 1.3, refraction: 1, rim: 1, dispersion: 0.12, light: 1 },
    shape: { radius: 1, density: "comfortable" },
    backdrop: { kind: "none", image: "" },
    unlock: null,
  };
}

/** A theme's own colours, for drawing a small preview of it in each mode. */
export function previewOf(theme: Theme): Record<ThemeModeName, Record<ThemeColorKey, string>> {
  const pick = (colours: ThemeColors) => ({
    accent: toHex(parseHex(colours.accent) as Rgb),
    bg: toHex(parseHex(colours.bg) as Rgb),
    surface: toHex(parseHex(colours.surface) as Rgb),
    text: toHex(parseHex(colours.text) as Rgb),
    muted: toHex(parseHex(colours.muted) as Rgb),
    border: toHex(parseHex(colours.border) as Rgb),
  });
  return { light: pick(theme.colors.light), dark: pick(theme.colors.dark) };
}

/** Where an Oklch value sits, for tests and for a tone's hue: exposed so nothing else needs the arithmetic. */
export function hueOf(hex: string): Oklch {
  return srgbToOklch(parseHex(hex) as Rgb);
}
