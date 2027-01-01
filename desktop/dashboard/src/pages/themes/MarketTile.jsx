import React, { useState } from "react";
import { ArrowUpRight, Check, Download, Flag, Link2, Star } from "lucide-react";
import { copy } from "../../lib/copy";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { MODULES } from "../../lib/theme/pack";
import { PackPreview } from "../../ui/theme/PackPreview.jsx";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";

export function downloadDesign(pack) {
  downloadBlobAsFile(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }), "tt-pack.json");
}

function remix({ pack, mine }) {
  if (mine) return pack;
  const origin = [pack.name, pack.author].filter(Boolean).join(" · ");
  return { ...pack, author:"", credit:origin.slice(0,100).replace(/[\uD800-\uDBFF]$/, "").trimEnd() };
}

export function MarketTile({ item, mode, open, market, login, detail = false }) {
  const { pack, id, mine, starred, stars, publishedAt } = item;
  const { signedIn, busy, update } = market;
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("spam");
  const [notice, setNotice] = useState("");
  const path = "/themes?pack=" + id;
  const url = new URL(path, window.location.origin).href;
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
          <button className="tw-button" type="button" onClick={() => open(remix(item))}>
            {copy(mine ? "studio.edit" : "market.edit")}<ArrowUpRight size={14} />
          </button>
        </div>
        <p>{MODULES.filter(key => pack[key]).map(key => copy(`studio.${key}`)).join(" · ")}</p>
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
          <button type="button" title={copy("market.copy")} aria-label={copy("market.copy")}
            onClick={async () => setNotice(await safeWriteClipboard(url) ? "copied" : "manual")}>
            {notice === "copied" ? <Check size={16} /> : <Link2 size={16} />}
          </button>
          <button type="button" title={copy("studio.download")} aria-label={copy("studio.download") + " · " + pack.name}
            onClick={() => downloadDesign(pack)}><Download size={15} /></button>
          {mine ? (
            <button type="button" disabled={busy} onClick={() => confirm ? act("remove") : setConfirm(true)}>
              {copy(confirm ? "studio.removeConfirm" : "studio.remove")}
            </button>
          ) : (
            <button type="button" disabled={busy || notice === "sent"} aria-expanded={report}
              onClick={() => signedIn ? setReport(!report) : login(path)}>
              <Flag size={13} />{copy("market.report")}
            </button>
          )}
          {confirm && <button type="button" onClick={() => setConfirm(false)}>{copy("shared.action.cancel")}</button>}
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
    : copy(pack.pet ? "studio.pet" : "studio.dashboard");
  return (
    <article className="tt-kit" data-active={active}>
      <PackPreview pack={pack} mode={mode} />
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
