// This fork: a theme drawn small — its own colours, as a card a fraction of
// its size — and its name as the reader's language says it. Shared by the
// Theme page under Settings and by the site's themes page.
import React from "react";
import { copy } from "../../lib/copy";

/** A theme's name as the pages say it: the ones that come with the app have a name in each language. */
export function themeName(id, fallback) {
  if (id === "sea-salt") return copy("settings.theme.name.sea-salt");
  if (id === "amber") return copy("settings.theme.name.amber");
  if (id === "violet") return copy("settings.theme.name.violet");
  if (id === "sakura") return copy("settings.theme.name.sakura");
  if (id === "graphite") return copy("settings.theme.name.graphite");
  return fallback;
}

/** A page in the theme's colours: a bar, a title and two lines of words, and a button. */
export function ThemePreview({ colours }) {
  return (
    <span
      className="block overflow-hidden rounded-lg border border-oai-gray-200 dark:border-oai-gray-700"
      style={{ background: colours.bg }}
      aria-hidden
    >
      <span className="block border-b" style={{ background: colours.surface, borderColor: colours.muted }}>
        <span className="flex items-center gap-1.5 px-2.5 py-2">
          <span className="h-2 w-2 rounded-full" style={{ background: colours.accent }} />
          <span className="h-1.5 w-8 rounded-full" style={{ background: colours.text, opacity: 0.8 }} />
          <span className="ml-auto h-3 w-3 rounded-full" style={{ background: colours.accent, opacity: 0.25 }} />
        </span>
      </span>
      <span className="flex flex-col gap-1.5 px-2.5 py-2.5">
        <span className="h-1.5 w-3/4 rounded-full" style={{ background: colours.text, opacity: 0.85 }} />
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: colours.text, opacity: 0.4 }} />
        <span className="mt-1 h-4 w-10 rounded-md" style={{ background: colours.accent }} />
      </span>
    </span>
  );
}
