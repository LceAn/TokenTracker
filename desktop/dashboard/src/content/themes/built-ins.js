// This fork: the themes that come with the app, each a tt-theme/v1 file. The
// default look is not among them: it is what the page wears with no theme at
// all, drawn by the values built into the style sheet.
import seaSalt from "./sea-salt.json";
import amber from "./amber.json";
import violet from "./violet.json";
import sakura from "./sakura.json";
import graphite from "./graphite.json";

export const BUILT_IN_THEMES = Object.freeze([seaSalt, amber, violet, sakura, graphite]);
export const BUILT_IN_THEME_IDS = Object.freeze(BUILT_IN_THEMES.map((theme) => theme.id));

/** The one with this id, if it is one of them. */
export function builtInTheme(id) {
  return BUILT_IN_THEMES.find((theme) => theme.id === id) || null;
}

// The default look, for drawing it beside the themes, and plain white. Not themes:
// only colours, in files of their own like the themes.
import defaultPreview from "./default-preview.json";

export const DEFAULT_PREVIEW = defaultPreview;
