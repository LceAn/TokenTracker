// This fork: the home page's way to the rest of the site. The landing page
// came from the original project, whose site has no pages like /about,
// /features or /themes to reach — so this fork's pages were made and the home
// page still did not lead to any of them. Here are the links it adds: About
// in the header, beside the app's own ways in, and a footer that lists the
// site — the product, its community, and the project behind it.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React from "react";
import { Link } from "react-router-dom";
import { copy } from "../../lib/copy";
import { CHANGELOG_URL, LATEST_RELEASE_URL, REPO_URL, ROADMAP_URL } from "../../lib/release-repo";

// The landing page's own header links, to match them.
const HEADER_LINK = "hidden select-none text-sm font-medium text-oai-gray-400 outline-none transition-colors duration-200 hover:text-white focus-visible:underline";

/** The header's links to this fork's pages; shown where the header has room for them. */
export function SiteHeaderLinks() {
  return (
    <>
      <Link to="/about" className={`${HEADER_LINK} md:inline`}>
        {copy("public.nav.about")}
      </Link>
      <Link to="/themes" className={`${HEADER_LINK} md:inline`}>
        {copy("public.nav.themes")}
      </Link>
      <Link to="/features" className={`${HEADER_LINK} lg:inline`}>
        {copy("public.nav.features")}
      </Link>
    </>
  );
}

const FOOTER_LINK = "font-medium text-oai-gray-400 transition-colors hover:text-white";

function Column({ title, children }) {
  return (
    <div>
      <h2 className="text-xs font-semibold uppercase tracking-wide text-oai-gray-300">{title}</h2>
      <ul className="mt-3 space-y-2 text-sm">{children}</ul>
    </div>
  );
}

/** The site's pages in the landing page's footer, where a phone finds them too: the header's links are hidden there. (Where to report an issue is in the row under it, as before.) */
export function SiteFooterNav() {
  return (
    <nav aria-label={copy("landing.site.label")} className="grid grid-cols-2 gap-8 sm:grid-cols-3">
      <Column title={copy("landing.site.product")}>
        <li>
          <Link to="/features" className={FOOTER_LINK}>
            {copy("public.nav.features")}
          </Link>
        </li>
        <li>
          <Link to="/themes" className={FOOTER_LINK}>
            {copy("public.nav.themes")}
          </Link>
        </li>
        <li>
          <Link to="/self-host" className={FOOTER_LINK}>
            {copy("public.nav.selfhost")}
          </Link>
        </li>
        <li>
          <a href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
            {copy("public.nav.download")}
          </a>
        </li>
      </Column>
      <Column title={copy("landing.site.community")}>
        <li>
          <Link to="/leaderboard" className={FOOTER_LINK}>
            {copy("public.nav.leaderboard")}
          </Link>
        </li>
        <li>
          <Link to="/cloud" className={FOOTER_LINK}>
            {copy("cloud.nav")}
          </Link>
        </li>
      </Column>
      <Column title={copy("landing.site.project")}>
        <li>
          <Link to="/about" className={FOOTER_LINK}>
            {copy("public.nav.about")}
          </Link>
        </li>
        <li>
          <a href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
            {copy("public.footer.notes")}
          </a>
        </li>
        <li>
          <a href={ROADMAP_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
            {copy("public.footer.roadmap")}
          </a>
        </li>
        <li>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
            {copy("public.footer.source")}
          </a>
        </li>
      </Column>
    </nav>
  );
}
