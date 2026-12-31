// The theme format, tt-theme/v1: one piece of JSON that says how the dashboard
// looks — its colours for light and dark, and how much glass it wears. A theme
// that comes from elsewhere (a file, a paste, a themes page) is checked here
// before any of it reaches the page, so a broken one is refused with the
// reason and cannot leave the interface unreadable.

import { contrastRatio, parseHex, toHex, type Rgb } from "./color";

export const THEME_SCHEMA = "tt-theme/v1";

export const COLOR_KEYS = ["accent", "bg", "surface", "text", "muted", "border"] as const;
export type ThemeColorKey = (typeof COLOR_KEYS)[number];
export type ThemeModeName = "light" | "dark";
export type ThemeColors = Record<ThemeColorKey, string>;

export type ThemeGlass = {
  controls: boolean;
  surfaces: boolean;
  transparency: number;
  blur: number;
  saturation: number;
  refraction: number;
  rim: number;
  dispersion: number;
  light: number;
};

export type ThemeShape = { radius: number };
export type ThemeBackdrop = { kind: "none" | "dunes" | "aurora" | "image"; image: string };
export type ThemeUnlock = { badge: string; tier: number };

/** What a theme says besides its colours: the glass, the corners and what shows through. */
export type ThemeLook = { glass: ThemeGlass; shape: ThemeShape; backdrop: ThemeBackdrop };

export type Theme = {
  schema: typeof THEME_SCHEMA;
  id: string;
  name: string;
  author: string;
  version: number;
  colors: Record<ThemeModeName, ThemeColors>;
  glass: ThemeGlass;
  shape: ThemeShape;
  backdrop: ThemeBackdrop;
  unlock: ThemeUnlock | null;
};

// "locked" is not a fault in how a theme is written, and is never given out
// here: the provider says it of one of the app's own themes, kept shut until
// the badge it asks for is held (ui/theme/unlock.js).
export type ThemeProblemReason =
  | "schema" | "object" | "id" | "name" | "text" | "version"
  | "missing" | "color" | "contrast"
  | "boolean" | "number" | "range" | "choice" | "image" | "unlock" | "locked";
export type ThemeProblem = { path: string; reason: ThemeProblemReason };

export const DEFAULT_GLASS: ThemeGlass = Object.freeze({
  controls: true,
  surfaces: true,
  transparency: 0.35,
  blur: 18,
  saturation: 1.3,
  refraction: 1,
  rim: 1,
  dispersion: 0.12,
  light: 1,
});

export const DEFAULT_SHAPE: ThemeShape = Object.freeze({ radius: 1 });
export const DEFAULT_BACKDROP: ThemeBackdrop = Object.freeze({ kind: "none", image: "" });

// Below this the words on a background cannot be made out; a theme is refused.
export const MIN_CONTRAST = 2.5;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/;
const BADGE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MAX_NAME = 40;
const MAX_AUTHOR = 60;
// An image a theme carries within itself is kept in the browser's own storage.
export const MAX_IMAGE = 2_000_000;
const IMAGE_DATA_URL = /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i;
const IMAGE_HTTPS_URL = /^https:\/\/[^\s"'<>]{8,2048}$/i;

// Each number: its lowest and highest allowed value.
const GLASS_RANGES: Record<Exclude<keyof ThemeGlass, "controls" | "surfaces">, [number, number]> = {
  transparency: [0, 0.9],
  blur: [0, 40],
  saturation: [0.5, 2],
  refraction: [0, 2],
  rim: [0, 2],
  dispersion: [0, 0.5],
  light: [0, 2],
};

type Checker = (path: string, value: unknown, problems: ThemeProblem[]) => void;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function checkBoolean(): Checker {
  return (path, value, problems) => {
    if (value === undefined) return;
    if (typeof value !== "boolean") problems.push({ path, reason: "boolean" });
  };
}

function checkNumber([min, max]: [number, number]): Checker {
  return (path, value, problems) => {
    if (value === undefined) return;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      problems.push({ path, reason: "number" });
      return;
    }
    if (value < min || value > max) problems.push({ path, reason: "range" });
  };
}

function checkChoice<T extends string>(allowed: readonly T[]): Checker {
  return (path, value, problems) => {
    if (value === undefined) return;
    if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
      problems.push({ path, reason: "choice" });
    }
  };
}

/** A section of a theme: whatever it leaves out is its default, and every field it has is checked. */
function checkSection<T extends object>(defaults: T, checkers: { [K in keyof T]: Checker }): Checker {
  return (path, value, problems) => {
    if (value === undefined) return;
    if (!isRecord(value)) {
      problems.push({ path, reason: "object" });
      return;
    }
    for (const key of Object.keys(checkers) as (keyof T)[]) {
      (checkers[key] as Checker)(path ? `${path}.${String(key)}` : String(key), value[key as string], problems);
    }
  };
}

/** The section as the theme keeps it: its defaults under what it says, and nothing else. Called once every field has passed. */
function pick<T extends Record<string, unknown>>(value: unknown, defaults: T): T {
  const out: Record<string, unknown> = { ...defaults };
  if (isRecord(value)) {
    for (const key of Object.keys(defaults)) {
      if (value[key] !== undefined) out[key] = value[key];
    }
  }
  return out as T;
}

const checkGlass = checkSection(DEFAULT_GLASS, {
  controls: checkBoolean(),
  surfaces: checkBoolean(),
  transparency: checkNumber(GLASS_RANGES.transparency),
  blur: checkNumber(GLASS_RANGES.blur),
  saturation: checkNumber(GLASS_RANGES.saturation),
  refraction: checkNumber(GLASS_RANGES.refraction),
  rim: checkNumber(GLASS_RANGES.rim),
  dispersion: checkNumber(GLASS_RANGES.dispersion),
  light: checkNumber(GLASS_RANGES.light),
});

const checkShape = checkSection(DEFAULT_SHAPE, {
  radius: checkNumber([0, 2]),
});

const checkImage: Checker = (path, value, problems) => {
  if (value === undefined || value === "") return;
  if (typeof value !== "string" || value.length > MAX_IMAGE || !(IMAGE_DATA_URL.test(value) || IMAGE_HTTPS_URL.test(value))) {
    problems.push({ path, reason: "image" });
  }
};

const checkBackdrop = checkSection(DEFAULT_BACKDROP, {
  kind: checkChoice(["none", "dunes", "aurora", "image"] as const),
  image: checkImage,
});

const checkUnlock: Checker = (path, value, problems) => {
  if (value === undefined || value === null) return;
  if (!isRecord(value)) {
    problems.push({ path, reason: "object" });
    return;
  }
  const badge = value.badge;
  if (typeof badge !== "string" || !BADGE_PATTERN.test(badge)) problems.push({ path: `${path}.badge`, reason: "unlock" });
  const tier = value.tier;
  if (tier === undefined) return;
  if (typeof tier !== "number" || !Number.isInteger(tier) || tier < 0) problems.push({ path: `${path}.tier`, reason: "unlock" });
};

function checkColours(mode: string, value: unknown, problems: ThemeProblem[]): Partial<Record<ThemeColorKey, string>> | null {
  if (value === undefined) {
    for (const key of COLOR_KEYS) problems.push({ path: `colors.${mode}.${key}`, reason: "missing" });
    return null;
  }
  if (!isRecord(value)) {
    problems.push({ path: `colors.${mode}`, reason: "object" });
    return null;
  }
  const colours: Partial<Record<ThemeColorKey, string>> = {};
  for (const key of COLOR_KEYS) {
    const path = `colors.${mode}.${key}`;
    if (value[key] === undefined) {
      problems.push({ path, reason: "missing" });
      continue;
    }
    if (parseHex(value[key]) === null) {
      problems.push({ path, reason: "color" });
      continue;
    }
    colours[key] = toHex(parseHex(value[key]) as Rgb);
  }
  return colours;
}

function checkContrast(mode: string, colours: Partial<Record<ThemeColorKey, string>>, problems: ThemeProblem[]): void {
  const text = colours.text ? parseHex(colours.text) : null;
  if (!text) return;
  for (const key of ["bg", "surface"] as const) {
    const fill = colours[key] ? parseHex(colours[key]) : null;
    if (fill && contrastRatio(text, fill) < MIN_CONTRAST) {
      problems.push({ path: `colors.${mode}.${key}`, reason: "contrast" });
    }
  }
}

function checkText(path: string, value: unknown, fallback: string, max: number, reason: ThemeProblemReason, problems: ThemeProblem[], required: boolean): string {
  if (value === undefined) {
    if (required) problems.push({ path, reason });
    return fallback;
  }
  if (typeof value !== "string") {
    problems.push({ path, reason });
    return fallback;
  }
  const text = value.trim();
  if (text.length > max || (required && text.length === 0)) {
    problems.push({ path, reason });
    return fallback;
  }
  return text;
}

/**
 * Check a piece of JSON as a theme. Whatever is wrong with it is listed, every
 * problem by where it is and what is the matter; a theme comes back only when
 * there is none. What the format does not name is ignored, so a theme written
 * for a later version still loads.
 */
export function parseTheme(value: unknown): { theme: Theme | null; problems: ThemeProblem[] } {
  const problems: ThemeProblem[] = [];
  if (!isRecord(value)) {
    return { theme: null, problems: [{ path: "", reason: "object" }] };
  }
  if (value.schema !== THEME_SCHEMA) problems.push({ path: "schema", reason: "schema" });
  if (typeof value.id !== "string" || !ID_PATTERN.test(value.id)) problems.push({ path: "id", reason: "id" });
  const name = checkText("name", value.name, "", MAX_NAME, "name", problems, true);
  const author = checkText("author", value.author, "", MAX_AUTHOR, "text", problems, false);
  let version = 1;
  if (value.version !== undefined) {
    if (typeof value.version !== "number" || !Number.isInteger(value.version) || value.version < 1) {
      problems.push({ path: "version", reason: "version" });
    } else {
      version = value.version;
    }
  }
  if (!isRecord(value.colors)) {
    problems.push({ path: "colors", reason: "object" });
  }
  const light = isRecord(value.colors) ? checkColours("light", value.colors.light, problems) : null;
  const dark = isRecord(value.colors) ? checkColours("dark", value.colors.dark, problems) : null;
  if (light) checkContrast("light", light, problems);
  if (dark) checkContrast("dark", dark, problems);
  checkGlass("glass", value.glass, problems);
  checkShape("shape", value.shape, problems);
  checkBackdrop("backdrop", value.backdrop, problems);
  checkUnlock("unlock", value.unlock, problems);
  if (problems.length > 0 || !light || !dark || typeof value.id !== "string") {
    return { theme: null, problems };
  }
  const theme: Theme = {
    schema: THEME_SCHEMA,
    id: value.id as string,
    name,
    author,
    version,
    colors: { light: light as ThemeColors, dark: dark as ThemeColors },
    glass: pick(value.glass, DEFAULT_GLASS),
    shape: pick(value.shape, DEFAULT_SHAPE),
    backdrop: pick(value.backdrop, DEFAULT_BACKDROP),
    unlock: isRecord(value.unlock) ? pick(value.unlock, { badge: "", tier: 0 } as ThemeUnlock) : null,
  };
  return { theme, problems };
}

/**
 * The three sections that are not colours, on their own: what the page keeps
 * of the look last worn or changed while no theme is. Each is checked as in a
 * theme; what comes back has every field. Null for anything that does not
 * stand, so the page keeps the defaults rather than half a look.
 */
export function parseLook(value: unknown): ThemeLook | null {
  if (!isRecord(value)) return null;
  const problems: ThemeProblem[] = [];
  checkGlass("glass", value.glass, problems);
  checkShape("shape", value.shape, problems);
  checkBackdrop("backdrop", value.backdrop, problems);
  if (problems.length > 0) return null;
  return {
    glass: pick(value.glass, DEFAULT_GLASS),
    shape: pick(value.shape, DEFAULT_SHAPE),
    backdrop: pick(value.backdrop, DEFAULT_BACKDROP),
  };
}

/** A theme as a file: every field written out, so what is exported can be read by anything that knows the format. */
export function serializeTheme(theme: Theme): string {
  return `${JSON.stringify(theme, null, 2)}\n`;
}

/** `parseTheme(JSON.parse(text))`, with text that is not JSON refused as a whole. */
export function parseThemeText(text: string): { theme: Theme | null; problems: ThemeProblem[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { theme: null, problems: [{ path: "", reason: "object" }] };
  }
  return parseTheme(value);
}

/** Whether a value already in hand is a theme the rest of the code can trust. */
export function isTheme(value: unknown): value is Theme {
  return parseTheme(value).theme !== null;
}
