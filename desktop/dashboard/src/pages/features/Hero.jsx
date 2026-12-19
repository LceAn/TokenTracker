// This fork: the first screen of the web page of what the community edition
// adds (/features) — what it is in a line, the three things to do from here,
// and, beside them, the dashboard as a visitor meets it.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React from "react";
import { Link } from "react-router-dom";
import { copy } from "../../lib/copy";
import { FORK_SITE_URL, LATEST_RELEASE_URL } from "../../lib/release-repo";
import { Button } from "../../ui/components/Button.jsx";

// The dashboard, drawn as shapes: a sidebar of items, three tiles and a chart,
// on a sheet of glass over an aurora. Drawn by features.css; it says nothing.
function WindowMock() {
  return (
    <div className="tt-mock" aria-hidden="true">
      <div className="tt-mock-window">
        <div className="tt-mock-side">
          <span className="h-2 w-8 rounded-full bg-oai-brand-500" />
          <span className="h-1.5 w-12 rounded-full bg-oai-black/60 dark:bg-white/60" />
          <span className="h-1.5 w-10 rounded-full bg-oai-black/60 dark:bg-white/60" />
          <span className="h-1.5 w-11 rounded-full bg-oai-black/60 dark:bg-white/60" />
          <span className="h-1.5 w-9 rounded-full bg-oai-black/60 dark:bg-white/60" />
          <span className="h-1.5 w-12 rounded-full bg-oai-black/60 dark:bg-white/60" />
        </div>
        <div className="tt-mock-sheet">
          <div className="tt-mock-tiles">
            <span className="tt-mock-tile" />
            <span className="tt-mock-tile" />
            <span className="tt-mock-tile" />
          </div>
          <div className="tt-mock-chart">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}

function Actions() {
  return (
    <div className="mt-7 flex flex-wrap items-center gap-3">
      <Button as="a" href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer" className="no-underline">
        {copy("features.web.cta.download")}
      </Button>
      <Button as="a" href={FORK_SITE_URL} target="_blank" rel="noopener noreferrer" variant="secondary" className="no-underline">
        {copy("features.web.cta.hosted")}
      </Button>
      <Button as={Link} to="/self-host" variant="secondary" className="no-underline">
        {copy("features.web.cta.self")}
      </Button>
    </div>
  );
}

export function Hero() {
  return (
    <section className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:gap-12">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-oai-brand-700 dark:text-oai-brand-300">
          {copy("features.web.badge")}
        </p>
        <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {copy("features.web.title")}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-oai-gray-700 dark:text-oai-gray-300">
          {copy("features.web.lead")}
        </p>
        <Actions />
      </div>
      <WindowMock />
    </section>
  );
}
