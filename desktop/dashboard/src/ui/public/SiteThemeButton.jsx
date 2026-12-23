// This fork: the light/dark switch of the site's pages. The pages of the site
// have no sidebar, where the app keeps its own switch, so a visitor — signed
// in or not — could not turn the dark off when the system was set to it. One
// press turns the site to the other look, and the app with it: both read the
// one choice the ThemeProvider keeps.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every word of
// the page comes from the copy registry.
import React from "react";
import { Moon, Sun } from "lucide-react";
import { copy } from "../../lib/copy";
import { useTheme } from "../../hooks/useTheme.js";
import { cn } from "../../lib/cn";

const BUTTON = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500";
// How the button is drawn on the page it stands in.
const TONE = {
  // The site's pages, light or dark as the theme says.
  page: "text-oai-gray-600 hover:bg-oai-gray-100 hover:text-oai-black dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white",
  // The landing page, whose header links have their own colours (the page's light look reads them its own way in landing-light.css).
  sky: "text-oai-gray-400 hover:bg-oai-gray-100 hover:text-white dark:hover:bg-oai-gray-800",
};

/** `tone` is "page" on the site's pages and "sky" in the landing page's header. */
export function SiteThemeButton({ tone = "page", className }) {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const label = copy(dark ? "public.theme.toLight" : "public.theme.toDark");
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      data-theme-toggle={dark ? "dark" : "light"}
      className={cn(BUTTON, TONE[tone] || TONE.page, className)}
    >
      {/* What pressing it brings: the sun on a dark page, the moon on a light one. */}
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
