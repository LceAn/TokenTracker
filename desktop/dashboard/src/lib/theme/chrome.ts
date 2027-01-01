// The browser, package editor and edge function accept the same fixed set of
// display choices. No account values, arbitrary links or markup travel in a pack.
export const SKINS = ["plain", "glass", "ink", "outline"] as const;
export const WIDGET_LAYOUTS = ["wide", "square"] as const;
export const BAR_ICONS = ["static", "cat", "bot", "pet", "none"] as const;
export const BAR_METRICS = [
  "clock", "date", "todayTokens", "todayCost", "last7dTokens", "totalTokens", "totalCost",
  "claude5h", "claude7d", "codex5h", "codex7d", "none",
] as const;
export const BAR_LAYOUTS = ["inline", "stack"] as const;
export const BAR_SHAPES = ["pill", "tile"] as const;
export const BAR_DIVIDERS = ["rule", "dot", "space"] as const;
export const SHORTCUTS = ["dashboard", "themes", "community", "leaderboard", "service-status", "self-host"] as const;

export type Skin = typeof SKINS[number];
export type BarMetric = typeof BAR_METRICS[number];
export type Shortcut = typeof SHORTCUTS[number];
export type MenuBar = {
  items: [BarMetric, BarMetric];
  icon: typeof BAR_ICONS[number];
  accent: string;
  skin: Skin;
  layout: typeof BAR_LAYOUTS[number];
  shape: typeof BAR_SHAPES[number];
  divider: typeof BAR_DIVIDERS[number];
  shortcuts: Shortcut[];
};

export const DEFAULT_MENUBAR: MenuBar = {
  items: ["date", "clock"], icon: "static", accent: "auto", skin: "ink",
  layout: "inline", shape: "pill", divider: "rule", shortcuts: ["dashboard", "themes", "community"],
};

export function isAccent(value: unknown): value is string {
  return typeof value === "string" && (value === "auto" || /^#[0-9a-f]{6}$/i.test(value));
}
export function choice<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

export function parseMenuBar(value: unknown): MenuBar | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const {
    items, icon = DEFAULT_MENUBAR.icon, accent = "auto", skin = DEFAULT_MENUBAR.skin,
    layout = "inline", shape = "pill", divider = "rule", shortcuts = DEFAULT_MENUBAR.shortcuts,
  } = value as Record<string, unknown>;
  if (!Array.isArray(items) || items.length !== 2 ||
      !choice(items[0], BAR_METRICS) || !choice(items[1], BAR_METRICS) ||
      (items[0] === items[1] && (items[0] !== "none" || icon === "none")) ||
      !choice(icon, BAR_ICONS) || !isAccent(accent) || !choice(skin, SKINS) ||
      !choice(layout, BAR_LAYOUTS) || !choice(shape, BAR_SHAPES) || !choice(divider, BAR_DIVIDERS) ||
      !Array.isArray(shortcuts) || shortcuts.length < 1 || shortcuts.length > 4 ||
      new Set(shortcuts).size !== shortcuts.length || !shortcuts.every(id => choice(id, SHORTCUTS))) return null;
  return { items: [items[0],items[1]], icon, accent, skin, layout, shape, divider, shortcuts: [...shortcuts] };
}

// The native bridge has no date or clock slot. Leave the owner's two metrics
// untouched if a web-only slot was selected. Styling and shortcuts stay local.
export function nativeMenuSettings(bar: MenuBar): Array<[string, string | string[] | boolean]> {
  const nativeSlots = !bar.items.some(id => id === "date" || id === "clock");
  const result: Array<[string, string | string[] | boolean]> = [];
  if (nativeSlots) {
    result.push(["menuBarItems", [...bar.items]], ["showStats", bar.items.some(id => id !== "none")]);
  }
  if (nativeSlots || bar.icon !== "none") result.push(["menuBarIconStyle", bar.icon]);
  return result;
}
