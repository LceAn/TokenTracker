// Colour arithmetic for themes (tt-theme/v1), in OKLCH: a theme names six
// colours and a whole scale is grown from each, and a scale is even in
// lightness only when it is stepped in a perceptual space. Pure functions, no
// dependency, nothing read from the page.

export type Oklch = { l: number; c: number; h: number };
export type Rgb = { r: number; g: number; b: number };

const MIN_HEX = /^#[0-9a-f]{3}$/i;
const FULL_HEX = /^#[0-9a-f]{6}$/i;

/** Three digits after a hash, or six: a colour as a theme writes it. Anything else is not a colour here. */
export function parseHex(value: unknown): Rgb | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const full = MIN_HEX.test(text)
    ? `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`
    : text;
  if (!FULL_HEX.test(full)) return null;
  return {
    r: parseInt(full.slice(1, 3), 16),
    g: parseInt(full.slice(3, 5), 16),
    b: parseInt(full.slice(5, 7), 16),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const part = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

function toLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toSrgb(value: number): number {
  const c = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return c * 255;
}

export function srgbToOklch({ r, g, b }: Rgb): Oklch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b2 = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(a * a + b2 * b2);
  let h = c < 1e-6 ? 0 : (Math.atan2(b2, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

function inGamut({ r, g, b }: Rgb): boolean {
  return r >= -0.5 && r <= 255.5 && g >= -0.5 && g <= 255.5 && b >= -0.5 && b <= 255.5;
}

/**
 * To sRGB. A colour outside the sRGB cube is brought back by taking chroma
 * off it, which keeps its lightness and hue; if none is left in, the channels
 * are clipped.
 */
export function oklchToRgb({ l, c, h }: Oklch): Rgb {
  const rad = (h * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const of = (chroma: number): Rgb => {
    const a = chroma * cos;
    const b = chroma * sin;
    const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = l - 0.0894841775 * a - 1.291485548 * b;
    const ll = l_ ** 3;
    const mm = m_ ** 3;
    const ss = s_ ** 3;
    return {
      r: toSrgb(4.0767416621 * ll - 3.3077115913 * mm + 0.2309699292 * ss),
      g: toSrgb(-1.2684380046 * ll + 2.6097574011 * mm - 0.3413193965 * ss),
      b: toSrgb(-0.0041960863 * ll - 0.7034186147 * mm + 1.707614701 * ss),
    };
  };
  let chroma = Math.max(0, c);
  let rgb = of(chroma);
  for (let step = 0; step < 40 && !inGamut(rgb); step += 1) {
    chroma *= 0.9;
    rgb = of(chroma);
  }
  return { r: Math.min(255, Math.max(0, rgb.r)), g: Math.min(255, Math.max(0, rgb.g)), b: Math.min(255, Math.max(0, rgb.b)) };
}

export function oklchToHex(colour: Oklch): string {
  return toHex(oklchToRgb(colour));
}

/** Luminance as WCAG works it out, from 0 to 1. */
export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** How many times lighter the lighter of two colours is than the other; 1 when they are the same. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The hue to give the greys of a theme that names none: that of its background, or of its accent when the background is grey. */
export function neutralHue(background: Oklch, accent: Oklch): Oklch {
  return background.c >= 0.004 ? background : { ...background, c: 0, h: accent.h };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
