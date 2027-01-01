import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Download, Plus, RefreshCw, Users } from "lucide-react";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";
import { useInsforgeAuth } from "../../contexts/InsforgeAuthContext.jsx";
import { useLoginModal } from "../../contexts/LoginModalContext.jsx";
import { clearLoginDraft, keepLoginDraft, readLoginDraft } from "./login-draft.js";
import { copy } from "../../lib/copy";
import { themeGallery } from "../../lib/api";
import { DEFAULT_LAYOUT, MODULES, PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { ACCENT_PRESETS, themeFromAccent } from "../../lib/theme/tokens";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { PackFile } from "../../ui/theme/PackEditor.jsx";
import { ClawdAnimated } from "../../ui/foundation/ClawdAnimated.jsx";
import { PackPreview } from "../../ui/theme/PackPreview.jsx";
import { Landscape } from "./WorkshopPreview.jsx";
import { WorkshopEditor } from "./WorkshopEditor.jsx";
import "./workshop.css";

function examples() {
  return [
    ["garden", ACCENT_PRESETS[1], "sprout", "serif", "raised", "round"],
    ["orbit", ACCENT_PRESETS[7], "byte", "mono", "flat", "square"],
    ["sunset", ACCENT_PRESETS[4], "ember", "system", "default", "slim"],
  ].map(([id, accent, character, font, cards, bar]) => {
    const name = copy(`studio.${id}`);
    const theme = themeFromAccent({ accent, tone: "accent", id, name });
    const pack = parsePack({
      name, schema: PACK_SCHEMA, dashboard: { ...DEFAULT_LAYOUT, theme, font, cards },
      widget: { accent: "auto", bar }, pet: { character, size: "medium", botColor: "auto" },
    });
    return { id, pack };
  });
}

function Starter({ item, active, open, mode }) {
  const { pack } = item;
  const colors = pack.dashboard.theme.colors[mode];
  return (
    <article className="tw-starter" data-mode={mode} data-active={active} style={{ "--tw-tint": colors.accent, "--tw-bg": colors.bg, "--tw-ink": colors.text }}>
      <Landscape />
      <div className="tw-mascot" aria-hidden="true"><ClawdAnimated state="idle-living" size={74} character={pack.pet.character} /></div>
      <h3>{pack.name}</h3>
      <div className="tw-starter-tools">
      <button type="button" onClick={() => open(pack, item.id)}>
        {copy("studio.edit")}<ArrowUpRight size={15} />
      </button>
      <button type="button" className="tw-save-example" title={copy("studio.download")}
        aria-label={copy("studio.download") + " · " + pack.name}
        onClick={() => downloadBlobAsFile(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }), "tt-pack.json")}>
        <Download size={15} />
      </button>
      </div>
    </article>
  );
}

function GalleryTile({ item, mode, open, remove, busy }) {
  const { pack } = item;
  const [confirm, setConfirm] = useState(false);
  return (
    <article className="tt-studio tw-community-item min-w-0">
      <PackPreview pack={pack} mode={mode} />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold"><bdi>{pack.name}</bdi></h3>
          <p className="tt-studio-note mt-1">{MODULES.filter(id => pack[id]).map(id => copy(`studio.${id}`)).join(" · ")}</p>
          {pack.author && <p className="tt-studio-note"><bdi>{copy("settings.theme.by", { name: pack.author })}</bdi></p>}
        </div>
        <button type="button" onClick={() => open(pack)}>{copy("studio.edit")}<ArrowUpRight size={14} /></button>
      </div>
      {item.mine && (
        <div className="tt-studio-actions mt-2">
          <button type="button" disabled={busy} onClick={() => confirm ? remove(item.id) : setConfirm(true)}>{copy(confirm ? "studio.removeConfirm" : "studio.remove")}</button>
          {confirm && <button type="button" onClick={() => setConfirm(false)}>{copy("settings.theme.close")}</button>}
        </div>
      )}
    </article>
  );
}

const grid = "mt-4 grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3";

export function ThemeGallery({ children }) {
  const auth = useInsforgeAuth();
  const { openLoginModal, isOpen } = useLoginModal();
  const { mode } = useThemeSchema();
  const starters = examples();
  const [edit, setEdit] = useState(() => {
    const pending = readLoginDraft();
    return { initial: pending ?? starters[0].pack, key: 0, id: pending ? null : starters[0].id };
  });
  useEffect(() => { if (!isOpen) clearLoginDraft(); }, [isOpen]);
  function signIn(pack) {
    keepLoginDraft(pack);
    openLoginModal({ nextPath: "/themes" });
  }
  const bench = useRef(null);
  const scrollOnOpen = useRef(false);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [nextPage, setNextPage] = useState(null);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const open = (initial, id = null) => {
    scrollOnOpen.current = true;
    setEdit(prev => ({ initial, key: prev.key + 1, id }));
  };
  useEffect(() => {
    if (!scrollOnOpen.current) return;
    scrollOnOpen.current = false;
    bench.current?.focus({ preventScroll: true });
    bench.current?.scrollIntoView?.({ block: "start" });
  }, [edit.key]);
  const token = auth?.getAccessToken;
  const signedIn = !!auth?.signedIn;
  const request = useCallback(async (body, before) => {
    const access = signedIn ? await token() : undefined;
    return themeGallery(access, body, before);
  }, [signedIn, token]);
  const load = useCallback(async (before) => {
    const run = ++sequence.current;
    setStatus("loading");
    try {
      const data = await request(undefined, before);
      if (sequence.current !== run) return;
      const page = data.items.map(({ id, pack, mine }) => ({ id, pack: parsePack(pack, true), mine })).filter(item => item.pack);
      setItems(prev => before ? [...prev, ...page] : page);
      setNextPage(data.more ? data.items.at(-1)?.id : null);
      setStatus("ready");
    } catch {
      if (sequence.current === run) setStatus("offline");
    }
  }, [request]);
  useEffect(() => {
    setItems([]);
    setNextPage(null);
    if (!auth?.loading) void load();
    return () => { ++sequence.current; };
  }, [load, auth?.loading, auth?.user?.id]);

  async function publish(pack) {
    setBusy(true);
    try {
      await request({ action: "publish", pack });
      await load();
      return "published";
    } catch (error) {
      return error.status === 429 ? "limit" : "failed";
    } finally { setBusy(false); }
  }
  async function remove(id) {
    setBusy(true);
    try {
      await request({ action: "remove", id });
      setItems(prev => prev.filter(item => item.id !== id));
    } catch { setStatus("failed"); }
    finally { setBusy(false); }
  }
  return (
    <div className="tw-page">
      <div className="tw-intro">
        <div>
          <h1>{copy("themes.title")}</h1>
          <p>{copy("themes.lead")}</p>
        </div>
        <div className="tw-import">
          <PackFile onOpen={open} />
          <button type="button" onClick={() => open(null)}><Plus size={16} />{copy("themes.new")}</button>
        </div>
      </div>
      <section ref={bench} tabIndex={-1} aria-label={copy("themes.tools")} className="tw-anchor" id="theme-studio">
        <WorkshopEditor key={edit.key} initial={edit.initial} onReset={() => open(edit.initial, edit.id)}
          signedIn={signedIn} onSignIn={signIn} onPublish={publish} busy={busy} />
      </section>
      <section aria-labelledby="tt-starters" className="tw-section">
        <h2 id="tt-starters">{copy("studio.starters")}</h2>
        <div className="tw-grid">
          {starters.map(item => <Starter key={item.id} item={item} active={edit.id === item.id} open={open} mode={mode} />)}
        </div>
      </section>
      <section aria-labelledby="tt-community" className="tw-section">
        <div className="tw-line">
          <h2 id="tt-community">{copy("studio.community")}</h2>
          <button type="button" className="tw-minor" disabled={busy || status === "loading"} onClick={() => load()}>
            <RefreshCw size={14} />{copy("status.refresh")}
          </button>
        </div>
        {Boolean(items.length) && <div className={grid}>{items.map(item => <GalleryTile key={item.id} item={item} open={open} mode={mode} busy={busy} remove={remove} />)}</div>}
        <div className="tw-community-state">
          {status !== "ready" && <span role="status">{copy(`studio.${status}`)}</span>}
          {status === "ready" && !items.length && (
            <div className="tw-empty">
              <Users size={21} />
              <p>{copy("studio.empty")}</p>
              <button type="button" className="tw-minor" onClick={() => {
                const button = bench.current?.querySelector(".tw-actions .tw-share");
                button?.scrollIntoView?.({ block: "center" });
                if (button?.disabled) bench.current?.querySelector(".tw-notice, .tw-confirm")?.focus();
                else button?.click();
              }}>{copy("themes.toShare")}<ArrowUpRight size={14} /></button>
            </div>
          )}
          {(status === "offline" || status === "failed") && <button className="tw-button" type="button" onClick={() => load()}>{copy("studio.retry")}</button>}
          {status === "ready" && nextPage && <button className="tw-button" type="button" onClick={() => load(nextPage)}>{copy("studio.more")}</button>}
        </div>
      </section>
      {children?.(open)}
    </div>
  );
}
