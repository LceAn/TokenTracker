import React from "react";
import { Link } from "react-router-dom";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";

// The mark that says which build this is, in the brand's green. A tint, so it
// sits on the Mac sidebar's glass the same way as on the plain background.
const editionClass = (glassChrome) => cn(
  "tt-sidebar-brand-badge inline-flex shrink-0 items-center whitespace-nowrap rounded border px-1.5 text-[10px] font-semibold leading-4",
  glassChrome
    ? "border-oai-brand-500/30 bg-oai-brand-500/10 text-oai-brand-700 dark:text-oai-brand-300"
    : "border-oai-brand-600/25 bg-oai-brand-50 text-oai-brand-700 dark:border-oai-brand-400/25 dark:bg-oai-brand-500/10 dark:text-oai-brand-300",
);

/**
 * The app's mark at the top of the navigation: its icon and name, and beside
 * the name the one that tells this build apart, the community edition. Where
 * the words are long the edition goes under the name instead of squeezing it.
 * Collapsed, the icon stays and says both on hover.
 */
export function SidebarBrand({ collapsed = false, glassChrome = false, className }) {
  const name = copy("shared.app_name");
  const edition = copy("nav.brand.edition");
  const label = copy("nav.brand.label", { name, edition });
  return (
    <Link
      to="/landing"
      aria-label={label}
      title={copy("nav.brand.title")}
      className={cn(
        "tt-sidebar-brand no-underline rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500",
        collapsed ? "flex h-9 w-9 shrink-0 items-center justify-center" : "flex min-w-0 items-center gap-2",
        className,
      )}
    >
      <img
        src="/app-icon.png"
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 shrink-0 rounded-lg"
      />
      {!collapsed && (
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <span className="truncate text-[13px] font-semibold leading-4 text-oai-gray-900 dark:text-oai-gray-200">
            {name}
          </span>
          <span className={editionClass(glassChrome)}>{edition}</span>
        </span>
      )}
    </Link>
  );
}
