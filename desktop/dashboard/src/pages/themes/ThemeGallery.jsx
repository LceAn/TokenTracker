import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronUp, LayoutGrid, Monitor, PanelTop, PawPrint, Plus, RectangleEllipsis, RefreshCw, Search } from "lucide-react";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { clearLoginDraft, keepLoginDraft, readLoginDraft } from "./login-draft.js";
import { copy } from "../../lib/copy";
import { MODULES } from "../../lib/theme/pack";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { PackFile } from "../../ui/theme/PackEditor.jsx";
import { MarketHero, ReceivedDesign } from "./MarketHero.jsx";
import { selectPart } from "./design-link";
import { MarketTile, StarterTile, downloadDesign } from "./MarketTile.jsx";
import { useMarket } from "./use-market";
import { examples } from "./examples";
import { WorkshopEditor } from "./WorkshopEditor.jsx";
import "./workshop.css";
import "./market.css";
import "./catalog.css";

const icons = { all:LayoutGrid, dashboard:Monitor, widget:PanelTop, menubar:RectangleEllipsis, pet:PawPrint };

export function ThemeGallery({ children, studio = false, starter, packId, initialPart, incoming }) {
  const { openLoginModal, isOpen } = useLoginModal();
  const { mode } = useThemeSchema();
  const starters = examples();
  const [part, setPart] = useState(() => !packId && MODULES.includes(initialPart) ? initialPart : "");
  const [edit, setEdit] = useState(() => {
    const pending = readLoginDraft();
    const entry = starters.find(item => item.id === starter);
    if (!pending && !studio && !entry) return null;
    const seed = entry || starters[0];
    return { initial:pending ?? selectPart(seed.pack,part), key:0, id:pending ? null : seed.id + (part ? "-" + part : "") };
  });
  const [visible, setVisible] = useState(!!edit);
  const [search, setSearch] = useState("");
  const [q, setQuery] = useState("");
  const [scope, setScope] = useState("");
  const [published, setPublished] = useState(null);
  const market = useMarket({ q, part, scope, id:packId });
  const { items, signedIn, busy, status, nextPage, load, update } = market;
  const filtered = !!(search || q || part || scope);
  const suggestions = starters.filter(({ pack, id }) => {
    const terms = [pack.name, id, ...MODULES.filter(key => !part || key === part).map(key => copy(`studio.${key}`))];
    if (!part || part === "widget") terms.push(copy(`studio.${pack.widget.kind ?? "quota"}`));
    return !q || terms.some(word => word.toLowerCase().includes(q.toLowerCase()));
  }).map(({pack,id}) => ({id:part ? id+"-"+part : id, pack:selectPart(pack,part)}));
  const hero = !visible && !packId && incoming === undefined;
  function choosePart(value) {
    setPart(value);
    // Keep a filtered collection bookmarkable, without resetting the editor.
    if (window.location.pathname === "/themes" && !packId && !starter && !studio && incoming === undefined) {
      const next = new URL(window.location.href);
      if (value) next.searchParams.set("part",value);
      else next.searchParams.delete("part");
      window.history.replaceState(window.history.state,"",next);
    }
  }
  const bench = useRef(null);
  const dirty = useRef(false);
  const scroll = useRef(false);
  function login(nextPath) { openLoginModal({ nextPath }); }
  function signIn(pack) {
    keepLoginDraft(pack);
    login("/themes");
  }
  function clearSearch() { setQuery(""); setSearch(""); choosePart(""); setScope(""); }
  function open(initial, id = null, reset = false) {
    if (!reset && dirty.current && !window.confirm(copy("market.changed"))) return;
    dirty.current = false;
    scroll.current = true;
    setVisible(true);
    setPublished(null);
    setEdit(prev => ({ initial, key: (prev?.key ?? 0) + 1, id }));
  }
  useEffect(() => {
    if (!scroll.current) return;
    scroll.current = false;
    bench.current?.focus({ preventScroll: true });
    bench.current?.scrollIntoView?.({ block: "start" });
  }, [edit, visible]);
  useEffect(() => {
    const timeout = setTimeout(() => setQuery(search.trim()), 280);
    return () => clearTimeout(timeout);
  }, [search]);
  useEffect(() => { if (!isOpen) clearLoginDraft(); }, [isOpen]);
  useEffect(() => { if (!signedIn) setScope(""); }, [signedIn]);

  async function publish(pack) {
    try {
      const result = await update({ action:"publish", pack });
      if (result?.id) setPublished(result.id);
      dirty.current = false;
      return "published";
    } catch (error) {
      return error.status === 429 ? "limit" : "failed";
    }
  }
  const actions = (
    <div className="tw-import">
      <button type="button" aria-expanded={visible} onClick={() => {
        if (!edit) return open(part ? selectPart(starters[0].pack,part) : null);
        scroll.current = !visible;
        setVisible(!visible);
      }}>
        {visible ? <ChevronUp size={16} /> : <Plus size={16} />}
        {copy(visible ? "market.close" : edit ? "market.open" : "themes.new")}
      </button>
      <PackFile onOpen={open} />
    </div>
  );
  const heroProps = { starters, mode, open, part };
  return (
    <div className="tw-page">
      {hero ? <MarketHero {...heroProps}>{actions}</MarketHero> : (
        <div className="tw-intro">
          <div>
            <h1>{copy("themes.title")}</h1>
            {!visible && <p>{copy("themes.lead")}</p>}
          </div>
          {actions}
        </div>
      )}
      {incoming !== undefined && !visible && <ReceivedDesign pack={incoming} open={open} mode={mode} download={downloadDesign} />}
      {edit && (
        <section ref={bench} hidden={!visible} tabIndex={-1} aria-label={copy("themes.tools")} className="tw-anchor" id="theme-studio">
          <WorkshopEditor key={edit.key} starters={starters} initial={edit.initial} onReset={() => open(edit.initial, edit.id, true)}
            dirty={dirty} signedIn={signedIn} onSignIn={signIn} onPublish={publish} busy={busy} />
          {published && <a className="tw-link" href={"/themes?pack=" + published}>{copy("market.see")}<ArrowRight size={14} /></a>}
        </section>
      )}
      <div className="tt-catalog">
        {!packId && (
          <div className="tt-market-controls">
            <div className="tt-market-parts" role="group" aria-label={copy("market.filter")}>
              {["",...MODULES].map(key => {
                const Icon = icons[key || "all"];
                return (
                <button type="button" key={key} aria-label={key ? copy("market.only", { part:copy(`studio.${key}`) }) : undefined} aria-pressed={key === part} onClick={() => choosePart(key)}>
                  <Icon size={16} aria-hidden />{key ? copy(`studio.${key}`) : copy("market.all")}
                </button>
              ); })}
            </div>
            {signedIn && (
              <select value={scope} aria-label={copy("studio.community")} onChange={event => setScope(event.target.value)}>
                <option value="">{copy("studio.community")}</option>
                <option value="mine">{copy("market.my")}</option>
                <option value="starred">{copy("market.stars")}</option>
              </select>
            )}
            <label className="tt-market-search">
              <Search size={16} />
              <input type="search" maxLength={64} aria-label={copy("market.search")} placeholder={copy("market.search")}
                value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </div>
        )}
      <section aria-labelledby="tt-community" className="tw-section tt-market-browse" data-empty={!items.length}>
        <div className="tw-line">
          <h2 id="tt-community">{copy("studio.community")}</h2>
          {packId ? <a className="tw-link" href="/themes">{copy("market.browse")}</a> : (
            <button type="button" className="tw-minor" disabled={busy || status === "loading"} onClick={() => load()}>
              <RefreshCw size={14} />{copy("status.refresh")}
            </button>
          )}
        </div>
        {Boolean(items.length) && (
          <div className={packId ? "tt-market-detail" : "tw-grid"}>
            {items.filter(item => !part || item.pack[part]).map(item => <MarketTile key={item.id + "-" + part} item={item} open={open} mode={mode}
              detail={!!packId} part={part} market={market} login={login} />)}
          </div>
        )}
        <div className="tw-community-state">
          {status !== "ready" && <span role="status">{copy(`studio.${status}`)}</span>}
          {status === "ready" && !items.length && (
            <div className="tw-empty">
              <p>{copy(packId ? "studio.missing" : filtered ? "market.noMatch" : "studio.empty")}</p>
              {!packId && (filtered ? (
                <button type="button" className="tw-minor" onClick={clearSearch}>{copy("market.clear")}</button>
              ) : (
                <button type="button" className="tw-minor" onClick={() => {
                  if (!edit) return open(starters[0].pack, starters[0].id);
                  setVisible(true);
                  requestAnimationFrame(() => bench.current?.scrollIntoView?.({ block:"start" }));
                }}>{copy("themes.toShare")}<ArrowRight size={14} /></button>
              ))}
            </div>
          )}
          {status === "offline" && <button className="tw-button" type="button" onClick={() => load()}>{copy("studio.retry")}</button>}
          {status === "ready" && nextPage && <button className="tw-button" type="button" onClick={() => load(nextPage)}>{copy("studio.more")}</button>}
        </div>
      </section>
      {!packId && Boolean(suggestions.length) && !scope && <section aria-labelledby="tt-starters" className="tw-section">
        <div className="tw-line">
          <h2 id="tt-starters">{part ? copy("market.templates", { part:copy(`studio.${part}`) }) : copy("studio.starters")}</h2>
          <a className="tw-link" href="/community#guidelines">{copy("market.guide")}<ArrowRight size={14} /></a>
        </div>
        <div className="tw-grid">
          {suggestions.map(item => <StarterTile key={item.id} item={item} active={edit?.id === item.id} open={open} mode={mode} />)}
        </div>
      </section>}
      </div>
      {!packId && !scope && !q && children?.(open,part)}
    </div>
  );
}
