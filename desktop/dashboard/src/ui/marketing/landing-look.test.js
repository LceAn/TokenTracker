import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { landingLook } from "./landing-look.js";
import { LV3_CSS_VARS } from "./v3/palette.js";

// This fork: how the landing page is drawn in each look. The dark look is the
// page as it was drawn, to the letter. The light look marks the page's root,
// and landing-light.css then has to carry every colour of the palette the
// sections name — a variable missing there would leave a section unpainted.

const HERE = dirname(fileURLToPath(import.meta.url));

function sources() {
  const files = readdirSync(HERE, { recursive: true })
    .map(String)
    .filter((file) => /\.(jsx|js|css)$/.test(file) && !/\.test\./.test(file));
  return files.map((file) => ({ file, text: readFileSync(join(HERE, file), "utf8") }));
}

describe("landingLook (this fork)", () => {
  it("keeps the dark look exactly as the page was drawn", () => {
    expect(landingLook("dark")).toEqual({ mode: "dark", className: "text-oai-white dark", style: LV3_CSS_VARS });
  });

  it("marks the page for the light look, and puts no palette of the night on it", () => {
    const look = landingLook("light");
    expect(look.mode).toBe("light");
    expect(look.className).toBe("tt-landing-light");
    expect(look.style).toBeUndefined();
  });

  it("gives the light look every colour the sections name", () => {
    // The galaxy is not drawn by day, so the colours of its orbs are not asked for.
    const named = new Set();
    for (const { file, text } of sources()) {
      if (file.endsWith("landing-light.css") || file.endsWith("TokenGalaxy.jsx")) continue;
      for (const match of text.matchAll(/var\(--lv3-[a-z-]+/g)) named.add(match[0].slice(4));
    }
    expect([...named].sort()).toEqual([
      "--lv3-accent",
      "--lv3-accent-faint",
      "--lv3-accent-ghost",
      "--lv3-accent-soft",
      "--lv3-bg",
      "--lv3-glint",
      "--lv3-line",
      "--lv3-panel",
      "--lv3-scrim",
    ].sort());
    const light = readFileSync(join(HERE, "landing-light.css"), "utf8");
    for (const name of named) {
      expect(light, `${name} is not set for the light look`).toMatch(new RegExp(`${name}\\s*:`));
    }
  });
});
