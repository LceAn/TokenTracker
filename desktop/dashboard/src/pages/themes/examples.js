import { copy } from "../../lib/copy";
import { DEFAULT_LAYOUT, PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { ACCENT_PRESETS, themeFromAccent } from "../../lib/theme/tokens";
import sprite from "../../content/themes/sprout-pixel.json";
import postcard from "../../content/themes/postcard-pixel.json";
import terminal from "../../content/themes/terminal-pixel.json";
import cat from "../../content/themes/window-cat.json";

const presets = [
  ["garden", 1, "sprout", "serif", "raised",
    { bar:"round" },
    { items:["todayTokens","todayCost"], icon:"static", skin:"plain", divider:"rule", shape:"tile" }],
  ["orbit", 7, "byte", "mono", "flat",
    { bar:"square", kind:"clock", face:"segments", skin:"glass" },
    { items:["clock","date"], icon:"pet", layout:"stack", skin:"glass", shape:"tile" }, sprite],
  ["sunset", 4, "ember", "system", "default",
    { bar:"slim", kind:"focus", face:"ring", minutes:25, skin:"ink" },
    { items:["clock","none"], icon:"cat", skin:"outline" }],
  ["postcard", 2, "sprout", "serif", "flat",
    { bar:"round", kind:"calendar", skin:"outline", layout:"square" },
    { items:["last7dTokens","totalCost"], icon:"pet", skin:"ink", layout:"stack", shape:"tile" }, postcard],
  ["terminal", 6, "bot", "mono", "default",
    { bar:"slim", kind:"clock", seconds:true, skin:"ink", layout:"square" },
    { items:["codex5h","claude5h"], icon:"bot", skin:"ink", divider:"dot", shortcuts:["service-status","dashboard"] }, terminal],
];

export function examples() {
  const themes = presets.map(([id, index, character, font, cards, widget, menubar, art]) => {
    const name = copy(`studio.${id}`);
    const theme = themeFromAccent({ accent:ACCENT_PRESETS[index], tone:"accent", id, name });
    const pack = parsePack({
      name, schema:PACK_SCHEMA,
      dashboard:{ ...DEFAULT_LAYOUT, theme, font, cards, edge:id === "postcard" ? "outline" : "plain" },
      widget:{ accent:"auto", ...widget }, menubar,
      pet:{ character, size:"medium", botColor:"auto", ...(art ? { sprite:art } : {}) },
    });
    return { id, pack };
  });
  const name = copy("studio.windowCat");
  themes.splice(3,0,{ id:"window-cat",pack:parsePack({
    ...cat, name, dashboard:{...cat.dashboard,theme:{...cat.dashboard.theme,name}},
    widget:{...cat.widget,caption:copy("studio.catFocus")},
  }) });
  return themes;
}
