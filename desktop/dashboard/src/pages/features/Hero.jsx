import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Download } from "lucide-react";
import { copy } from "../../lib/copy";
import { FORK_SITE_URL, LATEST_RELEASE_URL } from "../../lib/release-repo";

const by = {
  projects: [["workbench",7.2],["docs-site",5.1],["cli",2.7]],
  models: [["Claude Sonnet",6.5],["GPT",5.4],["Gemini",3.1]],
  composition: [["input",5.3],["output",2.2],["cache",7.5]],
};

// The same 15M demonstration tokens as the seven-day series on the homepage.
function UsageBreakdown() {
  const [view, setView] = useState("projects");
  return (
    <section aria-label={copy("features.demo.label")} className="tt-analysis">
      <div className="tt-analysis-period">
        <span>{copy("features.demo.period")}</span>
        <strong>{"15.0M"}</strong>
      </div>
      <div className="tt-analysis-switch">
        {Object.keys(by).map(id => (
          <button key={id} type="button" aria-pressed={id === view} onClick={() => setView(id)}>
            {copy(`features.demo.${id}`)}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {by[view].map(([name,n]) => (
          <div key={name} className="tt-analysis-row">
            <span>{view === "composition" ? copy(`features.demo.${name}`) : name}</span>
            <div><i style={{width: (100*n/15) + "%"}} /></div>
            <strong>{n.toFixed(1)}{"M"}</strong>
          </div>
        ))}
        <p>{copy(`features.demo.${view}Hint`)}</p>
      </div>
    </section>
  );
}

export function Hero() {
  return (
    <section className="tt-product-head">
      <div>
        <span>{copy("features.web.badge")}</span>
        <h1>{copy("features.web.title")}</h1>
        <p>{copy("features.web.lead")}</p>
        <div className="tt-site-cta">
          <a href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer"><Download size={16} />{copy("features.web.cta.download")}</a>
          <a href={FORK_SITE_URL} target="_blank" rel="noopener noreferrer">{copy("features.web.cta.hosted")}<ArrowUpRight size={15} /></a>
          <Link to="/self-host">{copy("features.web.cta.self")}</Link>
        </div>
      </div>
      <UsageBreakdown />
    </section>
  );
}
