import { describe, expect, it } from "vitest";
// @ts-expect-error untyped JS module
import { BUILT_IN_THEMES } from "../../content/themes/built-ins.js";
import {
  DEFAULT_BACKDROP,
  DEFAULT_GLASS,
  DEFAULT_SHAPE,
  isTheme,
  parseTheme,
  parseThemeText,
  serializeTheme,
  type Theme,
} from "./schema";

// The same theme, small: what everything else here starts from.
const base = (): Theme => JSON.parse(JSON.stringify(BUILT_IN_THEMES[0]));
const problemsOf = (value: unknown) => parseTheme(value).problems;

describe("theme format: what is accepted", () => {
  it("takes a theme as it is written, and gives back the same one", () => {
    const theme = parseTheme(base()).theme as Theme;
    const result = parseTheme(JSON.parse(serializeTheme(theme)));
    expect(result.problems).toEqual([]);
    expect(result.theme).toEqual(theme);
    expect(isTheme(theme)).toBe(true);
  });

  it("fills in what a theme leaves out, and keeps nothing it does not name", () => {
    const { theme, problems } = parseTheme({
      schema: "tt-theme/v1", id: "small-one", name: "  Small  ",
      colors: BUILT_IN_THEMES[0].colors, later: { anything: true },
    });
    expect(problems).toEqual([]);
    expect(theme?.name).toBe("Small");
    expect(theme?.author).toBe("");
    expect(theme?.version).toBe(1);
    expect(theme?.glass).toEqual(DEFAULT_GLASS);
    expect(theme?.shape).toEqual(DEFAULT_SHAPE);
    expect(theme?.backdrop).toEqual(DEFAULT_BACKDROP);
    expect(theme?.unlock).toBeNull();
    expect(theme && "later" in theme).toBe(false);
    // And in the glass section too: only the fields of the format.
    expect(parseTheme({ ...base(), glass: { blur: 12, extra: 1 } }).theme?.glass).toEqual({ ...DEFAULT_GLASS, blur: 12 });
  });

  it("writes a colour with three digits or capitals as six small ones", () => {
    const theme = base();
    theme.colors.light.accent = "#ABC";
    expect(parseTheme(theme).theme?.colors.light.accent).toBe("#aabbcc");
  });
});

describe("theme format: what is refused, and why", () => {
  it("refuses what is not an object, in a file or in a paste", () => {
    expect(parseTheme(null).problems).toEqual([{ path: "", reason: "object" }]);
    expect(parseTheme([]).problems[0].reason).toBe("object");
    expect(parseThemeText("not json").problems).toEqual([{ path: "", reason: "object" }]);
    expect(parseThemeText("42").problems[0].reason).toBe("object");
  });

  it("names the field and the matter for each problem", () => {
    const theme = base();
    expect(problemsOf({ ...theme, schema: "tt-theme/v2" })).toEqual([{ path: "schema", reason: "schema" }]);
    expect(problemsOf({ ...theme, id: "Sea Salt" })).toEqual([{ path: "id", reason: "id" }]);
    expect(problemsOf({ ...theme, id: "" })).toEqual([{ path: "id", reason: "id" }]);
    expect(problemsOf({ ...theme, name: "x".repeat(41) })).toEqual([{ path: "name", reason: "name" }]);
    expect(problemsOf({ ...theme, name: "   " })).toEqual([{ path: "name", reason: "name" }]);
    expect(problemsOf({ ...theme, author: "x".repeat(61) })).toEqual([{ path: "author", reason: "text" }]);
    expect(problemsOf({ ...theme, version: 0 })).toEqual([{ path: "version", reason: "version" }]);
  });

  it("refuses a colour that is not one, and one that is missing", () => {
    const theme = base();
    theme.colors.light.accent = "rgb(1, 2, 3)";
    expect(problemsOf(theme)).toEqual([{ path: "colors.light.accent", reason: "color" }]);
    const without = base();
    delete (without.colors.dark as Record<string, unknown>).border;
    expect(problemsOf(without)).toEqual([{ path: "colors.dark.border", reason: "missing" }]);
    expect(problemsOf({ ...theme, colors: {} }).map((problem) => problem.path)).toEqual([
      "colors.light.accent", "colors.light.bg", "colors.light.surface", "colors.light.text", "colors.light.muted", "colors.light.border",
      "colors.dark.accent", "colors.dark.bg", "colors.dark.surface", "colors.dark.text", "colors.dark.muted", "colors.dark.border",
    ]);
    expect(problemsOf({ ...theme, colors: "blue" })).toEqual([{ path: "colors", reason: "object" }]);
  });

  it("refuses words that could not be made out on their own background, and not ones that are merely dim", () => {
    const theme = base();
    theme.colors.dark.text = theme.colors.dark.bg;
    expect(problemsOf(theme)).toEqual([
      { path: "colors.dark.bg", reason: "contrast" },
      { path: "colors.dark.surface", reason: "contrast" },
    ]);
    const tooDim = base();
    tooDim.colors.light.text = "#b0b8c4";
    expect(problemsOf(tooDim)).toEqual([
      { path: "colors.light.bg", reason: "contrast" },
      { path: "colors.light.surface", reason: "contrast" },
    ]);
    const dim = base();
    dim.colors.light.text = "#475569";
    expect(problemsOf(dim)).toEqual([]);
  });

  it("checks the glass, the shape, the backdrop and the unlock, each by its own rules", () => {
    const of = (patch: Record<string, unknown>) => problemsOf({ ...base(), ...patch });
    expect(of({ glass: 3 })).toEqual([{ path: "glass", reason: "object" }]);
    expect(of({ glass: { transparency: 5 } })).toEqual([{ path: "glass.transparency", reason: "range" }]);
    expect(of({ glass: { blur: "lots" } })).toEqual([{ path: "glass.blur", reason: "number" }]);
    expect(of({ glass: { controls: "yes" } })).toEqual([{ path: "glass.controls", reason: "boolean" }]);
    expect(of({ shape: { radius: 3 } })).toEqual([{ path: "shape.radius", reason: "range" }]);
    expect(of({ shape: { radius: "round" } })).toEqual([{ path: "shape.radius", reason: "number" }]);
    // A field the format no longer names is left alone, so a theme written with it still loads.
    expect(of({ shape: { radius: 1, density: "compact" } })).toEqual([]);
    expect(of({ backdrop: { kind: "video" } })).toEqual([{ path: "backdrop.kind", reason: "choice" }]);
    expect(of({ backdrop: { kind: "image", image: "javascript:alert(1)" } })).toEqual([{ path: "backdrop.image", reason: "image" }]);
    expect(of({ backdrop: { kind: "image", image: "https://example.com/a.jpg" } })).toEqual([]);
    expect(of({ backdrop: { kind: "image", image: `data:image/png;base64,${"A".repeat(2_000_001)}` } }))
      .toEqual([{ path: "backdrop.image", reason: "image" }]);
    expect(of({ unlock: { badge: "Not An Id", tier: 1 } })).toEqual([{ path: "unlock.badge", reason: "unlock" }]);
    expect(of({ unlock: { badge: "veteran", tier: -1 } })).toEqual([{ path: "unlock.tier", reason: "unlock" }]);
    expect(parseTheme({ ...base(), unlock: { badge: "veteran" } }).theme?.unlock).toEqual({ badge: "veteran", tier: 0 });
  });

  it("gives no theme when anything is wrong, and lists everything that is", () => {
    const result = parseTheme({ schema: "tt-theme/v9", id: "ok-id", name: "", colors: {} });
    expect(result.theme).toBeNull();
    expect(result.problems.map((problem) => problem.path)).toEqual([
      "schema", "name",
      "colors.light.accent", "colors.light.bg", "colors.light.surface", "colors.light.text", "colors.light.muted", "colors.light.border",
      "colors.dark.accent", "colors.dark.bg", "colors.dark.surface", "colors.dark.text", "colors.dark.muted", "colors.dark.border",
    ]);
    expect(isTheme({ id: "x" })).toBe(false);
  });
});
