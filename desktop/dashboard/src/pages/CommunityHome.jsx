import React, { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Download, LayoutDashboard, BookOpen, Brush, Monitor, Palette, Server, Trophy, UsersRound } from "lucide-react";
import { copy } from "../lib/copy";
import { LATEST_RELEASE_URL } from "../lib/release-repo";
import { PublicPageShell } from "../ui/public/PublicPageShell.jsx";
import "./community-home.css";

// A self-contained example, never a query for a visitor's usage.
const days = [3, 6, 5, 10, 7, 12, 9, 18, 15, 12, 20, 17, 13, 8, 15, 22, 14, 18, 27, 20, 23, 14, 8, 15, 21, 14, 26, 18, 32, 24];
const tools = ["Claude Code", "Codex", "Gemini CLI"];
const samples = days.map((day, i) => {
  const claude = day * (31 + i * 7 % 29);
  const codex = day * (23 + i * 11 % 18);
  return [claude, codex, day * 100 - claude - codex];
});
const millions = n => (n / 1000).toFixed(1);

function UsageSample() {
  const [period, setPeriod] = useState(7);
  const gradient = useId();
  const [source, setSource] = useState(-1);
  const from = samples.slice(-period);
  const totals = tools.map((_, index) => from.reduce((sum, row) => sum + row[index], 0));
  const overall = totals.reduce((n, v) => n + v, 0);
  const series = from.map(row => source === -1 ? row.reduce((n,v) => n + v, 0) : row[source]);
  const total = series.reduce((n, value) => n + value, 0);
  const points = series.map((v, i) => [i * 420 / (period - 1), 148 - v * 128 / Math.max(...series)]);
  const line = points.map(([x, y], i) => {
    if (i === 0) return "M0 " + y;
    const [a, b] = points[i - 1];
    const mid = (a + x) / 2;
    return ["C", mid, b, mid, y, x, y].join(" ");
  }).join(" ");
  return (
    <section className="tt-demo" aria-label={copy("home.sample")}>
      <div className="tt-demo-top">
        <span><i />{copy("home.sample")}</span>
        <div>{[7,30].map(n => (
          <button key={n} type="button" aria-pressed={period === n} onClick={() => setPeriod(n)}>
            {copy("home.days", { n })}
          </button>
        ))}</div>
      </div>
      <div className="tt-demo-number" aria-live="polite">
        <strong>{millions(total)}{"M"}</strong>
        <span>{"Tokens"}<br />{tools[source] || copy("home.all")}</span>
        <div><span>{copy("home.peak")}</span><b>{millions(Math.max(...series))}{"M"}</b></div>
      </div>
      <svg viewBox="0 0 420 156" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--demo-area)" stopOpacity=".38" />
            <stop offset="1" stopColor="var(--demo-area)" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[18,60,102,144].map(y => <path key={y} d={"M0 " + y + "h420"} stroke="var(--demo-line)" strokeOpacity=".16" strokeDasharray="3 5" />)}
        <path d={line + " L420 156 L0 156 Z"} fill={"url(#" + gradient + ")"} />
        <path d={line} fill="none" stroke="var(--demo-curve)" strokeWidth="3" strokeLinecap="round" />
        {points.map(([x,y],i) => {
          if (period !== 7 && i !== period - 1) return null;
          return (
            <circle key={i} cx={x} cy={y} r="4" stroke="var(--demo-curve)" strokeWidth="2" fill="var(--demo-point)" />
          );
        })}
      </svg>
      <div className="tt-demo-split">
        {tools.map((name, i) => (
          <button key={name} type="button" aria-pressed={source === i} onClick={() => setSource(source === i ? -1 : i)}>
            <span>{name}</span><b>{(totals[i] * 100 / overall).toFixed(1)}{"%"}</b>
          </button>
        ))}
      </div>
      <p className="tt-demo-note">{copy("home.source")}</p>
    </section>
  );
}

const guides = [
  ["local", Monitor, LATEST_RELEASE_URL],
  ["sync", Server, "/self-host"],
  ["create", Brush, "/themes?studio=1"],
];

function Steps() {
  return (
    <section className="tt-home-story" aria-labelledby="tt-start-heading">
      <div>
        <span className="tt-home-kicker">{copy("home.guide")}</span>
        <h2 id="tt-start-heading">{copy("home.why")}</h2>
      </div>
      <ol>
        {guides.map(([id, Icon, to], i) => (
          <li key={id}>
            <span className="tt-home-mark"><Icon size={20} aria-hidden /></span>
            <div>
              <h3>{copy(`home.${id}.title`)}</h3>
              <p>{copy(`home.${id}.body`)}</p>
              {i === 0 ? (
                <a href={to} target="_blank" rel="noopener noreferrer">{copy("home.local.action")}<ArrowUpRight size={15} /></a>
              ) : (
                <Link to={to}>{copy(`home.${id}.action`)}<ArrowRight size={15} /></Link>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Questions() {
  return (
    <section className="tt-home-story tt-home-faq" aria-labelledby="tt-faq-heading">
      <div>
        <span className="tt-home-kicker">{copy("home.privacy")}</span>
        <h2 id="tt-faq-heading">{copy("home.faq")}</h2>
      </div>
      <div>
        {[["account","local"], ["public","data"], ["fee","free"]].map(([question, answer]) => (
          <details key={question}>
            <summary>{copy(`home.faq.${question}`)}</summary>
            <p>{copy(`home.faq.${answer}`)}</p>
          </details>
        ))}
        <Link to="/about"><BookOpen size={16} />{copy("about.title")}<ArrowRight size={15} /></Link>
      </div>
    </section>
  );
}

const places = () => [
  ["/themes", Palette, "public.nav.themes", copy("home.themes")],
  ["/leaderboard", Trophy, "public.nav.leaderboard", copy("home.leaderboard")],
  ["/community", UsersRound, "public.nav.community", copy("home.together")],
];

export default function CommunityHome() {
  return (
    <PublicPageShell active="home" wide>
        <div className="tt-home">
          <section className="tt-home-hero">
            <div className="tt-home-copy">
              <div className="tt-home-kicker">{copy("home.label")}</div>
              <h1>{copy("home.head")}<span>{copy("home.emphasis")}</span></h1>
              <p>{copy("home.intro")}</p>
              <div className="tt-home-actions">
                <a href={LATEST_RELEASE_URL} target="_blank" rel="noopener noreferrer"><Download size={17} />{copy("home.download")}</a>
                <Link to="/dashboard"><LayoutDashboard size={17} />{copy("home.dashboard")}</Link>
              </div>
              <Link className="tt-home-more" to="/features">{copy("home.compare")}<ArrowRight size={15} /></Link>
            </div>
            <UsageSample />
          </section>
          <Steps />
          <h2 className="tt-home-join">{copy("home.more")}</h2>
          <div className="tt-home-links">
            {places().map(([to,Icon,label,body]) => (
              <Link key={to} to={to}>
                <div><Icon size={20} /><h2>{copy(label)}</h2><ArrowUpRight size={17} /></div>
                <p>{body}</p>
              </Link>
            ))}
          </div>
          <Questions />
        </div>
    </PublicPageShell>
  );
}
