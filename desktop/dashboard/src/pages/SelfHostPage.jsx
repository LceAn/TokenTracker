import React, { useState } from "react";
import { ArrowUpRight, BookOpen, Download, Server, ShieldCheck } from "lucide-react";
import { copy } from "../lib/copy";
import { siteUrl } from "../lib/config";
import { PublicPageShell } from "../ui/public/PublicPageShell.jsx";
import { REPO_URL, RELEASES_URL } from "../lib/release-repo";

const docs = [
  ["self_host.link.insforge", "https://github.com/InsForge/InsForge#self-hosted-docker-compose"],
  ["self_host.link.source", REPO_URL + "/tree/main/server"],
];
const actions = ["backend", "schema", "client"];
const build = import.meta.env.VITE_SERVER_VERSION;

export function SelfHostPage() {
  const [upgrade, setUpgrade] = useState(false);
  return (
    <PublicPageShell active="selfhost" share={siteUrl("/self-host")}>
      <article className="tt-host">
        <div className="tt-host-stamp"><Server size={17} aria-hidden />{copy("self_host.status")} {build}</div>
        <h1>{copy("self_host.title")}</h1>
        <p>{copy("self_host.subtitle")}</p>
        <div className="tt-host-actions">
          <a href={build ? "/docs/server.html" : REPO_URL + "/blob/main/server/PACKAGE.md"} target="_blank" rel="noopener noreferrer">
            <BookOpen size={16} />{copy("self_host.docs")}
          </a>
          <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer"><Download size={16} />{copy("self_host.link.package")}</a>
        </div>
        <section>
          <h2>{copy("self_host.preview_title")}</h2>
          <p>{copy("self_host.preview_body")}</p>
          <div className="tt-host-command">
            <span>{copy("self_host.verify")}</span>
            <code>{"sha256sum -c SHA256SUMS"}</code>
          </div>
        </section>
        <section>
          <h2>{copy("self_host.steps_title")}</h2>
          <div className="tt-host-mode">
            <button type="button" aria-pressed={!upgrade} onClick={() => setUpgrade(false)}>{copy("self_host.fresh")}</button>
            <button type="button" aria-pressed={upgrade} onClick={() => setUpgrade(true)}>{copy("self_host.upgrade")}</button>
          </div>
          {upgrade ? <p>{copy("self_host.upgrade.body")}</p> : (
            <ol>
              {actions.map(id => (
                <li key={id}>
                  <h3>{copy(`self_host.step.${id}_title`)}</h3>
                  <p>{copy(`self_host.step.${id}_body`)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section>
          <h2><ShieldCheck size={21} />{copy("self_host.responsibility_title")}</h2>
          <p>{copy("self_host.responsibility_body")}</p>
          <p>{copy("self_host.community")}</p>
          <div className="tt-host-links">
            {docs.map(([label,url]) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">{copy(label)}<ArrowUpRight size={14} /></a>
            ))}
            {build ? <a href="/docs/signin.html" target="_blank" rel="noopener noreferrer">{copy("self_host.oauth")}<ArrowUpRight size={14} /></a> : null}
            {build && <a href="/docs/security.html" target="_blank" rel="noopener noreferrer">{copy("self_host.security")}<ArrowUpRight size={14} /></a>}
          </div>
        </section>
      </article>
    </PublicPageShell>
  );
}
