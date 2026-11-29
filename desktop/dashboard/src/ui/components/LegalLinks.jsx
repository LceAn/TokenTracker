import React from "react";
import { copy } from "../../lib/copy";
import { ISSUES_URL } from "../../lib/config";

/**
 * Footer of every public page. The fork runs no paid plan and no support
 * mailbox: pricing explains that everything is free, and support is the fork's
 * issue tracker rather than the original author's address.
 */
export function LegalLinks() {
  return (
    <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-oai-gray-400">
      <a href="/pricing.html" className="hover:underline">{copy("legal.nav.pricing")}</a>
      <a href="/terms.html" className="hover:underline">{copy("legal.nav.terms")}</a>
      <a href="/privacy.html" className="hover:underline">{copy("landing.v2.nav.privacy")}</a>
      <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer" className="hover:underline">
        {copy("legal.nav.support")}
      </a>
    </nav>
  );
}
