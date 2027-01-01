import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Brush, Code2, MessageSquareText, Pencil, Star, Trophy } from "lucide-react";
import { copy } from "../lib/copy";
import { siteUrl } from "../lib/config";
import { ISSUES_URL, REPO_URL } from "../lib/release-repo";
import { PublicPageShell } from "../ui/public/PublicPageShell.jsx";
import { useThemeSchema } from "../ui/foundation/ThemeSchemaProvider.jsx";
import { PackPreview } from "../ui/theme/PackPreview.jsx";
import { useMarket } from "./themes/use-market";
import { examples } from "./themes/examples";
import "./community-page.css";

function Recent() {
  const { mode } = useThemeSchema();
  const { items, status, load } = useMarket();
  const starters = !items.length;
  const selected = (starters ? examples() : items).slice(0,3);
  return (
    <section className="tt-c-recent">
      <div className="tt-c-line">
        <h2>{copy(starters && status !== "loading" ? "community.examples" : "community.recent")}</h2>
        <Link to="/themes">{copy("community.more")}<ArrowRight size={15} /></Link>
      </div>
      {status === "ready" && starters && <p>{copy("community.recentEmpty")}</p>}
      {status === "offline" && (
        <p role="status">{copy("studio.offline")} <button type="button" onClick={() => load()}>{copy("studio.retry")}</button></p>
      )}
      {status === "loading" ? <p role="status">{copy("studio.loading")}</p> : (
        <div className="tt-c-gallery">
          {selected.map(({id, pack, stars}) => (
            <Link key={id} to={starters ? "/themes?starter=" + id : "/themes?pack=" + id}>
              <PackPreview pack={pack} mode={mode} />
              <div className="tt-c-line"><h3><bdi>{pack.name}</bdi></h3>
                {starters ? <ArrowUpRight size={17} /> : <span><Star size={13} />{stars}</span>}
              </div>
              {pack.author && <p><bdi>{pack.author}</bdi></p>}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

const paths = [
  ["design", Brush, "/themes?studio=1"],
  ["feedback", MessageSquareText, ISSUES_URL],
  ["code", Code2, REPO_URL],
];

export default function CommunityPage() {
  return (
    <PublicPageShell active="community" wide share={siteUrl("/community")}>
      <article className="tt-community">
        <div className="tt-c-lead">
          <div>
            <span>{copy("community.kicker")}</span>
            <h1>{copy("community.title")}</h1>
            <p>{copy("community.lead")}</p>
          </div>
          <div className="tt-c-actions">
            <Link to="/themes?studio=1"><Pencil size={16} />{copy("community.create")}</Link>
            <Link to="/themes">{copy("community.explore")}<ArrowRight size={16} /></Link>
          </div>
        </div>
        <Recent />
        <section className="tt-c-participate">
          <div>
            <h2>{copy("community.help")}</h2>
            <p>{copy("community.helpIntro")}</p>
          </div>
          <div>
            {paths.map(([id, Icon, to]) => (
              <div key={id}>
                <Icon size={21} />
                <div>
                  <h3>{copy(`community.${id}.title`)}</h3>
                  <p>{copy(`community.${id}.body`)}</p>
                  {id === "design" ? <Link to={to}>{copy("community.design.link")}<ArrowRight size={14} /></Link> : (
                    <a href={to} target="_blank" rel="noopener noreferrer">{copy(`community.${id}.link`)}<ArrowUpRight size={14} /></a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="tt-c-rules" id="guidelines">
          <h2>{copy("community.rules")}</h2>
          <p>{copy("community.rules.body")}</p>
          <p>{copy("community.privacy")}</p>
          <div className="tt-c-line">
            <span>{copy("community.independent")}</span>
            <Link to="/leaderboard"><Trophy size={16} />{copy("community.ranks")}</Link>
          </div>
        </section>
      </article>
    </PublicPageShell>
  );
}
