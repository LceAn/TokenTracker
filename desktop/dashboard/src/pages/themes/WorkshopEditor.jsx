import React, { useState } from "react";
import { Check, Clipboard, Download, Link2, Monitor, Palette, PanelTop, PawPrint, Pin, Pipette, RectangleEllipsis, RotateCcw, Share2 } from "lucide-react";
import { copy } from "../../lib/copy";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { CARD_EDGES, WIDGET_KINDS, BARS, BOT_COLORS, CARDS, CHARACTERS, FONTS, MODULES, SIZES } from "../../lib/theme/pack";
import { ACCENT_PRESETS, themeFromAccent } from "../../lib/theme/tokens";
import { parseTheme, serializeTheme } from "../../lib/theme/schema";
import { DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";
import { ClawdAnimated } from "../../ui/foundation/ClawdAnimated.jsx";
import { usePackDraft } from "../../ui/theme/PackEditor.jsx";
import { MenuControls } from "../../ui/theme/MenuBar.jsx";
import { SKINS, WIDGET_LAYOUTS } from "../../lib/theme/chrome";
import { designUrl, selectPart } from "./design-link.js";
import { PixelEditor } from "./PixelEditor.jsx";
import { pinDesk } from "../../ui/theme/web-desk.js";
import { SiteContext } from "../../ui/public/SiteContext.jsx";
import { WorkshopPreview } from "./WorkshopPreview.jsx";
import { PaletteTools, unreadableMode } from "./PaletteTools.jsx";

const titles = { dashboard: Monitor, widget: PanelTop, menubar: RectangleEllipsis, pet: PawPrint };
const label = id => copy(`studio.${id}`);
const palette = [1, 6, 0, 7, 2, 3, 5, 4].map(i => ACCENT_PRESETS[i]);

function editableTheme(part) {
  if (part.theme) return part.theme;
  const theme = themeFromAccent({ accent: DEFAULT_PREVIEW.light.accent, name: label("custom") });
  const colors = {
    light: { ...theme.colors.light, ...DEFAULT_PREVIEW.light },
    dark: { ...theme.colors.dark, ...DEFAULT_PREVIEW.dark },
  };
  return { ...theme, ...part.look, colors };
}

// A separate colour file also works with clients that predate modular packs.
export function paletteFile(pack) {
  if (!pack?.dashboard) return null;
  const theme = editableTheme(pack.dashboard);
  return parseTheme({ ...theme, name: pack.name, author: pack.author || theme.author }).theme;
}

function Swatches({ value, onChange, onTune }) {
  return (
    <div className="tw-swatches" role="group" aria-label={label("accent")}>
      <div className="tw-line">
        <span>{label("accent")}</span>
        {onTune && <button type="button" className="tw-minor tw-tune" onClick={onTune}>
          <Palette size={14} />{copy("themes.colour.edit")}
        </button>}
        <label className="tw-picker">
          <Pipette size={14} /><span>{value.toUpperCase()}</span>
          <input type="color" value={value} aria-label={copy("settings.theme.accent_pick")} onChange={e => onChange(e.target.value)} />
        </label>
      </div>
      <div className="tw-colors">
        {palette.map(color => (
          <button key={color} type="button" style={{ "--swatch": color }} aria-label={color}
            title={color} aria-pressed={value.toLowerCase() === color} onClick={() => onChange(color)}>
            {value.toLowerCase() === color && <Check size={15} strokeWidth={3} />}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({ title, value, min, max, step, onChange, output }) {
  return (
    <label className="tw-slider">
      <span className="tw-line">{title}<span>{output}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={title} aria-valuetext={output}
        style={{ "--progress": ((value - min) / (max - min)) * 100 + "%" }} onChange={e => onChange(Number(e.target.value))} />
    </label>
  );
}

function Choice({ title, value, options, onChange, prefix = "studio." }) {
  return (
    <label className="tw-choice">
      <span>{title}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(option => <option key={option} value={option}>{copy(prefix + option)}</option>)}
      </select>
    </label>
  );
}

function DashboardTools({ part, change, fine, onFine, mode, onMode }) {
  const look = part.theme ?? part.look;
  const accent = part.theme?.colors[mode].accent ?? DEFAULT_PREVIEW[mode].accent;
  const adjust = patch => change(part.theme ? { theme: { ...part.theme, ...patch } } : { look: { ...part.look, ...patch } });
  if (fine) return <PaletteTools theme={editableTheme(part)} change={change} mode={mode} onMode={onMode} onBack={() => onFine(false)} />;
  function recolor(color) {
    const theme = editableTheme(part);
    const { light, dark } = theme.colors;
    if (mode === "dark") {
      change({ theme: { ...theme, colors: { light, dark: { ...dark, accent: color } } } });
      return;
    }
    const oldAuto = themeFromAccent({ accent: light.accent }).colors.dark.accent;
    const newAuto = themeFromAccent({ accent: color }).colors.dark.accent;
    // Keep manually tuned colours and any badge or private background metadata.
    change({ theme: { ...theme, colors: {
      light: { ...light, accent: color },
      dark: dark.accent === oldAuto ? { ...dark, accent: newAuto } : dark,
    } } });
  }
  return (
    <>
      <Choice title={label("edge")} value={part.edge ?? "plain"} options={CARD_EDGES} onChange={edge => change({ edge })} />
      <Swatches value={accent} onChange={recolor} onTune={() => onFine(true)} />
      <div className="tw-pair">
        <Choice title={label("font")} value={part.font} options={FONTS} onChange={font => change({ font })} />
        <Choice title={label("cards")} value={part.cards} options={CARDS} onChange={cards => change({ cards })} />
      </div>
      <div className="tw-pair">
        <Slider title={copy("themes.typeSize")} value={part.scale} min={90} max={120} step={1}
          output={part.scale + "%"} onChange={scale => change({ scale })} />
        <Slider title={copy("settings.theme.look.radius")} value={look.shape.radius} min={0} max={2} step={0.05}
          output={Math.round(look.shape.radius * 100) + "%"} onChange={radius => adjust({ shape: { radius } })} />
      </div>
      <div className="tw-pair">
        <Slider title={copy("settings.theme.look.transparency")} value={look.glass.surfaces ? look.glass.transparency : 0}
          min={0} max={0.9} step={0.01} output={Math.round(look.glass.surfaces ? look.glass.transparency * 100 : 0) + "%"}
          onChange={transparency => adjust({ glass: { ...look.glass, surfaces: transparency > 0, transparency } })} />
        <Choice title={copy("settings.theme.look.backdrop")} value={look.backdrop.kind}
          options={look.backdrop.image ? ["none","aurora","image"] : ["none","aurora"]} prefix="settings.theme.look.backdrop_"
          onChange={kind => adjust({ backdrop: { kind, image: kind === "image" ? look.backdrop.image : "" } })} />
      </div>
    </>
  );
}

function InstrumentTint({ part, dashboard, change, mode }) {
  const accent = dashboard?.theme?.colors[mode].accent ?? DEFAULT_PREVIEW[mode].accent;
  return (
    <>
      <Swatches value={part.accent === "auto" ? accent : part.accent} onChange={color => change({ accent: color })} />
      <label className="tw-check">
        <input type="checkbox" checked={part.accent === "auto"} onChange={e => change({ accent: e.target.checked ? "auto" : accent })} />
        {copy("themes.follow")}
      </label>
    </>
  );
}

function MenuTools(props) {
  return <><MenuControls {...props} /><InstrumentTint {...props} /></>;
}

function WidgetTools({ part, dashboard, change, mode }) {
  return (
    <>
      <div className="tw-pair">
        <Choice title={label("kind")} value={part.kind ?? "quota"} options={WIDGET_KINDS} onChange={kind => change({ kind })} />
        <Choice title={label("layout")} value={part.layout ?? "wide"} options={WIDGET_LAYOUTS} prefix="studio.frame."
          onChange={layout => change({layout})} />
      </div>
      <div className="tw-pair">
        <Choice title={label("skin")} value={part.skin ?? "plain"} options={SKINS} prefix="studio.finish." onChange={skin => change({skin})} />
        {part.kind !== "calendar" && (
          <Choice title={label("face")} value={!part.face || part.face === "bar" ? "line" : part.face}
            options={["line","ring","segments"]} onChange={face => change({ face: face === "line" ? "bar" : face })} />
        )}
      </div>
      <label className="tw-caption"><span>{label("caption")}</span>
        <input maxLength={24} value={part.caption ?? ""} onChange={event => change({ caption:event.target.value })} />
      </label>
      {part.kind === "focus" && <Slider title={label("minutes")} min={5} max={90} step={1}
        value={part.minutes ?? 25} output={part.minutes ?? 25} onChange={minutes => change({ minutes })} />}
      {part.kind === "clock" && <label className="tw-check">
        <input type="checkbox" checked={!!part.seconds} onChange={e => change({seconds:e.target.checked})} />{label("seconds")}
      </label>}
      <InstrumentTint part={part} dashboard={dashboard} change={change} mode={mode} />
      {part.kind !== "calendar" && part.face !== "ring" && <Choice title={label("bar")} value={part.bar} options={BARS} onChange={bar => change({ bar })} />}
      {(!part.kind || part.kind === "quota") && <label className="tw-check">
        <input type="checkbox" checked={part.showReset !== false} onChange={e => change({ showReset: e.target.checked })} />
        {label("showReset")}
      </label>}
    </>
  );
}

function PetTools({ part, change }) {
  return (
    <>
      <PixelEditor sprite={part.sprite} onChange={sprite => change({ sprite })} />
      {!part.sprite && <div className="tw-characters" role="group" aria-label={label("character")}>
        {CHARACTERS.map(id => (
          <button key={id} type="button" aria-pressed={part.character === id}
            title={copy(`pet.character.${id}`)} onClick={() => change({ character: id })}>
            <span aria-hidden="true"><ClawdAnimated state="static-base" size={38} character={id} botColor={part.botColor} /></span>
            <span>{copy(`pet.character.${id}`)}</span>
          </button>
        ))}
      </div>}
      <Choice title={label("size")} value={part.size} options={SIZES} prefix="pet.size." onChange={size => change({ size })} />
      {!part.sprite && part.character === "bot" && <Choice title={label("body")} value={part.botColor} options={BOT_COLORS}
        prefix="pet.bot.color." onChange={botColor => change({ botColor })} />}
    </>
  );
}

const controls = { dashboard: DashboardTools, widget: WidgetTools, menubar: MenuTools, pet: PetTools };

function ShareLink({ pack }) {
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(false);
  const url = pack ? designUrl(pack) : null;
  return (
    <div className="tw-link-export">
      <button type="button" className="tw-button" disabled={!pack} aria-expanded={shown}
        onClick={() => {setShown(!shown); setDone(false);}}>
        <Link2 size={15} />{label("send")}
      </button>
      {shown && pack && (
        <div className="tw-link-transfer">
          <p>{url ? label("transfer") : label("length")}</p>
          {url && <>
            <input aria-label={label("linkUrl")} value={url} readOnly onFocus={e => e.target.select()} />
            <button type="button" onClick={async e => {
              const input = e.currentTarget.previousElementSibling;
              const ok = await safeWriteClipboard(url);
              if (!ok) { input?.focus(); input?.select(); }
              setDone(ok);
            }}>{done ? label("copied") : label("copyLink")}</button>
          </>}
        </div>
      )}
    </div>
  );
}

export function WorkshopEditor({ dirty, initial, starters = [], onReset, onPublish, onSignIn, busy, signedIn }) {
  const { draft, preview, parts, pack, shareable, selected, text, edit, toggle, updatePart,
    mode, applyPack, confirm, message, setMessage, publish, clear, replacePart } = usePackDraft(initial, onPublish);
  const first = React.useRef(text);
  React.useEffect(() => { if (dirty) dirty.current = text !== first.current; }, [dirty, text]);
  const { hosted } = React.useContext(SiteContext);
  const [previewMode, setPreviewMode] = useState(null);
  const [fine, setFine] = useState(false);
  const [tab, setTab] = useState(selected[0] ?? "dashboard");
  const Tools = controls[tab];
  const enabled = selected.includes(tab);
  const weak = !pack && unreadableMode(preview.dashboard?.theme);
  const blank = preview.pet?.sprite && !preview.pet.sprite.rows.some(row => /[1-4]/.test(row));
  const problems = blank ? label("emptyArt") : weak ? copy("themes.colour.weak", { mode: copy(`settings.appearance.theme.${weak}`) })
    : !pack ? label("required") : !shareable ? label("private") : null;
  const save = () => downloadBlobAsFile(new Blob([text], { type: "application/json" }), "tt-pack.json");
  const colorFile = paletteFile(pack);
  const saveColors = () => downloadBlobAsFile(new Blob([serializeTheme(colorFile)], { type: "application/json" }), "tt-theme.json");
  function include(id) {
    if (!selected.includes(id)) setTab(id);
    else if (tab === id && selected.length > 1) setTab(selected.find(other => other !== id));
    toggle(id);
  }
  return (
    <div className="tw-bench">
      <div className="tw-main">
        <div className="tw-stage">
          <WorkshopPreview pack={preview} mode={previewMode ?? mode} onMode={setPreviewMode} />
          <div className="tw-included" role="group" aria-label={copy("themes.includes")}>
            {MODULES.map(id => (
              <label key={id} className="tw-check">
                <input type="checkbox" checked={selected.includes(id)} onChange={() => include(id)} />
                {label(id)}
              </label>
            ))}
            <button className="tw-minor tw-reset" type="button" onClick={onReset} title={copy("themes.reset")}>
              <RotateCcw size={14} />{copy("themes.reset")}
            </button>
          </div>
        </div>
        <div className="tw-inspector">
          <div className="tw-tabs" role="group" aria-label={copy("themes.tools")}>
            {MODULES.map(id => {
              const Icon = titles[id];
              return (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
                  <Icon size={16} />{label(id)}
                </button>
              );
            })}
          </div>
          {enabled && Boolean(starters.length) && (
            <label className="tt-style-switch">
              <span>{label("swap")}</span>
              <select value="" aria-label={label("swap")} onChange={event => {
                const entry = starters.find(item => item.id === event.target.value);
                if (entry?.pack[tab]) {
                  const part = tab === "dashboard" || !preview.dashboard ? selectPart(entry.pack,tab)?.[tab] : entry.pack[tab];
                  if (part) replacePart(tab, part);
                }
              }}>
                <option value="" disabled>{copy("studio.swapHint",{part:label(tab)})}</option>
                {starters.filter(item => item.pack[tab]).map(({id,pack}) => <option key={id} value={id}>{pack.name}</option>)}
              </select>
            </label>
          )}
          <div className="tw-tools">
            {enabled
              ? <Tools part={parts[tab]} dashboard={preview.dashboard} change={patch => updatePart(tab, patch)}
                  mode={previewMode ?? mode} onMode={setPreviewMode} fine={fine} onFine={setFine} />
              : <button type="button" className="tw-button tw-add" onClick={() => include(tab)}>{copy("themes.include", { part: label(tab) })}</button>}
          </div>
        </div>
      </div>
      <details className="tw-meta">
        <summary>{label("info")}</summary>
        <div className="tw-names">
          <label><span>{label("description")}</span><input maxLength={140} value={draft.description ?? ""} onChange={e => edit({ description:e.target.value })} /></label>
          <label><span>{label("credit")}</span><input maxLength={100} value={draft.credit ?? ""} onChange={e => edit({ credit:e.target.value })} /></label>
        </div>
      </details>
      {hosted && (preview.pet || preview.widget || preview.menubar) && (
        <div className="tw-desk-option">
          <p>{label("portable")}</p>
          <button type="button" className="tw-button" disabled={!pack} onClick={() => {
            clear(); pinDesk(pack, previewMode ?? mode); setMessage("pinned");
          }}><Pin size={15} />{label("pin")}</button>
        </div>
      )}
      <div className="tw-footer">
        <div className="tw-names">
          <label><span>{label("name")}</span><input maxLength={40} value={draft.name} onChange={e => edit({ name: e.target.value })} /></label>
          <label><span>{label("author")}</span><input maxLength={60} value={draft.author} onChange={e => edit({ author: e.target.value })} /></label>
        </div>
        <div className="tw-actions">
          <button className="tw-button tw-icon" type="button" disabled={!pack} title={label("copy")} aria-label={label("copy")}
            onClick={async () => setMessage(await safeWriteClipboard(text) ? "copied" : "copyError")}>
            {message === "copied" ? <Check size={16} /> : <Clipboard size={16} />}
          </button>
          <button className="tw-button" type="button" disabled={!pack}
            onClick={() => { clear(); setMessage(applyPack(pack) ? "applied" : "locked"); }}>
            <Check size={16} />{label("apply")}
          </button>
          {hosted && <ShareLink key={text} pack={shareable} />}
          {signedIn
            ? <button type="button" className="tw-button tw-share" disabled={!shareable || busy || confirm} onClick={publish}><Share2 size={15} />{label("publish")}</button>
            : <button type="button" className="tw-button tw-share" disabled={!shareable} onClick={() => onSignIn(shareable)}>
                <Share2 size={15} />{label("login")}
              </button>}
          <button type="button" className="tw-button tw-primary" disabled={!pack} onClick={save}>
            <Download size={16} />{label("download")}
          </button>
        </div>
      </div>
      {colorFile && (
        <div className="tw-compat">
          <span>{copy("themes.legacy")}</span>
          <button type="button" className="tw-minor" onClick={saveColors}><Download size={13} />{copy("themes.exportColors")}</button>
        </div>
      )}
      {confirm && (
        <div className="tw-confirm" tabIndex={-1}>
          <p>{label("public")}</p>
          <button className="tw-minor" type="button" onClick={clear}>{copy("shared.action.cancel")}</button>
          <button className="tw-button tw-primary" type="button" disabled={!shareable || busy} onClick={publish}>{label("confirm")}</button>
        </div>
      )}
      {problems && (
        <p tabIndex={-1} role={pack ? "note" : "alert"} className="tw-notice">
          {problems}
          {weak && (!fine || tab !== "dashboard" || (previewMode ?? mode) !== weak) && (
            <button className="tw-minor" type="button" onClick={() => {
              setTab("dashboard"); setFine(true); setPreviewMode(weak);
            }}>{copy("themes.colour.edit")}</button>
          )}
        </p>
      )}
      {message && <p role="status" className="tw-notice">{label(message)}</p>}
    </div>
  );
}
