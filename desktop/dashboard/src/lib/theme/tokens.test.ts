import { describe, expect, it } from "vitest";
// The style sheet's own configuration, to pin what it says a colour is without a theme.
// @ts-expect-error untyped JS module
import tailwindConfig from "../../../tailwind.config.cjs";
// @ts-expect-error untyped JS module
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import { parseHex, srgbToOklch, type Rgb } from "./color";
import { parseTheme, type Theme } from "./schema";
import {
  ACCENT_PRESETS,
  CUSTOM_THEME_ID,
  STEPS,
  expandTheme,
  previewOf,
  themeCss,
  themeFromAccent,
  themeVariables,
  toneOf,
} from "./tokens";

const builtIn = (id: string): Theme => parseTheme(BUILT_IN_THEMES.find((theme: { id: string }) => theme.id === id)).theme as Theme;
// A colour as the functions here take it: every one below is written correctly.
const rgb = (hex: string): Rgb => parseHex(hex) as Rgb;
const lightness = (hex: string) => srgbToOklch(rgb(hex)).l;
const tripletOf = (hex: string) => {
  const { r, g, b } = rgb(hex);
  return `${r} ${g} ${b}`;
};

describe("the style sheet without a theme", () => {
  // What the interface was drawn with, before themes. Each is both the colour
  // and the value its variable falls back to, so nothing changes until a theme is chosen.
  const TODAY = {
    "oai-black": "#0a0a0a",
    "oai-white": "#fafafa",
    white: "#ffffff",
    "oai-brand": "#059669",
    "oai-brand-dark": "#047857",
    "oai-brand-light": "#10b981",
    "oai-forest": "#10b981",
    "oai-forest-dark": "#059669",
    "oai-forest-light": "#34d399",
    "oai-blue": "#059669",
    "oai-blue-dark": "#047857",
    "oai-blue-light": "#10b981",
    "oai-info": "#059669",
  };
  const GRAYS: Record<string, string> = {
    50: "#fafafa", 100: "#f5f5f5", 200: "#e5e5e5", 300: "#d4d4d4", 400: "#a3a3a3", 500: "#737373",
    600: "#525252", 700: "#404040", 800: "#262626", 900: "#171717", 950: "#0a0a0a",
  };
  const BRANDS: Record<string, string> = {
    50: "#ecfdf5", 100: "#d1fae5", 200: "#a7f3d0", 300: "#6ee7b7", 400: "#34d399", 500: "#10b981",
    600: "#059669", 700: "#047857", 800: "#065f46", 900: "#064e3b", 950: "#022c22",
  };
  const themed = (name: string, hex: string) => `rgb(var(--tt-rgb-${name}, ${tripletOf(hex)}) / <alpha-value>)`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const colors = (tailwindConfig as any).theme.extend.colors;
  const oai = colors.oai;

  it("reads every colour that follows a theme from its variable", () => {
    expect(colors.white).toBe(themed("white", TODAY.white));
    expect(oai.black).toBe(themed("oai-black", TODAY["oai-black"]));
    expect(oai.white).toBe(themed("oai-white", TODAY["oai-white"]));
    expect(oai.brand.DEFAULT).toBe(themed("oai-brand-600", TODAY["oai-brand"]));
    expect(oai.brand.dark).toBe(themed("oai-brand-700", TODAY["oai-brand-dark"]));
    expect(oai.brand.light).toBe(themed("oai-brand-500", TODAY["oai-brand-light"]));
    expect(oai.forest).toEqual({
      DEFAULT: themed("oai-brand-500", TODAY["oai-forest"]),
      dark: themed("oai-brand-600", TODAY["oai-forest-dark"]),
      light: themed("oai-brand-400", TODAY["oai-forest-light"]),
      50: themed("oai-brand-50", BRANDS[50]),
    });
    expect(oai.blue).toEqual({
      DEFAULT: themed("oai-brand-600", TODAY["oai-blue"]),
      dark: themed("oai-brand-700", TODAY["oai-blue-dark"]),
      light: themed("oai-brand-500", TODAY["oai-blue-light"]),
      50: themed("oai-brand-50", BRANDS[50]),
    });
    expect(oai.info).toBe(themed("oai-brand-600", TODAY["oai-info"]));
    for (const step of STEPS) {
      expect(oai.gray[step]).toBe(themed(`oai-gray-${step}`, GRAYS[String(step)]));
      expect(oai.brand[step]).toBe(themed(`oai-brand-${step}`, BRANDS[String(step)]));
    }
  });

  it("leaves the colours that mean something on their own alone", () => {
    expect(oai.success).toBe("#10b981");
    expect(oai.warning).toBe("#f59e0b");
    expect(oai.error).toBe("#ef4444");
    expect(oai.amber).toEqual({ DEFAULT: "#f59e0b", dark: "#d97706", light: "#fbbf24", 50: "#fffbeb" });
  });
});

describe("a theme grown into what the page wears", () => {
  it("puts the accent itself where a button takes it, in light; in dark at the lightness a button needs", () => {
    const tokens = expandTheme(builtIn("sea-salt"));
    expect(tokens.light.brand[600]).toBe("#0284c7");
    // The dark accent is lighter than a button can be and still carry white
    // words, so it keeps its hue and its saturation and takes that lightness.
    const darkButton = srgbToOklch(rgb(tokens.dark.brand[600]));
    expect(darkButton.l).toBeGreaterThan(0.6);
    expect(darkButton.l).toBeLessThan(0.675);
    expect(Math.abs(darkButton.h - srgbToOklch(rgb("#38bdf8")).h)).toBeLessThan(3);
    expect(tokens.light.black).toBe("#0f172a");
    expect(tokens.light.white).toBe("#ffffff");
    expect(tokens.light.ink).toBe("#0f172a");
    expect(tokens.light.page).toBe("#f8fafc");
    expect(tokens.light.plainWhite).toBe("#ffffff");
    // Black stays dark and white stays light on a dark page, the way the
    // classes that name them are written; the words and the page are the style sheet's own two names.
    expect(tokens.dark.black).toBe("#0b1120");
    expect(tokens.dark.white).toBe("#e2e8f0");
    expect(tokens.dark.ink).toBe("#e2e8f0");
    expect(tokens.dark.page).toBe("#0b1120");
    // Words on a coloured button stay light in dark, whatever the surface.
    expect(tokens.dark.plainWhite).toBe("#ffffff");
  });

  it("makes each scale one step at a time, for every theme that comes with the app", () => {
    for (const source of BUILT_IN_THEMES) {
      const tokens = expandTheme(parseTheme(source).theme as Theme);
      for (const mode of ["light", "dark"] as const) {
        for (const scale of ["brand", "gray"] as const) {
          const steps = STEPS.map((step) => lightness(tokens[mode][scale][step]));
          for (let index = 1; index < steps.length; index += 1) {
            expect(steps[index], `${source.id} ${mode} ${scale}`).toBeLessThan(steps[index - 1]);
          }
        }
      }
    }
  });

  it("sets the greys where the theme says the page, a card, a border and the dim words are", () => {
    const tokens = expandTheme(builtIn("sakura"));
    // A step's colour has passed through eight bits to a hex, so it sits within a hair's breadth of where it was put.
    const near = (hex: string, of: string) => expect(Math.abs(lightness(hex) - lightness(of))).toBeLessThan(0.02);
    near(tokens.light.gray[50], "#fff8fa");
    near(tokens.light.gray[200], "#f4dfe7");
    near(tokens.light.gray[500], "#8c6876");
    near(tokens.light.gray[950], "#2c1a23");
    near(tokens.dark.gray[950], "#180f15");
    near(tokens.dark.gray[900], "#261a21");
    near(tokens.dark.gray[800], "#3e2c36");
  });

  it("gives an accent too dark or too pale for a button the lightness a button needs", () => {
    const scaleOf = (accent: string) => expandTheme(parseTheme(themeFromAccent({ accent, name: "Ink" })).theme as Theme).light.brand;
    const ink = scaleOf("#111827");
    const steps = STEPS.map((step) => lightness(ink[step]));
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index]).toBeLessThan(steps[index - 1]);
    }
    expect(lightness(ink[600])).toBeGreaterThan(0.44);
    expect(lightness(ink[600])).toBeLessThan(0.46);
    expect(lightness(scaleOf("#fde047")[600])).toBeLessThan(0.675);
    expect(lightness(scaleOf("#fde047")[600])).toBeGreaterThan(0.65);
  });

  it("writes a style sheet that names every variable, for light and for dark", () => {
    const vars = themeVariables(builtIn("amber"));
    for (const mode of ["light", "dark"] as const) {
      for (const step of STEPS) {
        expect(vars[mode][`--tt-rgb-oai-gray-${step}`]).toMatch(/^\d+ \d+ \d+$/);
        expect(vars[mode][`--tt-rgb-oai-brand-${step}`]).toMatch(/^\d+ \d+ \d+$/);
        expect(vars[mode][`--oai-gray-${step}`]).toBe(`rgb(var(--tt-rgb-oai-gray-${step}))`);
        expect(vars[mode][`--brand-${step}`]).toBe(`rgb(var(--tt-rgb-oai-brand-${step}))`);
      }
      expect(vars[mode]["--oai-black"]).toBe("rgb(var(--tt-rgb-ink))");
      expect(vars[mode]["--oai-white"]).toBe("rgb(var(--tt-rgb-page))");
      expect(vars[mode]["--color-white"]).toBe("rgb(var(--tt-rgb-white))");
    }
    // The words and the page of each mode, and black and white as the classes name them.
    expect(vars.light["--tt-rgb-ink"]).toBe("35 28 17");
    expect(vars.light["--tt-rgb-page"]).toBe("253 249 240");
    expect(vars.light["--tt-rgb-oai-black"]).toBe("35 28 17");
    expect(vars.light["--tt-rgb-oai-white"]).toBe("255 255 255");
    expect(vars.dark["--tt-rgb-ink"]).toBe("246 239 226");
    expect(vars.dark["--tt-rgb-page"]).toBe("21 16 10");
    expect(vars.dark["--tt-rgb-oai-black"]).toBe("21 16 10");
    expect(vars.dark["--tt-rgb-oai-white"]).toBe("246 239 226");
    expect(vars.light["--brand-primary"]).toBe("rgb(var(--tt-rgb-oai-brand-600))");
    expect(vars.dark["--brand-primary"]).toBe("rgb(var(--tt-rgb-oai-brand-500))");
    expect(vars.light["--tt-control-tint"]).toBe("rgb(var(--tt-rgb-white))");
    expect(vars.dark["--tt-control-tint"]).toBe("rgb(var(--tt-rgb-oai-gray-700))");
    expect(vars.light["--color-neutral-700"]).toBeUndefined();
    expect(vars.dark["--color-neutral-700"]).toBe("rgb(var(--tt-rgb-oai-gray-700))");

    const css = themeCss(builtIn("amber"));
    expect(css.startsWith("html:root {\n")).toBe(true);
    expect(css).toContain("\nhtml:root.dark {\n");
    expect(css).toContain("  --tt-rgb-oai-brand-600: 217 119 6;\n");
    // The same step in dark is the dark accent's, at its own lightness.
    expect(vars.dark["--tt-rgb-oai-brand-600"]).not.toBe(vars.light["--tt-rgb-oai-brand-600"]);
    // Both blocks end closed, so what follows is never swallowed.
    expect(css.endsWith("}\n")).toBe(true);
  });

  it("draws a preview from a theme's own colours", () => {
    const graphite = builtIn("graphite");
    expect(previewOf(graphite).light).toEqual(graphite.colors.light);
    expect(Object.keys(previewOf(graphite).dark)).toEqual(["accent", "bg", "surface", "text", "muted", "border"]);
  });
});

describe("a theme made from an accent", () => {
  it("is a whole theme, for every accent offered and every tone of grey", () => {
    for (const accent of ACCENT_PRESETS) {
      for (const tone of ["gray", "warm", "cool", "accent"] as const) {
        const theme = themeFromAccent({ accent, tone, name: "Mine" });
        const result = parseTheme(theme);
        expect(result.problems, `${accent} ${tone}`).toEqual([]);
        expect(result.theme?.colors.light.accent).toBe(accent);
        expect(result.theme?.name).toBe("Mine");
      }
    }
  });

  it("takes the dark accent it is given, or makes one lighter than the light one", () => {
    const made = themeFromAccent({ accent: "#0284c7" });
    expect(lightness(made.colors.dark.accent)).toBeGreaterThan(lightness(made.colors.light.accent));
    const given = themeFromAccent({ accent: "#0284c7", accentDark: "#38bdf8" });
    expect(given.colors.dark.accent).toBe("#38bdf8");
    expect(lightness(given.colors.dark.accent)).toBeGreaterThan(lightness(given.colors.light.accent));
  });

  it("falls back on its first accent when given none, and still stands", () => {
    const result = parseTheme(themeFromAccent({ accent: "not a colour", name: "Mine" }));
    expect(result.problems).toEqual([]);
    expect(result.theme?.colors.light.accent).toBe(ACCENT_PRESETS[0]);
  });

  it("tints the greys only as far as the tone asks", () => {
    const chroma = (theme: Theme) => srgbToOklch(rgb(theme.colors.light.border)).c;
    expect(chroma(themeFromAccent({ accent: "#0284c7", tone: "gray" }))).toBeLessThan(0.002);
    expect(chroma(themeFromAccent({ accent: "#0284c7", tone: "warm" }))).toBeGreaterThan(0.008);
    expect(chroma(themeFromAccent({ accent: "#0284c7", tone: "cool" }))).toBeGreaterThan(0.008);
    expect(chroma(themeFromAccent({ accent: "#0284c7", tone: "accent" }))).toBeGreaterThan(0.008);
  });

  it("reads a tone back from the colour of the page", () => {
    expect(toneOf(builtIn("amber"))).toBe("warm");
    expect(toneOf(builtIn("graphite"))).toBe("gray");
    expect(toneOf(themeFromAccent({ accent: "#dc2626", tone: "cool", name: "x" }))).toBe("cool");
    expect(toneOf(themeFromAccent({ accent: "#dc2626", tone: "accent", name: "x" }))).toBe("accent");
    expect(themeFromAccent({ accent: "#dc2626", name: "x" }).id).toBe(CUSTOM_THEME_ID);
  });
});
