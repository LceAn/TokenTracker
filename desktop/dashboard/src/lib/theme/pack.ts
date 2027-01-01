// The portable subset of appearance settings. Used by both the browser and
// the self-host function. Never spread an input object into the result.
import { choice, isAccent, parseMenuBar, SKINS, WIDGET_LAYOUTS, type MenuBar, type Skin } from "./chrome";
import { parseLook, parseTheme, type Theme, type ThemeLook } from "./schema";

export const PACK_SCHEMA = "tt-pack/v1";
export const MODULES = ["dashboard", "widget", "menubar", "pet"] as const;
export const FONTS = ["system", "serif", "mono"] as const;
export const CARDS = ["default", "flat", "raised"] as const;
export const BARS = ["round", "square", "slim"] as const;
export const CHARACTERS = ["clawd", "bot", "sprout", "byte", "ember"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const BOT_COLORS = ["auto", "bleu", "turquoise", "vert", "ambre", "rose", "violet"] as const;
export const WIDGET_KINDS = ["quota", "clock", "focus", "calendar"] as const;
export const WIDGET_FACES = ["bar", "ring", "segments"] as const;
export const CARD_EDGES = ["plain", "outline", "stripe"] as const;
export const MOTIONS = ["still", "float", "hop"] as const;
export const PIXELS = 12;
export const SHARE_BYTES = 16384;
export const DEFAULT_LAYOUT = { font: "system", scale: 100, cards: "default" } as const;
export const DEFAULT_WIDGET = { accent: "auto", bar: "round" } as const;
export const DEFAULT_PET = { character: "clawd", size: "medium", botColor: "auto" } as const;
export type Layout = { font: typeof FONTS[number]; scale: number; cards: typeof CARDS[number]; edge?: typeof CARD_EDGES[number] };
export type Widget = { accent: string; bar: typeof BARS[number]; showReset?: boolean;
  skin?: Skin; layout?: typeof WIDGET_LAYOUTS[number]; seconds?: boolean;
  kind?: typeof WIDGET_KINDS[number]; face?: typeof WIDGET_FACES[number]; caption?: string; minutes?: number };
export type Sprite = { colors: string[]; rows: string[]; motion: typeof MOTIONS[number] };
export type Pet = { character: typeof CHARACTERS[number]; size: typeof SIZES[number]; botColor: typeof BOT_COLORS[number]; sprite?: Sprite };
export type Pack = {
  schema: typeof PACK_SCHEMA;
  name: string;
  author: string;
  description?: string;
  credit?: string;
  dashboard?: Layout & ({ theme: Theme } | { theme: null; look: ThemeLook });
  widget?: Widget;
  menubar?: MenuBar;
  pet?: Pet;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function parseLayout(value: unknown): Layout | null {
  if (!record(value)) return null;
  const { font, scale, cards } = value;
  if (!choice(font, FONTS) || !choice(cards, CARDS) || typeof scale !== "number" ||
      !Number.isInteger(scale) || scale < 90 || scale > 120) return null;
  const layout: Layout = { font, scale, cards };
  if (value.edge !== undefined) {
    if (!choice(value.edge, CARD_EDGES)) return null;
    if (value.edge !== "plain") layout.edge = value.edge;
  }
  return layout;
}

export function parseWidget(value: unknown): Widget | null {
  if (!record(value)) return null;
  const { accent, bar } = value;
  if (!choice(bar, BARS) || !isAccent(accent)) return null;
  if (value.showReset !== undefined && typeof value.showReset !== "boolean") return null;
  const widget: Widget = { accent, bar };
  if (value.showReset === false) widget.showReset = false;
  if (value.kind !== undefined) {
    if (!choice(value.kind, WIDGET_KINDS)) return null;
    if (value.kind !== "quota") widget.kind = value.kind;
  }
  if (value.face !== undefined) {
    if (!choice(value.face, WIDGET_FACES)) return null;
    if (value.face !== "bar") widget.face = value.face;
  }
  if (value.caption !== undefined && value.caption !== "") {
    const caption = label(value.caption, 24);
    if (!caption) return null;
    widget.caption = caption;
  }
  if (value.minutes !== undefined) {
    const n = value.minutes;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 5 || n > 90) return null;
    if (widget.kind === "focus") widget.minutes = n;
  }
  if (value.skin !== undefined) {
    if (!choice(value.skin, SKINS)) return null;
    if (value.skin !== "plain") widget.skin = value.skin;
  }
  if (value.layout !== undefined) {
    if (!choice(value.layout, WIDGET_LAYOUTS)) return null;
    if (value.layout !== "wide") widget.layout = value.layout;
  }
  if (value.seconds !== undefined) {
    if (typeof value.seconds !== "boolean") return null;
    if (widget.kind === "clock" && value.seconds) widget.seconds = true;
  }
  return widget;
}

export function parsePet(value: unknown): Pet | null {
  if (!record(value)) return null;
  const { character, size, botColor } = value;
  if (!choice(character, CHARACTERS) || !choice(size, SIZES) || !choice(botColor, BOT_COLORS)) return null;
  const pet: Pet = { character, size, botColor };
  if (value.sprite !== undefined) {
    if (!record(value.sprite)) return null;
    const { colors, rows, motion } = value.sprite;
    if (!Array.isArray(colors) || colors.length !== 4 ||
        !Array.from(colors).every(c => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c))) return null;
    if (!Array.isArray(rows) || rows.length !== PIXELS ||
        !Array.from(rows).every(r => typeof r === "string" && /^[0-4]{12}$/.test(r)) ||
        !rows.some(r => /[1-4]/.test(r)) || !choice(motion, MOTIONS)) return null;
    pet.sprite = { colors: [...colors], rows: [...rows], motion };
  }
  return pet;
}

function label(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max || /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069]/u.test(value)) return "";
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
  for (const [key, max] of [["description", 140], ["credit", 100]] as const) {
    if (value[key] === undefined || value[key] === "") continue;
    const text = label(value[key], max);
    if (!text) return null;
    pack[key] = text;
  }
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
  if (value.menubar !== undefined) {
    const menubar = parseMenuBar(value.menubar);
    if (!menubar) return null;
    pack.menubar = menubar;
  }
  if (!MODULES.some(key => pack[key])) return null;
  if (shared && new TextEncoder().encode(JSON.stringify(pack)).length > SHARE_BYTES) return null;
  return pack;
}
