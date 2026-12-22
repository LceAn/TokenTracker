// This fork: the site's About page (/about) — what the community edition is
// and which version of the original project it carries; what the current
// version brings, read from the release notes the dashboard ships with; how it
// differs from the original project (the highlights, the three ways to run it
// and the comparison — the same ones as on /features); and the versions before
// it. A page anyone can be sent to, signed in or not, and the home page's way
// to all of this.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { siteUrl } from "../../lib/config";
import { copy } from "../../lib/copy";
import { changelogReleases } from "../../lib/changelog";
import { CHANGELOG_URL, ISSUES_URL, LATEST_RELEASE_URL, ROADMAP_URL, UPSTREAM_REPO_URL } from "../../lib/release-repo";
import { Highlights } from "../../components/settings/FeatureGuide.jsx";
import { Button } from "../../ui/components/Button.jsx";
import { PublicPageShell } from "../../ui/public/PublicPageShell.jsx";
import { CompareTable } from "../features/CompareTable.jsx";
import { EditionCards } from "../features/EditionCards.jsx";
import { useNarrowScreen } from "../features/use-narrow-screen.js";
import { ReleaseChanges } from "./ReleaseChanges.jsx";
import "./about.css";
import "../features/features.css";

const LEAD = "max-w-3xl text-sm leading-6 text-oai-gray-700 dark:text-oai-gray-300";
const TITLE = "text-lg font-semibold tracking-tight";
const LINK = "text-sm font-medium text-oai-brand-700 underline-offset-2 hover:underline dark:text-oai-brand-300";
const FACT_VALUE = "text-sm font-medium tabular-nums text-oai-gray-800 dark:text-oai-gray-200";
const FACT_LABEL = "text-xs text-oai-gray-500 dark:text-oai-gray-400";

// The release the page tells of: the one this build is, where the notes that
// came with it have it; otherwise the newest of them.
function currentRelease(releases) {
  const version = import.meta.env.VITE_APP_VERSION;
  return releases.find((release) => release.tag === `v${version}`) || releases[0] || null;
}

// The day a release is dated in the notes, as they date it.
function dateOf(release) {
  return String(release?.publishedAt || "").slice(0, 10);
}

function Fact({ label, value, href }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className={FACT_LABEL}>{label}</dt>
      <dd className={FACT_VALUE}>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-oai-gray-300 underline-offset-2 hover:decoration-current dark:decoration-oai-gray-600">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function Actions() {
  return (
    <div className="mt-7 flex flex-wrap items-center gap-3">
      <Button as="a" href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer" className="no-underline">
        {copy("features.web.cta.download")}
      </Button>
      <Button as={Link} to="/self-host" variant="secondary" className="no-underline">
        {copy("features.web.cta.self")}
      </Button>
    </div>
  );
}

function Intro({ release }) {
  const version = import.meta.env.VITE_APP_VERSION;
  const upstream = import.meta.env.VITE_UPSTREAM_VERSION;
  return (
    <section>
      <p className="text-xs font-semibold uppercase tracking-wide text-oai-brand-700 dark:text-oai-brand-300">
        {copy("features.web.badge")}
      </p>
      <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{copy("about.title")}</h1>
      <p className={`mt-4 text-base leading-7 text-oai-gray-800 dark:text-oai-gray-200`}>{copy("about.lead")}</p>
      <dl className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label={copy("about.facts.version")} value={version || release?.tag || ""} />
        <Fact label={copy("about.facts.released")} value={dateOf(release) || ""} />
        <Fact label={copy("about.facts.upstream")} value={upstream || release?.upstream || ""} href={UPSTREAM_REPO_URL} />
        <Fact label={copy("about.facts.license")} value={copy("settings.about.intro.licenseMit")} />
      </dl>
      <Actions />
    </section>
  );
}

// The page's three parts, to jump to.
function Contents() {
  const items = [
    ["tt-about-version", copy("about.version.title")],
    ["tt-about-diff", copy("about.diff.title")],
    ["tt-about-earlier", copy("about.earlier.title")],
  ];
  return (
    <nav aria-labelledby="tt-about-contents" className="rounded-xl border border-oai-gray-200 p-4 dark:border-oai-gray-800">
      <p id="tt-about-contents" className="text-xs font-semibold uppercase tracking-wide text-oai-gray-500 dark:text-oai-gray-400">
        {copy("about.jump.label")}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {items.map(([id, name]) => (
          <li key={id}>
            <a href={`#${id}`} className={LINK}>
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ThisVersion({ release }) {
  if (!release) return null;
  return (
    <section id="tt-about-version" aria-labelledby="tt-about-version-title" className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="tt-about-version-title" className={TITLE}>
          {copy("about.version.title")}
        </h2>
        {release.htmlUrl ? (
          <a href={release.htmlUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
            {copy("about.version.releasePage")}
          </a>
        ) : null}
      </div>
      <p className={`mt-1 ${FACT_VALUE}`}>
        {release.tag.replace(/^v/, "")}
        {dateOf(release) ? <span className={FACT_LABEL}> · {dateOf(release)}</span> : null}
        {release.upstream ? <span className={FACT_LABEL}> · {copy("settings.about.intro.upstreamVersion", { version: release.upstream })}</span> : null}
      </p>
      <div className="mt-4">
        <ReleaseChanges release={release} />
      </div>
      <p className="mt-4">
        <a href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          {copy("about.version.full")}
        </a>
      </p>
    </section>
  );
}

function Differences() {
  return (
    <section id="tt-about-diff" aria-labelledby="tt-about-diff-title" className="scroll-mt-24">
      <h2 id="tt-about-diff-title" className={TITLE}>
        {copy("about.diff.title")}
      </h2>
      <p className={`mt-2 ${LEAD}`}>{copy("about.diff.lead")}</p>
    </section>
  );
}

// The comparison as /features shows it, with room to filter and search it.
function ComparisonElsewhere() {
  return (
    <p>
      <Link to="/features" className={LINK}>
        {copy("about.diff.more")}
      </Link>
    </p>
  );
}

function EarlierReleases({ releases }) {
  if (!releases.length) return null;
  return (
    <section id="tt-about-earlier" aria-labelledby="tt-about-earlier-title" className="scroll-mt-24">
      <h2 id="tt-about-earlier-title" className={TITLE}>
        {copy("about.earlier.title")}
      </h2>
      <ul className="mt-3 grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
        {releases.map((release) => (
          <li key={release.tag} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {release.htmlUrl ? (
              <a href={release.htmlUrl} target="_blank" rel="noopener noreferrer" className={`${FACT_VALUE} underline-offset-2 hover:underline`}>
                {release.tag}
              </a>
            ) : (
              <span className={FACT_VALUE}>{release.tag}</span>
            )}
            {dateOf(release) ? <span className={`${FACT_LABEL} tabular-nums`}>{dateOf(release)}</span> : null}
            {release.upstream ? <span className={FACT_LABEL}>{copy("settings.about.intro.upstreamVersion", { version: release.upstream })}</span> : null}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
        <a href={CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          {copy("public.footer.notes")}
        </a>
        <a href={ROADMAP_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          {copy("public.footer.roadmap")}
        </a>
        <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          {copy("public.footer.feedback")}
        </a>
      </p>
    </section>
  );
}

export function AboutPage() {
  const pageRef = useRef(null);
  const narrow = useNarrowScreen();
  // The column a phone looks at: the community edition's, until another is picked.
  const [picked, setPicked] = useState("community");
  const releases = useMemo(() => changelogReleases(), []);
  const current = useMemo(() => currentRelease(releases), [releases]);
  useLayoutEffect(() => {
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, []);
  return (
    <div ref={pageRef}>
      <PublicPageShell active="about" wide share={siteUrl("/about")}>
        <div className="space-y-10">
          <Intro release={current} />
          <Contents />
          <ThisVersion release={current} />
          <Differences />
          <Highlights />
          <EditionCards lookedAt={narrow ? picked : null} onLook={setPicked} />
          <CompareTable lookedAt={narrow ? picked : null} />
          <ComparisonElsewhere />
          <EarlierReleases releases={releases.filter((release) => release !== current)} />
        </div>
      </PublicPageShell>
    </div>
  );
}
