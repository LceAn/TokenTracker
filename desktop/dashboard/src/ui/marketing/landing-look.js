// This fork: how the landing page is drawn in each look. The page was drawn
// for a dark sky alone: its root carried the dark class and that sky's
// palette whatever the theme said, so a reader who turned the dark off — or
// whose system was set to light — had the home page dark all the same.
//
// In the dark look nothing changes. In the light look the root carries the
// mark landing-light.css reads instead: that file gives the page a light
// palette and reads the few utilities the sections use for "ink", "the light
// of a button" and "the sky" the other way round, so no section changes.
import { LV3_CSS_VARS } from "./v3/palette.js";

export function landingLook(resolvedTheme) {
  if (resolvedTheme === "dark") {
    return { mode: "dark", className: "text-oai-white dark", style: LV3_CSS_VARS };
  }
  return { mode: "light", className: "tt-landing-light", style: undefined };
}
