import { copy } from "../../lib/copy";
import { DEFAULT_LAYOUT, PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { ACCENT_PRESETS, themeFromAccent } from "../../lib/theme/tokens";
import sprite from "../../content/themes/sprout-pixel.json";

export function examples() {
  return [
    ["garden", ACCENT_PRESETS[1], "sprout", "serif", "raised", "round"],
    ["orbit", ACCENT_PRESETS[7], "byte", "mono", "flat", "square"],
    ["sunset", ACCENT_PRESETS[4], "ember", "system", "default", "slim"],
  ].map(([id, accent, character, font, cards, bar]) => {
    const name = copy(`studio.${id}`);
    const theme = themeFromAccent({ accent, tone: "accent", id, name });
    const pack = parsePack({
      name, schema: PACK_SCHEMA, dashboard: { ...DEFAULT_LAYOUT, theme, font, cards },
      widget: { accent: "auto", bar, ...(
        id === "orbit" ? { kind:"clock", face:"segments" } :
        id === "sunset" ? { kind:"focus", face:"ring", minutes:25 } : {}
      ) },
      pet: { character, size:"medium", botColor:"auto", ...(id === "orbit" ? { sprite } : {}) },
    });
    return { id, pack };
  });
}
