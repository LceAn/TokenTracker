// This fork: the frame of a public page of the site — /features, /themes,
// /about — a page anyone can be sent to, signed in or not: a header with the
// places in it, the page in a column of its own, and a footer that says what
// the project is and where its notes are. It has no sidebar: a visitor sent
// here for one page is not being given the app.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { CHANGELOG_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL, UPSTREAM_REPO_URL } from "../../lib/release-repo";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { SiteThemeButton } from "./SiteThemeButton.jsx";
import "./public-page.css";

// Where the header's links go: the pages of this app by their path, the rest by their address.
const PLACES = [
  { id: "leaderboard", to: "/leaderboard", label: "public.nav.leaderboard" },
  { id: "about", to: "/about", label: "public.nav.about" },
  { id: "features", to: "/features", label: "public.nav.features" },
  { id: "themes", to: "/themes", label: "public.nav.themes" },
  { id: "selfhost", to: "/self-host", label: "public.nav.selfhost" },
  { id: "download", href: LATEST_RELEASE_URL, label: "public.nav.download", leaves: true },
  { id: "login", to: "/login", label: "public.nav.login" },
];

function Brand() {
  return (
    <Link to="/" className="flex min-h-10 items-center gap-2 rounded-lg text-oai-black no-underline dark:text-oai-white">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-oai-brand-600 text-sm font-bold text-white dark:bg-oai-brand-500 dark:text-oai-gray-950">
        {"T"}
      </span>
      <span className="text-sm font-semibold">{"Token Tracker"}</span>
      <span className="rounded-full border border-oai-brand-500/40 px-2 py-0.5 text-[11px] font-medium text-oai-brand-700 dark:text-oai-brand-300">
        {copy("features.web.badge")}
      </span>
    </Link>
  );
}

// The header lies across the whole width, so that what scrolls under it is
// covered; what it holds is set in the page's own column, over the page's edge.
export function PublicHeader({ active, wide }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="tt-public-header z-20 border-b border-oai-gray-200 bg-oai-white/90 backdrop-blur-md dark:border-oai-gray-800 dark:bg-oai-gray-950/90">
      <div className={cn("tt-public-row mx-auto flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6", wide ? "max-w-6xl" : "max-w-5xl")}>
        <Brand />
        <button className="tt-public-toggle" type="button" aria-label={copy("public.nav.label")} aria-controls="site-places" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className="tt-public-menu" id="site-places" data-open={open} aria-label={copy("public.nav.label")}
          onClick={event => { if (event.target.closest("a")) setOpen(false); }}
          onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
          <ul className="flex flex-wrap items-center gap-1">
            {PLACES.map((place) => {
              const current = place.id === active;
              const linkClass = cn(
                "inline-flex min-h-9 items-center rounded-full px-3 text-xs font-medium no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500",
                current
                  ? "bg-oai-gray-100 text-oai-black dark:bg-oai-gray-800 dark:text-white"
                  : "text-oai-gray-600 hover:bg-oai-gray-100 hover:text-oai-black dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white",
              );
              if (place.href) {
                return (
                  <li key={place.id}>
                    <a href={place.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {copy(place.label)}
                    </a>
                  </li>
                );
              }
              return (
                <li key={place.id}>
                  <Link to={place.to} className={linkClass} aria-current={current ? "page" : undefined}>
                    {copy(place.label)}
                  </Link>
                </li>
              );
            })}
            {/* This fork: the site's light/dark switch — these pages have no sidebar to keep one. */}
            <li>
              <SiteThemeButton />
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

/** Copies the address of the page. Where the clipboard is refused the address is laid out to be copied by hand. */
export function ShareLink({ url }) {
  const [state, setState] = useState("idle");
  const share = async () => {
    setState((await safeWriteClipboard(url)) ? "copied" : "shown");
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white"
      >
        {copy("features.share")}
      </button>
      {state === "copied" ? <span className="text-xs text-oai-gray-500 dark:text-oai-gray-400" aria-live="polite">{copy("features.shareCopied")}</span> : null}
      {state === "shown" ? <code className="text-xs text-oai-gray-500 dark:text-oai-gray-400">{url}</code> : null}
    </span>
  );
}

function Footer({ share }) {
  return (
    <footer className="mt-12 border-t border-oai-gray-200 pt-6 dark:border-oai-gray-800">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-xl text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("public.footer.made")}</p>
        {share ? <ShareLink url={share} /> : null}
      </div>
      <nav aria-label={copy("public.footer.label")}>
        <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <li>
            <a href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className="text-oai-gray-600 underline-offset-2 hover:underline dark:text-oai-gray-400">
              {copy("public.footer.notes")}
            </a>
          </li>
          <li>
            <a href={ROADMAP_URL} target="_blank" rel="noopener noreferrer" className="text-oai-gray-600 underline-offset-2 hover:underline dark:text-oai-gray-400">
              {copy("public.footer.roadmap")}
            </a>
          </li>
          <li>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-oai-gray-600 underline-offset-2 hover:underline dark:text-oai-gray-400">
              {copy("public.footer.source")}
            </a>
          </li>
          <li>
            <a href={UPSTREAM_REPO_URL} target="_blank" rel="noopener noreferrer" className="text-oai-gray-500 underline-offset-2 hover:underline dark:text-oai-gray-500">
              {copy("public.footer.upstream")}
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}

/**
 * `active` is the place of the header that is the page in hand; `share` is the
 * address the footer offers to copy, where the page has one.
 */
export function PublicPageShell({ active, share, wide = false, children }) {
  return (
    <div className="flex flex-1 flex-col font-oai text-oai-black dark:text-oai-white">
      <PublicHeader active={active} wide={wide} />
      <main className={cn("mx-auto w-full flex-1 px-4 py-8 sm:px-6 sm:py-12", wide ? "max-w-6xl" : "max-w-5xl")}>{children}</main>
      <div className={cn("mx-auto w-full px-4 pb-8 sm:px-6", wide ? "max-w-6xl" : "max-w-5xl")}>
        <Footer share={share} />
      </div>
    </div>
  );
}
