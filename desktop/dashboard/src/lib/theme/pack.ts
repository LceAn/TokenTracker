// The portable subset of appearance settings. Used by both the browser and
// the self-host function. Never spread an input object into the result.
import { parseLook, parseTheme, type Theme, type ThemeLook } from "./schema";

export const PACK_SCHEMA = "tt-pack/v1";
export const MODULES = ["dashboard", "widget", "pet"] as const;
export const FONTS = ["system", "serif", "mono"] as const;
export const CARDS = ["default", "flat", "raised"] as const;
export const BARS = ["round", "square", "slim"] as const;
export const CHARACTERS = ["clawd", "bot", "sprout", "byte", "ember"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const BOT_COLORS = ["auto", "bleu", "turquoise", "vert", "ambre", "rose", "violet"] as const;
export const SHARE_BYTES = 16384;
export const DEFAULT_LAYOUT = { font: "system", scale: 100, cards: "default" } as const;
export const DEFAULT_WIDGET = { accent: "auto", bar: "round" } as const;
export const DEFAULT_PET = { character: "clawd", size: "medium", botColor: "auto" } as const;
export type Layout = { font: typeof FONTS[number]; scale: number; cards: typeof CARDS[number] };
export type Widget = { accent: string; bar: typeof BARS[number]; showReset?: boolean };
export type Pet = { character: typeof CHARACTERS[number]; size: typeof SIZES[number]; botColor: typeof BOT_COLORS[number] };
export type Pack = {
  schema: typeof PACK_SCHEMA;
  name: string;
  author: string;
  dashboard?: Layout & ({ theme: Theme } | { theme: null; look: ThemeLook });
  widget?: Widget;
  pet?: Pet;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function choice<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

export function parseLayout(value: unknown): Layout | null {
  if (!record(value)) return null;
  const { font, scale, cards } = value;
  if (!choice(font, FONTS) || !choice(cards, CARDS) || typeof scale !== "number" ||
      !Number.isInteger(scale) || scale < 90 || scale > 120) return null;
  return { font, scale, cards };
}

export function parseWidget(value: unknown): Widget | null {
  if (!record(value)) return null;
  const { accent, bar } = value;
  if (!choice(bar, BARS) || typeof accent !== "string" ||
      (accent !== "auto" && !/^#[a-f0-9]{6}$/i.test(accent))) return null;
  if (value.showReset !== undefined && typeof value.showReset !== "boolean") return null;
  return value.showReset === false ? { accent, bar, showReset: false } : { accent, bar };
}

export function parsePet(value: unknown): Pet | null {
  if (!record(value)) return null;
  const { character, size, botColor } = value;
  if (!choice(character, CHARACTERS) || !choice(size, SIZES) || !choice(botColor, BOT_COLORS)) return null;
  return { character, size, botColor };
}

function label(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) return "";
  return value.trim();
}

// A legacy palette is a complete desktop-only import. Do not invent a pet
// or widget for a package that doesn't explicitly contain one.
export function parsePack(value: unknown, shared = false): Pack | null {
  if (!record(value)) return null;
  if (value.schema !== PACK_SCHEMA) {
    const { theme } = parseTheme(value);
    return theme ? parsePack({ schema: PACK_SCHEMA, name: theme.name, author: theme.author,
      dashboard: { ...DEFAULT_LAYOUT, theme } }, shared) : null;
  }
  const name = label(value.name, 40);
  const author = label(value.author ?? "", 60);
  if (!name || (value.author !== undefined && value.author !== "" && !author)) return null;
  const pack: Pack = { schema: PACK_SCHEMA, name, author };
  if (value.dashboard !== undefined) {
    const part = value.dashboard;
    const layout = parseLayout(part);
    if (!layout || !record(part)) return null;
    if (part.theme === null) {
      const look = parseLook(part.look);
      if (!look || (shared && look.backdrop.image)) return null;
      pack.dashboard = { ...layout, theme: null, look };
    } else {
      const { theme } = parseTheme(part.theme);
      if (!theme || (shared && (theme.backdrop.image || theme.unlock))) return null;
      pack.dashboard = { ...layout, theme };
    }
  }
  if (value.widget !== undefined) {
    const widget = parseWidget(value.widget);
    if (!widget) return null;
    pack.widget = widget;
  }
  if (value.pet !== undefined) {
    const pet = parsePet(value.pet);
    if (!pet) return null;
    pack.pet = pet;
  }
  if (!MODULES.some(key => pack[key])) return null;
  if (shared && new TextEncoder().encode(JSON.stringify(pack)).length > SHARE_BYTES) return null;
  return pack;
}
