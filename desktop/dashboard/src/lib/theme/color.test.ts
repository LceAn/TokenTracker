import { describe, expect, it } from "vitest";
import { contrastRatio, luminance, oklchToHex, parseHex, srgbToOklch, toHex, type Rgb } from "./color";

// A colour as the functions here take it: every one below is written correctly.
const rgb = (hex: string): Rgb => parseHex(hex) as Rgb;

describe("theme colour arithmetic", () => {
  it("reads a colour written with six or three digits, and nothing else", () => {
    expect(parseHex("#0a0a0a")).toEqual({ r: 10, g: 10, b: 10 });
    expect(parseHex("#ABC")).toEqual({ r: 170, g: 187, b: 204 });
    expect(parseHex("  #059669 ")).toEqual({ r: 5, g: 150, b: 105 });
    for (const bad of ["059669", "#0596", "#05966900", "rgb(1, 2, 3)", "oklch(50% 0.1 200)", "", null, 42]) {
      expect(parseHex(bad)).toBeNull();
    }
  });

  it("writes back what it read", () => {
    expect(toHex({ r: 5, g: 150, b: 105 })).toBe("#059669");
    expect(toHex({ r: 300, g: -5, b: 127.6 })).toBe("#ff0080");
  });

  it("goes to OKLCH and back without losing a colour", () => {
    for (const hex of ["#ffffff", "#000000", "#fafafa", "#059669", "#d97757", "#38bdf8", "#111827", "#231c11"]) {
      const back = oklchToHex(srgbToOklch(rgb(hex)));
      const a = rgb(hex);
      const b = parseHex(back) as Rgb;
      expect(Math.abs(a.r - b.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(a.g - b.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(a.b - b.b)).toBeLessThanOrEqual(1);
    }
  });

  it("knows white from black, and how far apart they are", () => {
    const white = srgbToOklch(rgb("#ffffff"));
    const black = srgbToOklch(rgb("#000000"));
    expect(white.l).toBeGreaterThan(0.999);
    expect(white.c).toBeLessThan(0.0001);
    expect(black.l).toBeLessThan(0.0001);
    expect(contrastRatio(rgb("#ffffff"), rgb("#000000"))).toBeCloseTo(21, 0);
    expect(contrastRatio(rgb("#777777"), rgb("#777777"))).toBe(1);
    expect(luminance(rgb("#ffffff"))).toBeCloseTo(1, 5);
  });

  it("brings a colour from outside the screen's range back by taking colour off it, not lightness", () => {
    const far = { l: 0.7, c: 0.4, h: 40 };
    const back = parseHex(oklchToHex(far)) as Rgb;
    for (const channel of [back.r, back.g, back.b]) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
    const measured = srgbToOklch(back);
    expect(Math.abs(measured.l - far.l)).toBeLessThan(0.02);
    expect(measured.c).toBeLessThan(far.c);
    expect(Math.abs(((measured.h - far.h + 540) % 360) - 180)).toBeLessThan(180.5);
  });
});
