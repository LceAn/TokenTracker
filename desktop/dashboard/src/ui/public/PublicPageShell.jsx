import React, { useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, Languages, Menu, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { CHANGELOG_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL, UPSTREAM_REPO_URL, ISSUES_URL } from "../../lib/release-repo";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { SiteThemeButton } from "./SiteThemeButton.jsx";
import { SiteContext } from "./SiteContext.jsx";
import "./public-page.css";

const PLACES = [
  ["features", "/features"], ["themes", "/themes"], ["community", "/community"],
  ["leaderboard", "/leaderboard"], ["selfhost", "/self-host"], ["about", "/about"],
];

function Brand() {
  const { signedIn, hosted } = useContext(SiteContext);
  return (
    <Link to={signedIn && hosted ? "/landing" : "/"} className="tt-pub-brand">
      <img src="/favicon-32.png" width="28" height="28" alt="" />
      <span>{copy("shared.app_name")}</span>
    </Link>
  );
}

const languages = [
  ["zh", "简体中文"], ["zh-TW", "繁體中文"], ["en", "English"],
  ["ja", "日本語"], ["ko", "한국어"], ["fr", "Français"], ["de", "Deutsch"],
];

function LanguageMenu() {
  const { setLocale, resolvedLocale } = useContext(SiteContext);
  if (!setLocale) return null;
  return (
    <label className="tt-pub-language">
      <Languages aria-hidden size={17} />
      <select aria-label={copy("public.nav.language")} value={resolvedLocale} onChange={event => setLocale(event.target.value)}>
        {languages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}

export function PublicHeader({ active }) {
  const [open, setOpen] = useState(false);
  const button = useRef(null);
  const { signedIn } = useContext(SiteContext);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  function close(event) {
    if (open && event.key === "Escape") {
      setOpen(false);
      button.current?.focus();
    }
  }
  return (
    <header className="tt-public-header tt-site" onKeyDown={close}>
      <div className="tt-public-row">
        <Brand />
        <button ref={button} className="tt-public-toggle" type="button" aria-label={copy("public.nav.label")}
          aria-controls="site-places" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav className="tt-public-menu" id="site-places" data-open={open} aria-label={copy("public.nav.label")}
          onClick={event => { if (event.target.closest("a")) setOpen(false); }}>
          <ul>
            {PLACES.map(([id,to]) => (
              <li key={id}>
                <Link to={to} aria-current={active === id || pathname === to ? "page" : undefined}>
                  {copy(`public.nav.${id}`)}
                </Link>
              </li>
            ))}
            <li><a href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer">{copy("public.nav.download")}<ArrowUpRight size={13} aria-hidden /></a></li>
          </ul>
        </nav>
        <div className="tt-pub-controls">
          <LanguageMenu />
          <SiteThemeButton />
          <Link className="tt-pub-sign" to={signedIn ? "/dashboard" : "/login"}>
            {signedIn ? copy("public.nav.dashboard") : copy("public.nav.login")}
          </Link>
        </div>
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


const resources = [
  [REPO_URL, "public.footer.source"], [ISSUES_URL, "public.footer.feedback"],
  [CHANGELOG_URL, "public.footer.notes"], [ROADMAP_URL, "public.footer.roadmap"],
  [UPSTREAM_REPO_URL, "public.footer.upstream"],
];

function Footer({ share }) {
  return (
    <footer className="tt-pub-footer">
      <div className="tt-pub-info">
        <Brand />
        <p>{copy("public.footer.made")}</p>
        {share ? <ShareLink url={share} /> : null}
      </div>
      <nav aria-label={copy("public.footer.label")}>
        {resources.map(([href,label]) => (
          <a key={href} target="_blank" rel="noopener noreferrer" href={href}>{copy(label)}</a>
        ))}
      </nav>
      <nav aria-label={copy("public.footer.service")}>
        <Link to="/service-status">{copy("home.status")}</Link>
        <Link to="/reset-radar">{copy("tools.nav.reset_radar")}</Link>
        <Link to="/ip-check">{copy("home.network")}</Link>
        <a href="/privacy.html">{copy("landing.v2.nav.privacy")}</a>
        <a href="/terms.html">{copy("legal.nav.terms")}</a>
        <a href="/pricing.html">{copy("legal.nav.pricing")}</a>
      </nav>
    </footer>
  );
}

export function PublicPageShell({ active, share, wide = false, children }) {
  const page = useRef(null);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!active) return;
    const link = document.querySelector('link[rel="canonical"]');
    const oldUrl = link?.href;
    const oldTitle = document.title;
    const label = active === "home" ? copy("home.label") : copy(`public.nav.${active}`);
    document.title = label + " · " + copy("shared.app_name");
    if (link) link.href = window.location.origin + (active === "home" ? "/" : pathname);
    return () => {
      document.title = oldTitle;
      if (link && oldUrl) link.href = oldUrl;
    };
  }, [active, pathname]);
  useEffect(() => {
    const section = hash && document.getElementById(hash.slice(1));
    if (section) section.scrollIntoView?.({ block: "start" });
    else if (page.current) {
      if (page.current.parentElement) page.current.parentElement.scrollTop = 0;
      page.current.scrollIntoView?.({ block: "start" });
    }
  }, [pathname, hash]);
  return (
    <div ref={page} className="tt-site flex flex-1 flex-col font-oai text-oai-black dark:text-oai-white">
      <a href="#site-main" className="tt-pub-skip">{copy("public.nav.skip")}</a>
      <PublicHeader active={active} />
      <main id="site-main" tabIndex={-1} className={cn("mx-auto w-full flex-1 px-4 py-8 sm:px-6 sm:py-12", wide ? "max-w-6xl" : "max-w-5xl")}>{children}</main>
      <div className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
        <Footer share={share} />
      </div>
    </div>
  );
}
