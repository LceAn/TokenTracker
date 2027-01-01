import React, { useState } from "react";
import { ArrowUpRight, Check, Download, Flag, Link2, Star } from "lucide-react";
import { copy } from "../../lib/copy";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { creditRemix, selectPart } from "./design-link";
import { MODULES } from "../../lib/theme/pack";
import { PackPreview } from "../../ui/theme/PackPreview.jsx";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";

export function downloadDesign(pack) {
  downloadBlobAsFile(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }), "tt-pack.json");
}

export function MarketTile({ item, mode, open, market, login, part, detail = false }) {
  const { id, mine, starred, stars, publishedAt } = item;
  const pack = selectPart(item.pack,part);
  const extracted = part && !detail && MODULES.some(key => key !== part && item.pack[key]);
  const { signedIn, busy, update } = market;
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("spam");
  const [notice, setNotice] = useState("");
  const path = "/themes?pack=" + id;
  const url = new URL(path, window.location.origin).href;
  const copyAction = copy(extracted ? "studio.sourceLink" : "market.copy");
  async function act(action) {
    if (!signedIn) return login(path);
    setNotice("");
    try {
      await update({ action, id, ...(action === "report" ? { reason } : {}) });
      if (action === "report") {
        setReport(false);
        setNotice("sent");
      }
    } catch (err) {
      setNotice(err?.status === 429 ? "rate" : "failed");
    }
  }
  return (
    <article className="tt-market-tile" data-detail={detail}>
      <PackPreview pack={pack} mode={mode} />
      <div className="tt-market-meta">
        <div className="tw-line">
          <h3><a href={path}><bdi>{pack.name}</bdi></a></h3>
          <button className="tw-button" type="button" onClick={() => open(mine ? pack : creditRemix(pack))}>
            {copy(mine ? "studio.edit" : "market.edit")}<ArrowUpRight size={14} />
          </button>
        </div>
        <p>{extracted
          ? copy("studio.extracted",{part:copy(`studio.${part}`)})
          : MODULES.filter(key => pack[key]).map(key => copy(`studio.${key}`)).join(" · ")}</p>
        {pack.author && <p><bdi>{copy("settings.theme.by", {name:pack.author})}</bdi></p>}
        {pack.description && <p className="tt-market-description"><bdi>{pack.description}</bdi></p>}
        {pack.credit && <p><bdi>{copy("market.credit", {name:pack.credit})}</bdi></p>}
        {detail && publishedAt && <p>{copy("market.published", {date:publishedAt.slice(0,10)})}</p>}
        <div className="tt-market-actions">
          <button type="button" aria-pressed={starred} disabled={busy}
            aria-label={copy(starred ? "market.unstar" : "market.star") + " · " + stars}
            title={copy(starred ? "market.unstar" : "market.star")}
            onClick={() => act(starred ? "unstar" : "star")}>
            <Star size={16} fill={starred ? "currentColor" : "none"} />{stars}
          </button>
          <button type="button" title={copyAction} aria-label={copyAction}
            onClick={async () => setNotice(await safeWriteClipboard(url) ? "copied" : "manual")}>
            {notice === "copied" ? <Check size={16} /> : <Link2 size={16} />}
          </button>
          <button type="button" title={copy("studio.download")} aria-label={copy("studio.download") + " · " + pack.name}
            onClick={() => downloadDesign(pack)}><Download size={15} /></button>
          {mine ? !extracted && (
            <button type="button" disabled={busy} onClick={() => confirm ? act("remove") : setConfirm(true)}>
              {copy(confirm ? "studio.removeConfirm" : "studio.remove")}
            </button>
          ) : (
            <button type="button" disabled={busy || notice === "sent"} aria-expanded={report}
              onClick={() => signedIn ? setReport(!report) : login(path)}>
              <Flag size={13} />{copy("market.report")}
            </button>
          )}
          {confirm && !extracted && <button type="button" onClick={() => setConfirm(false)}>{copy("shared.action.cancel")}</button>}
        </div>
        {report && (
          <div className="tt-market-report">
            <select aria-label={copy("market.reason")} value={reason} onChange={e => setReason(e.target.value)}>
              {["spam","rights","other"].map(key => <option key={key} value={key}>{copy(`market.${key}`)}</option>)}
            </select>
            <button type="button" disabled={busy} onClick={() => act("report")}>{copy("market.send")}</button>
          </div>
        )}
        {notice && <p role="status">{notice === "manual" ? <code>{url}</code> : copy(`market.${notice}`)}</p>}
      </div>
    </article>
  );
}

export function StarterTile({ item, active, mode, open }) {
  const { pack } = item;
  const info = pack.widget ? copy(`studio.${pack.widget.kind ?? "quota"}`)
    : copy(pack.pet ? "studio.pet" : pack.menubar ? "studio.menubar" : "studio.dashboard");
  return (
    <article className="tt-kit" data-active={active}>
      <button className="tt-kit-visual" type="button" onClick={() => open(pack,item.id)}
        aria-label={copy("studio.openDesign",{name:pack.name})}>
        <PackPreview pack={pack} mode={mode} />
      </button>
      <div className="tw-line">
        <div><h3>{pack.name}</h3><p>{info}</p></div>
        <button type="button" className="tw-minor" onClick={() => open(pack, item.id)}>
          {copy("studio.edit")}<ArrowUpRight size={14} />
        </button>
        <button type="button" className="tw-save-example" title={copy("studio.download")}
          aria-label={copy("studio.download") + " · " + pack.name} onClick={() => downloadDesign(pack)}>
          <Download size={15} />
        </button>
      </div>
    </article>
  );
}
