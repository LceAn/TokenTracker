// This fork: the three ways of running Token Tracker as cards, each with what
// it costs and who it is for — and, on a phone, picking one is picking the
// column of the comparison table to look at.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own, and every word of
// the page comes from the copy registry.
import React from "react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { FORK_SITE_URL, LATEST_RELEASE_URL, OFFICIAL_SITE_URL } from "../../lib/release-repo";
import { PLAN_COLUMNS } from "../../lib/plan-comparison";
import { Button } from "../../ui/components/Button.jsx";

// One card for each column of the table. `lead` is the one that is this fork's own.
const EDITIONS = [
  { id: "local", price: "features.web.price.local", for: "features.web.for.local", action: { label: "features.action.download", href: LATEST_RELEASE_URL } },
  { id: "community", lead: true, price: "features.web.price.hosted", for: "features.web.for.hosted", action: { label: "features.action.hosted", href: FORK_SITE_URL } },
  { id: "official", price: "features.web.price.official", for: "features.web.for.official", action: { label: "features.web.cta.official", href: OFFICIAL_SITE_URL } },
];

const CARD = "flex h-full flex-col rounded-xl border p-5";
const QUIET = "text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400";

function EditionCard({ edition, lookedAt, onLook }) {
  const column = PLAN_COLUMNS.find(function findColumn(entry) { return entry.id === edition.id; });
  const name = copy(column.label);
  const picked = lookedAt === edition.id;
  return (
    <li>
      <div
        className={cn(
          CARD,
          edition.lead
            ? "border-oai-brand-500 bg-oai-brand-50/50 dark:bg-oai-brand-500/5"
            : "border-oai-gray-200 dark:border-oai-gray-800",
        )}
      >
        {/* On a phone the card is also the way to choose the column of the table. */}
        <button
          type="button"
          onClick={() => onLook(edition.id)}
          aria-pressed={picked}
          className="-mx-2 -mt-1 rounded-lg px-2 py-1 text-left md:pointer-events-none md:hidden"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-oai-gray-800 dark:text-oai-gray-200">{name}</span>
            <span
              className={cn(
                "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                picked ? "border-oai-brand-500 bg-oai-brand-500" : "border-oai-gray-300 dark:border-oai-gray-700",
              )}
            >
              {picked ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
            </span>
          </span>
        </button>
        <h3 className="hidden text-sm font-semibold text-oai-gray-800 md:block dark:text-oai-gray-200">{name}</h3>
        <p className="mt-2 text-xs font-medium text-oai-gray-700 dark:text-oai-gray-300">{copy(edition.price)}</p>
        <p className={cn("mt-1 flex-1", QUIET)}>{copy(edition.for)}</p>
        <div className="mt-4">
          <Button as="a" href={edition.action.href} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm" className="no-underline">
            {copy(edition.action.label)}
          </Button>
        </div>
      </div>
    </li>
  );
}

/** `lookedAt` is the column the table shows on a phone; `onLook` picks it. */
export function EditionCards({ lookedAt, onLook }) {
  return (
    <section aria-labelledby="tt-features-ways" className="scroll-mt-24">
      <h2 id="tt-features-ways" className="text-lg font-semibold tracking-tight">
        {copy("features.web.ways")}
      </h2>
      <p className={cn("mt-1", QUIET)}>{copy("features.web.waysHint")}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {EDITIONS.map((edition) => (
          <EditionCard key={edition.id} edition={edition} lookedAt={lookedAt} onLook={onLook} />
        ))}
      </ul>
    </section>
  );
}
