import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Download, LayoutDashboard, Palette, Server, Trophy } from "lucide-react";
import { copy } from "../lib/copy";
import { LATEST_RELEASE_URL } from "../lib/release-repo";
import { PublicPageShell } from "../ui/public/PublicPageShell.jsx";
import "./community-home.css";

// A self-contained example, never a query for a visitor's usage.
const days = [3, 6, 5, 10, 7, 12, 9, 18, 15, 12, 20, 17, 13, 8, 15, 22, 14, 18, 27, 20, 23, 14, 8, 15, 21, 14, 26, 18, 32, 24];
function UsageSample() {
  const [period, setPeriod] = useState(7);
  const gradient = useId();
  const series = days.slice(-period);
  const total = series.reduce((n, value) => n + value, 0);
  const points = series.map((v, i) => [i * 420 / (period - 1), 148 - v * 4]);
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
        <strong>{(total / 10).toFixed(1)}{"M"}</strong><span>{"Tokens"}</span>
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
        {["Claude Code", "Codex", "Gemini CLI"].map((source, i) => (
          <div key={source}><span>{source}</span><b>{(period === 7 ? [48,34,18] : [39,37,24])[i]}{"%"}</b></div>
        ))}
      </div>
    </section>
  );
}

const places = () => [
  ["/themes", Palette, "public.nav.themes", copy("home.themes")],
  ["/leaderboard", Trophy, "public.nav.leaderboard", copy("home.leaderboard")],
  ["/self-host", Server, "public.nav.selfhost", copy("home.selfhost")],
];

export default function CommunityHome() {
  const intro = useRef(null);
  useLayoutEffect(() => { intro.current?.scrollIntoView?.({block:"start"}); }, []);
  return (
    <div ref={intro}>
      <PublicPageShell active="home" wide>
        <div className="tt-home">
          <section className="tt-home-hero">
            <div className="tt-home-copy">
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
          <div className="tt-home-links">
            {places().map(([to,Icon,label,body]) => (
              <Link key={to} to={to}>
                <div><Icon size={20} /><h2>{copy(label)}</h2><ArrowUpRight size={17} /></div>
                <p>{body}</p>
              </Link>
            ))}
          </div>
          <div className="tt-home-tools">
            <Link to="/service-status">{copy("home.status")}</Link>
            <Link to="/ip-check">{copy("home.network")}</Link>
          </div>
        </div>
      </PublicPageShell>
    </div>
  );
}
