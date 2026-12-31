import { describe, expect, it } from "vitest";
// @ts-expect-error untyped JS module
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { DEFAULT_GLASS, parseTheme, parseThemeText, serializeTheme, type Theme } from "./schema";
import {
  DEFAULT_LOOK,
  LOOK_STORAGE_KEY,
  liquidOf,
  lookCss,
  lookOf,
  lookVariables,
  mergeLook,
  opticsOf,
  parseLookValue,
  wornTheme,
  withLiquid,
} from "./look";

const builtIn = (id: string): Theme => parseTheme(BUILT_IN_THEMES.find((theme: { id: string }) => theme.id === id)).theme as Theme;

describe("the look of the page (this fork)", () => {
  it("is the default one without a theme, and the theme's own with one", () => {
    expect(lookOf(null)).toBe(DEFAULT_LOOK);
    const theme = builtIn("amber");
    expect(lookOf(theme)).toEqual({ glass: DEFAULT_GLASS, shape: { radius: 1 }, backdrop: { kind: "none", image: "" } });
    const worn = parseTheme({ ...theme, glass: { transparency: 0.6, blur: 0 }, shape: { radius: 1.5 }, backdrop: { kind: "aurora" } }).theme as Theme;
    expect(lookOf(worn)).toEqual({
      glass: { ...DEFAULT_GLASS, transparency: 0.6, blur: 0 },
      shape: { radius: 1.5 },
      backdrop: { kind: "aurora", image: "" },
    });
  });

  it("reads back what was kept, whole or not at all", () => {
    expect(parseLookValue({ glass: { transparency: 0.5 }, backdrop: { kind: "aurora" } })).toEqual({
      glass: { ...DEFAULT_GLASS, transparency: 0.5 },
      shape: { radius: 1 },
      backdrop: { kind: "aurora", image: "" },
    });
    // A previously saved look with no backdrop key predates the new welcome wallpaper.
    expect(parseLookValue({})).toEqual({ ...DEFAULT_LOOK, backdrop: { kind: "none", image: "" } });
    expect(parseLookValue({ backdrop: { kind: "dunes" } })).toEqual(DEFAULT_LOOK);
    expect(parseLookValue({ glass: { blur: "lots" } })).toBeNull();
    expect(parseLookValue({ backdrop: { kind: "video" } })).toBeNull();
    expect(parseLookValue("glass")).toBeNull();
    expect(parseLookValue(null)).toBeNull();
  });

  it("changes each section on its own, and leaves the rest as it was", () => {
    const base = lookOf(parseTheme({ ...builtIn("violet"), glass: { blur: 30 }, shape: { radius: 0.5 } }).theme as Theme);
    const changed = mergeLook(base, { glass: { transparency: 0.7 }, backdrop: { kind: "image", image: "https://example.com/a.png" } });
    expect(changed.glass).toEqual({ ...DEFAULT_GLASS, blur: 30, transparency: 0.7 });
    expect(changed.shape).toEqual({ radius: 0.5 });
    expect(changed.backdrop).toEqual({ kind: "image", image: "https://example.com/a.png" });
    expect(base.glass.transparency).toBe(DEFAULT_GLASS.transparency);
  });

  it("gives a theme out with the look it is worn with, its colours as they were", () => {
    const theme = builtIn("sakura");
    const look = mergeLook(lookOf(theme), { glass: { blur: 40, controls: false }, shape: { radius: 1.25 } });
    const worn = wornTheme(theme, look);
    expect(worn.colors).toEqual(theme.colors);
    expect(worn.glass).toEqual({ ...DEFAULT_GLASS, blur: 40, controls: false });
    expect(worn.shape).toEqual({ radius: 1.25 });
    // What is given out stands as a theme when it comes back in.
    expect(parseThemeText(serializeTheme(worn)).problems).toEqual([]);
    expect(LOOK_STORAGE_KEY).not.toBe("tokentracker-theme-schema.v1");
  });

  it("moves the liquid of the controls together, and reads it back from the bend", () => {
    const strong = withLiquid(DEFAULT_LOOK, 1.6);
    expect(strong.glass.refraction).toBe(1.6);
    expect(strong.glass.rim).toBe(1.6);
    expect(strong.glass.light).toBe(1.6);
    expect(strong.glass.dispersion).toBeCloseTo(1.6 * DEFAULT_GLASS.dispersion, 5);
    expect(liquidOf(strong)).toBe(1.6);
    // Never past what the format allows, and the rest of the glass as it was.
    expect(withLiquid(DEFAULT_LOOK, 9).glass.dispersion).toBeLessThanOrEqual(0.5);
    expect(withLiquid(DEFAULT_LOOK, 9).glass.refraction).toBe(2);
    expect(withLiquid(DEFAULT_LOOK, 0).glass.blur).toBe(DEFAULT_GLASS.blur);
  });

  it("hands the glass kit nothing while the liquid is the default one", () => {
    expect(opticsOf(DEFAULT_LOOK)).toBeNull();
    expect(opticsOf(lookOf(builtIn("graphite")))).toBeNull();
    expect(opticsOf(withLiquid(DEFAULT_LOOK, 1.4))).toEqual({ refraction: 1.4, dispersion: 0.168, rim: 1.4, light: 1.4 });
    // The frost and the transparency are the surfaces', and do not reach the controls.
    expect(opticsOf(mergeLook(DEFAULT_LOOK, { glass: { blur: 40, transparency: 0.9 } }))).toBeNull();
  });

  it("writes the window's tint as it was painted before themes, at the default look", () => {
    const vars = lookVariables(DEFAULT_LOOK);
    expect(vars["--tt-glass-alpha"]).toBe("0.35");
    expect(vars["--tt-glass-blur"]).toBe("18px");
    expect(vars["--tt-glass-sat"]).toBe("1.3");
    expect(vars["--tt-radius"]).toBe("1");
    expect(vars["--tt-window-tint-dark"]).toBe("0.72");
    expect(vars["--tt-window-tint-light"]).toBe("0.55");
    expect(vars["--tt-window-blur"]).toBe("28px");
    expect(vars["--tt-window-sat"]).toBe("135%");
    expect(vars["--radius-xl"]).toBe("calc(16px * var(--tt-radius))");
    // Clearer at every step, and written shortly.
    const clear = lookVariables(mergeLook(DEFAULT_LOOK, { glass: { transparency: 0.37, blur: 0, saturation: 1 } }));
    expect(clear["--tt-window-tint-dark"]).toBe("0.704");
    expect(clear["--tt-window-tint-light"]).toBe("0.5243");
    expect(clear["--tt-window-blur"]).toBe("0px");
    expect(clear["--tt-window-sat"]).toBe("103.8462%");
    const opaque = lookVariables(mergeLook(DEFAULT_LOOK, { glass: { transparency: 0 } }));
    expect(opaque["--tt-window-tint-dark"]).toBe("1");
    expect(opaque["--tt-window-tint-light"]).toBe("1");
    // And never quite clear at the other end: the sidebar's words sit on the tint alone.
    const clearest = lookVariables(mergeLook(DEFAULT_LOOK, { glass: { transparency: 0.9 } }));
    expect(clearest["--tt-window-tint-dark"]).toBe("0.28");
    expect(clearest["--tt-window-tint-light"]).toBe("0.1");
  });

  it("comes as one block on the root, closed at the end", () => {
    const css = lookCss(DEFAULT_LOOK);
    expect(css.startsWith("html:root {\n")).toBe(true);
    expect(css).toContain("  --tt-glass-alpha: 0.35;\n");
    expect(css.endsWith("}\n")).toBe(true);
    expect(css).not.toContain("html:root.dark");
  });
});
