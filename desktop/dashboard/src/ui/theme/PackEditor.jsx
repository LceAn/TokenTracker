import React, { useEffect, useRef, useState } from "react";
import { Download, Clipboard, Check, Upload } from "lucide-react";
import { DEFAULT_MENUBAR } from "../../lib/theme/chrome";
import { MenuControls } from "./MenuBar.jsx";
import { copy } from "../../lib/copy";
import { safeWriteClipboard } from "../../lib/safe-browser";
import { BARS, BOT_COLORS, CARDS, CHARACTERS, FONTS, MODULES, PACK_SCHEMA, SIZES, parsePack, parsePet } from "../../lib/theme/pack";
import { DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { themeFromAccent } from "../../lib/theme/tokens";
import { parseTheme } from "../../lib/theme/schema";
import { useThemeSchema } from "../foundation/ThemeSchemaProvider.jsx";
import { usePetSettings } from "../../hooks/use-pet-settings.js";
import { downloadBlobAsFile } from "../share/capture-share-card";
import { PackPreview } from "./PackPreview.jsx";
import { themeName } from "./ThemePreview.jsx";

const key = (id) => copy(`studio.${id}`);

function Select({ label, options, value, onChange, prefix = "studio." }) {
  return (
    <label>
      {key(label)}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(option => <option key={option} value={option}>{copy(prefix + option)}</option>)}
      </select>
    </label>
  );
}

function DesktopFields({ part, change }) {
  const look = part.theme ?? part.look;
  const accent = part.theme?.colors.light.accent ?? DEFAULT_PREVIEW.light.accent;
  function recolour(value) {
    const theme = themeFromAccent({ accent: value, name: copy("studio.custom") });
    change({ theme: { ...theme, glass: look.glass, backdrop: look.backdrop, shape: look.shape } });
  }
  return (
    <div className="tt-studio-fields">
      <label>{copy("studio.accent")}<input type="color" value={accent} onChange={e => recolour(e.target.value)} /></label>
      <Select label="font" options={FONTS} value={part.font} onChange={font => change({ font })} />
      <label>
        {copy("studio.scale", { n: part.scale })}
        <input type="range" min={90} max={120} step={1} value={part.scale} onChange={e => change({ scale: Number(e.target.value) })} />
      </label>
      <Select label="cards" options={CARDS} value={part.cards} onChange={cards => change({ cards })} />
    </div>
  );
}

function WidgetFields({ part, change }) {
  return (
    <div className="tt-studio-fields">
      <label>{copy("studio.accent")}<input type="color" value={part.accent === "auto" ? DEFAULT_PREVIEW.light.accent : part.accent} onChange={e => change({ accent: e.target.value })} /></label>
      <Select label="bar" options={BARS} value={part.bar} onChange={bar => change({ bar })} />
      <label className="tt-studio-switch"><input type="checkbox" checked={part.showReset !== false} onChange={e => change({ showReset: e.target.checked })} />{copy("studio.showReset")}</label>
      <button type="button" className="self-end" disabled={part.accent === "auto"} onClick={() => change({ accent: "auto" })}>{copy("studio.auto")}</button>
    </div>
  );
}

function PetFields({ part, change }) {
  return (
    <div className="tt-studio-fields">
      <Select label="character" options={CHARACTERS} prefix="pet.character." value={part.character} onChange={character => change({ character })} />
      <Select label="size" options={SIZES} prefix="pet.size." value={part.size} onChange={size => change({ size })} />
      {part.character === "bot" && <Select label="body" options={BOT_COLORS} prefix="pet.bot.color." value={part.botColor} onChange={botColor => change({ botColor })} />}
    </div>
  );
}

const fields = { dashboard: DesktopFields, widget: WidgetFields, menubar: MenuControls, pet: PetFields };

function inspectPack(text) {
  let value;
  try { value = JSON.parse(text); } catch { return { error: "studio.invalid" }; }
  const pack = parsePack(value);
  if (pack) return { pack };
  const palette = value?.schema === PACK_SCHEMA ? value.dashboard?.theme : value;
  const contrast = palette && parseTheme(palette).problems.some(problem => problem.reason === "contrast");
  return { error: contrast ? "themes.lowContrast" : "studio.invalid" };
}

export function readPackText(text) {
  return inspectPack(text).pack ?? null;
}

export function PackFile({ onOpen }) {
  const input = useRef(null);
  const [error, setError] = useState("");
  async function read(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const { pack, error: problem } = file.size > 2200000
      ? { error: "themes.tooLarge" } : inspectPack(await file.text().catch(() => ""));
    setError(problem ?? "");
    if (pack) onOpen(pack);
  }
  return (
    <>
      <input hidden ref={input} type="file" accept=".json,application/json" onChange={read} />
      <button type="button" onClick={() => input.current?.click()}><Upload size={14} />{copy("studio.import")}</button>
      {error && <span role="alert">{copy(error)}</span>}
    </>
  );
}

// Keep edits separate from the active appearance. A missing module is
// initially off, but can be added from this device before exporting a remix.
export function usePackDraft(initial, onPublish) {
  const { worn, look, modules, mode, applyPack } = useThemeSchema();
  const { loaded, settings } = usePetSettings();
  const [petEdited, setPetEdited] = useState(false);
  const [draft, setDraft] = useState(() => ({
    schema: PACK_SCHEMA, name: worn ? themeName(worn.id, worn.name) : copy("studio.custom"), author: "",
    dashboard: { ...modules.layout, theme: worn, look }, pet: modules.pet, widget: modules.widget,
    menubar: modules.menubar ?? DEFAULT_MENUBAR, ...initial,
  }));
  const [selected, setSelected] = useState(() => MODULES.filter(id => initial ? initial[id] : id === "dashboard"));
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const currentPet = loaded && !initial?.pet && !petEdited ? parsePet(settings) : null;
  const parts = { ...draft, pet: currentPet ?? draft.pet };
  const preview = { ...parts };
  for (const id of MODULES) if (!selected.includes(id)) delete preview[id];
  const pack = parsePack(preview);
  const shareable = pack && parsePack(pack, true);
  const text = JSON.stringify(pack, null, 2);
  function clear() {
    setMessage("");
    setConfirm(false);
  }
  function edit(changes) {
    clear();
    setDraft({ ...draft, ...changes });
  }
  function toggle(id) {
    clear();
    setSelected(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  }
  function updatePart(id, values) {
    if (id === "pet") setPetEdited(true);
    edit({ [id]: { ...parts[id], ...values } });
  }
  function replacePart(id, part) {
    if (id === "pet") setPetEdited(true);
    edit({ [id]: part });
  }
  async function publish() {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    const result = await onPublish(shareable);
    setMessage(result);
  }
  return { draft, preview, parts, pack, shareable, selected, text, edit, toggle, updatePart, replacePart,
    mode, applyPack, confirm, message, setMessage, publish, clear };
}

export function PackEditor({ initial, onClose, onPublish, busy, signedIn }) {
  const { draft, preview, parts, pack, shareable, selected, text, edit, toggle, updatePart,
    mode, applyPack, confirm, message, setMessage, publish } = usePackDraft(initial, onPublish);
  const container = useRef(null);
  useEffect(() => { container.current?.scrollIntoView?.({ block: "nearest" }); }, []);
  return (
    <div ref={container} className="tt-studio tt-studio-panel scroll-mt-20">
      <div className="tt-studio-editor">
        <div className="min-w-0">
          <PackPreview pack={preview} mode={mode} />
          <div className="tt-studio-fields">
            <label>{copy("studio.name")}<input maxLength={40} value={draft.name} onChange={e => edit({ name: e.target.value })} /></label>
            <label>{copy("studio.author")}<input maxLength={60} value={draft.author} onChange={e => edit({ author: e.target.value })} /></label>
          </div>
          <p className="tt-studio-note">{copy("studio.scope")}</p>
        </div>
        <div className="min-w-0">
          {MODULES.map(id => {
            const Fields = fields[id];
            const checked = selected.includes(id);
            return (
              <div key={id} className="tt-studio-part">
                <label><input type="checkbox" checked={checked} onChange={() => toggle(id)} />{key(id)}</label>
                {checked && <Fields part={parts[id]} change={patch => updatePart(id, patch)} />}
              </div>
            );
          })}
          <div className="tt-studio-actions">
            <button type="button" data-primary="" disabled={!pack} onClick={() => setMessage(applyPack(pack) ? "applied" : "locked")}><Check size={14} />{copy("studio.apply")}</button>
            <button type="button" disabled={!pack} onClick={() => downloadBlobAsFile(new Blob([text], { type: "application/json" }), "tt-pack.json")}><Download size={14} />{copy("studio.download")}</button>
            <button type="button" disabled={!pack} onClick={async () => setMessage(await safeWriteClipboard(text) ? "copied" : "copyError")}><Clipboard size={14} />{copy("studio.copy")}</button>
            <button type="button" onClick={onClose}>{copy("settings.theme.close")}</button>
          </div>
          {!pack && <p role="alert" className="mt-2">{copy("studio.required")}</p>}
          {onPublish && (
            <div className="tt-studio-actions mt-3">
              {signedIn ? (
                <button type="button" disabled={!shareable || busy} onClick={publish}>{confirm ? copy("studio.confirm") : copy("studio.publish")}</button>
              ) : <a className="tt-action" href="/login">{copy("studio.login")}</a>}
              <p className="tt-studio-note">{pack && !shareable ? copy("studio.private") : copy("studio.public")}</p>
            </div>
          )}
          {message && <p role="status" className="mt-3 font-medium">{key(message)}</p>}
        </div>
      </div>
    </div>
  );
}
