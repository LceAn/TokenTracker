import { describe, expect, it } from "vitest";
import { BOT_COLORS, DEFAULT_LAYOUT, DEFAULT_PET, DEFAULT_WIDGET, PACK_SCHEMA, parsePack } from "./pack";
import { parseTheme } from "./schema";
import graphite from "../../content/themes/graphite.json";
import amber from "../../content/themes/amber.json";

const base = { schema: PACK_SCHEMA, name: "Hello", author: "" };
const dashboard = { ...DEFAULT_LAYOUT, theme: graphite };

describe("portable theme packs", () => {
  it("reads the legacy format without changing the widget or pet", () => {
    expect(parsePack(graphite)).toEqual({ ...base, name: graphite.name, author: graphite.author,
      dashboard: { ...DEFAULT_LAYOUT, theme: parseTheme(graphite).theme } });
  });
  it("round trips the selected modules, keeping only known properties", () => {
    const pack = { ...base, pet: DEFAULT_PET, widget: DEFAULT_WIDGET };
    expect(parsePack({ ...pack, user: "private", pet: { ...DEFAULT_PET, visible: true },
      widget: { ...DEFAULT_WIDGET, selected: ["private"] } })).toEqual(pack);
    for (const botColor of BOT_COLORS) {
      const next = { ...pack, pet: { ...DEFAULT_PET, character: "bot", botColor } };
      expect(parsePack(JSON.parse(JSON.stringify(next)), true)).toEqual(next);
    }
  });
  it("rejects malformed parts together, including a pack with nothing to do", () => {
    for (const patch of [{}, { dashboard: { ...dashboard, font: "url(x)" } },
      { dashboard: { ...dashboard, scale: 130 } }, { widget: { ...DEFAULT_WIDGET, accent: "red" } },
      { widget: { ...DEFAULT_WIDGET, showReset: "yes" } },
      { widget: DEFAULT_WIDGET, pet: { ...DEFAULT_PET, character: "../../x" } },
      { dashboard, pet: null }, { dashboard, name: " " }, { widget: DEFAULT_WIDGET, schema: "tt-pack/v2" }]) {
      expect(parsePack({ ...base, ...patch })).toBeNull();
    }
  });
  it("does not publish private images or badge themes", () => {
    expect(parsePack(amber)).toBeTruthy();
    expect(parsePack(amber, true)).toBeNull();
    const local = { ...base, dashboard: { ...DEFAULT_LAYOUT, theme: null,
      look: { backdrop: { kind: "image", image: "https://example.com/private" } } } };
    expect(parsePack(local)).toBeTruthy();
    expect(parsePack(local, true)).toBeNull();
  });
});
