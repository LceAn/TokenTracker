// This fork: the Theme page under Settings, Appearance — the themes that come
// with the app and the default look as cards to choose from, a theme of one's
// own from an accent and a tone, the glass and the corners the page wears,
// and a theme brought in or given out as a tt-theme/v1 file. What is chosen
// here is worn by the whole page at once.
//
// This fork: a theme that comes with the app may ask for a badge before it
// may be worn. Its card shows the required achievement and stays locked until
// the signed-in account holds that.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own.
import React, { useId, useMemo, useRef, useState } from "react";
import { Check, Lock, Pipette, RotateCcw, Undo2 } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { MAX_IMAGE, parseTheme, serializeTheme } from "../../lib/theme/schema";
import { parseHex, toHex } from "../../lib/theme/color";
import { liquidOf, lookOf, withLiquid } from "../../lib/theme/look";
import { ACCENT_PRESETS, CUSTOM_THEME_ID, previewOf, themeFromAccent, toneOf } from "../../lib/theme/tokens";
import { BUILT_IN_THEMES, DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";
import { showToast } from "../../ui/components/Toast.jsx";
import { Control } from "../../ui/components/GlassControls.jsx";
import { useThemeUnlock } from "../../hooks/use-theme-unlock.js";
import { setMaterialDesktop, useKeepSurface, useMaterialDesktop } from "../../hooks/use-interface-style.js";
import { useAppearance } from "../../ui/foundation/AppearanceProvider.jsx";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { askedLabel, unlockText, unlockOf } from "../../ui/theme/unlock.js";
import { themeName } from "../../ui/theme/ThemePreview.jsx";
import { SectionCard, SegmentedControl, SettingsRow, Slider, ToggleSwitch } from "./Controls.jsx";
import { siteUrl } from "../../lib/config";
import { PACK_SCHEMA, parsePack } from "../../lib/theme/pack";
import { PackEditor } from "../../ui/theme/PackEditor.jsx";
import { ThemeImportDialog } from "./ThemeImportDialog.jsx";

// What was last chosen on this page for a theme of one's own, so the choices
// show it again. It is the page's own; the theme itself is what is worn.
const DRAFT_KEY = "tt.theme.customizer.v1";
const TONES = ["gray", "warm", "cool", "accent"];
const BUTTON_CLASS = "inline-flex h-9 items-center rounded-lg border border-oai-gray-200 px-3 text-xs font-medium text-oai-gray-600 transition-colors hover:bg-oai-gray-100 hover:text-oai-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-oai-gray-800 dark:text-oai-gray-400 dark:hover:bg-oai-gray-800 dark:hover:text-white";
// A picture the look carries is kept in the browser's own storage, as text half
// as long again; this is the largest file that fits the format's limit.
const MAX_PICTURE_BYTES = 1_400_000;
const PICTURE_TYPES = /^image\/(png|jpe?g|gif|webp|avif)$/i;

function readDraft() {
  try {
    const draft = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || "null");
    if (draft && typeof draft.accent === "string" && TONES.includes(draft.tone)) return draft;
  } catch {
    // Nothing was kept; the controls start from what is worn.
  }
  return null;
}

function writeDraft(accent, tone) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ accent, tone }));
  } catch {
    // The theme is worn all the same; only the choices will not be remembered.
  }
}

function toneLabel(tone) {
  if (tone === "warm") return copy("settings.theme.tone.warm");
  if (tone === "cool") return copy("settings.theme.tone.cool");
  if (tone === "accent") return copy("settings.theme.tone.accent");
  return copy("settings.theme.tone.gray");
}

// What opens a theme that is shut, on its card.
function ShutLine({ text }) {
  return (
    <span className="flex items-start gap-1 text-[11px] leading-4 text-oai-gray-500 dark:text-oai-gray-400">
      <Lock size={11} className="mt-0.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </span>
  );
}

// Explain the achievement requirement only when a theme is locked.
function ShutNote() {
  return <p className="mt-3 pb-2 pt-3 text-xs leading-5 text-oai-gray-500 dark:text-oai-gray-400">{copy("settings.theme.unlock.note")}</p>;
}

// A small dashboard in the actual palette. The same colours apply to the rail,
// panel, text and usage bars in light and dark mode.
function DashboardSample({ colours }) {
  return (
    <svg className="tt-theme-sample block w-full rounded-md" viewBox="0 0 112 68" aria-hidden
      style={{ background: colours.bg, color: colours.accent }}>
      <rect x="5" y="5" width="21" height="58" rx="4" fill="currentColor" opacity=".09" />
      <circle cx="13" cy="14" r="3" fill="currentColor" />
      <path d="M11 24h10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M11 33h9 M11 40h7 M11 47h8" stroke={colours.muted} strokeWidth="2.5" strokeLinecap="round" opacity=".6" />
      <rect x="31" y="5" width="76" height="58" rx="4" fill={colours.surface} />
      <path d="M40 14h24" stroke={colours.text} strokeWidth="4" strokeLinecap="round" opacity=".85" />
      <path d="M40 22h16" stroke={colours.muted} strokeWidth="2.5" strokeLinecap="round" opacity=".7" />
      {[9, 15, 12, 22, 16, 24, 28, 19, 25].map((height, i) => (
        <rect key={i} x={38 + i * 7} y={55 - height} width="5" height={height} rx="1.6"
          fill="currentColor" opacity={i === 6 ? 1 : 0.3 + height / 55} />
      ))}
    </svg>
  );
}

// A card is a plain button, not a glass control: a control is made a pill of
// one fixed height, and a card holds a picture and a name. `shut` is what
// opens a theme the account has not earned; the card still previews its colours
// and chooses nothing. The sentence is the card's name and its tip; on the
// card itself, too narrow for a sentence, only the badge and the tier.
function ThemeCard({ name, author, preview, selected, onPick, shut, shutLabel }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={shut ? true : undefined}
      aria-label={shut ? `${name}. ${shut}` : name}
      title={shut || (author ? copy("settings.theme.by", { name: author }) : undefined)}
      onClick={() => {
        if (!shut) onPick();
      }}
      className={cn(
        "tt-theme-choice relative flex min-w-0 flex-col gap-1.5 rounded-xl border bg-oai-white p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-oai-brand-500 dark:bg-oai-gray-900",
        selected
          ? "border-oai-brand-500 ring-1 ring-oai-brand-500"
          : "border-oai-gray-200 hover:border-oai-gray-300 dark:border-oai-gray-800 dark:hover:border-oai-gray-700",
        shut ? "cursor-not-allowed hover:border-oai-gray-200 dark:hover:border-oai-gray-800" : null,
      )}
    >
      <span className={shut ? "opacity-70" : undefined}>
        <DashboardSample colours={preview} />
      </span>
      {selected && (
        <span className="absolute top-1.5 right-1.5 grid h-5 w-5 place-items-center rounded-full bg-oai-brand-700 text-white shadow-sm ring-2 ring-white dark:ring-oai-gray-800" aria-hidden>
          <Check size={13} strokeWidth={3} />
        </span>
      )}
      <span className="break-words text-xs font-medium text-oai-black dark:text-oai-white">{name}</span>
      {shut ? <ShutLine text={shutLabel} /> : null}
    </button>
  );
}

function ThemeCards() {
  const [retain, setRetain] = useKeepSurface();
  const palette = useThemeSchema();
  const mode = palette.mode;
  const current = palette.theme;
  // A theme that comes with the app is checked like any other before it is offered.
  const offered = useMemo(
    () =>
      BUILT_IN_THEMES.map((theme) => ({ theme: parseTheme(theme).theme, name: themeName(theme.id, theme.name), author: theme.author || "" })).filter(
        (entry) => entry.theme,
      ),
    [],
  );
  // This fork: what of them the account may wear. Until the badges are
  // brought nothing is said to be shut, so a theme that is earned does not
  // grey for a moment at every opening of the page; a card that asks is not
  // chosen meanwhile.
  const gate = useThemeUnlock(offered.map((entry) => entry.theme));
  const shutOf = (theme) => {
    if (!theme || !gate.settled || gate.open(theme)) return null;
    return unlockText(unlockOf(theme), { signedIn: gate.signedIn });
  };
  const anyShut = offered.some((entry) => shutOf(entry.theme) !== null);
  const cards = [
    { id: "", theme: null, name: copy("settings.theme.default_name"), author: "", preview: DEFAULT_PREVIEW[mode] },
    ...offered.map((entry) => ({
      id: entry.theme.id,
      theme: entry.theme,
      name: entry.name,
      author: entry.author,
      preview: previewOf(entry.theme)[mode],
    })),
  ];
  // A theme of one's own, or one brought in, gets a card while it is worn.
  const own = current && !cards.some((card) => card.id === current.id) ? current : null;
  // Choosing the default takes the theme off. A theme chosen again — one of
  // one's own, with another accent — keeps the glass as it was set.
  function pick(theme, keepLook) {
    if (theme) {
      if (!gate.open(theme)) return;
      palette.setTheme(theme, { keepLook: retain || keepLook });
    } else palette.resetTheme({ keepLook: retain });
  }
  return (
    <>
      <SettingsRow
        label={copy("settings.theme.lockMaterial")}
        hint={copy("settings.theme.lockMaterialHint")}
        control={<ToggleSwitch checked={retain} onChange={() => setRetain(!retain)} ariaLabel={copy("settings.theme.lockMaterial")} />}
      />
      <div className="tt-theme-grid grid grid-cols-2 gap-3">
        {cards.map((card) => (
          <ThemeCard
            key={card.id || "default"}
            name={card.name}
            author={card.author}
            preview={card.preview}
            selected={current ? current.id === card.id : card.id === ""}
            onPick={() => pick(card.theme)}
            shut={shutOf(card.theme)}
            shutLabel={card.theme && unlockOf(card.theme) ? askedLabel(unlockOf(card.theme)) : null}
          />
        ))}
      {own ? (
        <ThemeCard
          name={own.name || copy("settings.theme.custom_name")}
          author={own.author}
          preview={previewOf(own)[mode]}
          selected
          onPick={() => pick(own, true)}
        />
      ) : null}
      </div>
      {anyShut ? <ShutNote /> : null}
    </>
  );
}

function Swatch({ colour, label, selected, onPick }) {
  return (
    <Control
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={() => onPick(colour)}
      style={{ background: colour }}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500",
        selected
          ? "border-oai-gray-900 ring-2 ring-oai-brand-500 ring-offset-2 ring-offset-oai-white dark:border-oai-white dark:ring-offset-oai-gray-950"
          : "border-oai-gray-300 dark:border-oai-gray-700 hover:scale-110",
      )}
    >
      {selected ? <span className="h-2 w-2 rounded-full bg-white ring-1 ring-black/30" /> : null}
    </Control>
  );
}

function ColourPicker({ value, label, onPick }) {
  return (
    <label
      className={cn(
        "relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border transition-transform focus-within:outline-none focus-within:ring-2 focus-within:ring-oai-brand-500",
        "border-oai-gray-300 hover:scale-110 dark:border-oai-gray-700",
      )}
      style={{ background: value }}
      title={label}
    >
      <Pipette className="h-3.5 w-3.5 text-white drop-shadow-md" aria-hidden />
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(event) => onPick(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

function AccentField({ value, onPick }) {
  const [draft, setDraft] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();

  // A swatch or imported theme replaces an unfinished entry. Keep the
  // input mounted so that saving with Enter retains keyboard focus.
  React.useEffect(() => {
    setDraft(null);
    setInvalid(false);
  }, [value]);

  function commit() {
    if (draft === null) return;
    const trimmed = draft.trim();
    const rgb = parseHex(trimmed.startsWith("#") ? trimmed : "#" + trimmed);
    if (!rgb) {
      setInvalid(true);
      return;
    }
    setDraft(null);
    setInvalid(false);
    const colour = toHex(rgb);
    if (colour !== value) onPick(colour);
  }

  return (
    <span className="tt-accent-code" data-settings-label={copy("settings.theme.hex")}>
      <input
        type="text"
        aria-label={copy("settings.theme.hex")}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        className="tt-settings-entry font-mono"
        autoComplete="off"
        spellCheck={false}
        value={draft ?? value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setDraft(null);
            setInvalid(false);
          }
        }}
      />
      {invalid && <span role="alert" id={errorId}>{copy("settings.theme.hex_invalid")}</span>}
    </span>
  );
}

function CustomTheme() {
  const palette = useThemeSchema();
  const draft = useRef(null);
  if (draft.current === null) draft.current = readDraft();
  const current = palette.theme;
  const own = current && current.id === CUSTOM_THEME_ID ? current : null;
  // For a theme of one's own the choices it was made with; for any other, read from its colours.
  const accent = (own && draft.current?.accent) || current?.colors.light.accent || ACCENT_PRESETS[0];
  const tone = (own && draft.current?.tone) || (current ? toneOf(current) : "gray");
  const make = (nextAccent, nextTone) => {
    draft.current = { accent: nextAccent, tone: nextTone };
    writeDraft(nextAccent, nextTone);
    // The glass and the corners stay as they were set: the colours are what is being changed.
    palette.setTheme(themeFromAccent({ accent: nextAccent, tone: nextTone, id: CUSTOM_THEME_ID, name: copy("settings.theme.custom_name") }), { keepLook: true });
  };
  const toneOptions = TONES.map((value) => ({ value, label: toneLabel(value) }));
  return (
    <>
      <SettingsRow
        label={copy("settings.theme.accent")}
        hint={copy("settings.theme.accent_hint")}
        control={
          <span className="tt-accent-choices flex flex-wrap items-center gap-2" role="group" aria-label={copy("settings.theme.accent")}>
            {ACCENT_PRESETS.map((colour) => (
              <Swatch key={colour} colour={colour} label={colour} selected={accent === colour} onPick={(next) => make(next, tone)} />
            ))}
            <AccentField value={accent} onPick={(next) => make(next, tone)} />
            <ColourPicker value={accent} label={copy("settings.theme.accent_pick")} onPick={(next) => make(next, tone)} />
          </span>
        }
      />
      <SettingsRow
        label={copy("settings.theme.tone")}
        hint={copy("settings.theme.tone_hint")}
        control={<SegmentedControl ariaLabel={copy("settings.theme.tone")} options={toneOptions} value={tone} onChange={(next) => make(accent, next)} />}
      />
    </>
  );
}

const percent = (value) => `${Math.round(value * 100)}%`;

/** A picture as the look keeps it: read into itself, so a theme carries it. Empty for what cannot be used. */
async function heldPicture(file) {
  if (!file || file.size > MAX_PICTURE_BYTES || !PICTURE_TYPES.test(file.type)) return "";
  return new Promise((resolve) => {
    const reader = new FileReader();
    function done() {
      resolve(typeof reader.result === "string" && reader.result.length <= MAX_IMAGE ? reader.result : "");
    }
    reader.onload = done;
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

// The liquid glass controls are the appearance's own switch (it reached the
// native hosts before there were themes); it is kept on this page now, where
// the rest of the glass is. What it is set to is written into the look, so a
// theme given out says what it was made with.
function LiquidSwitch() {
  const controls = useAppearance();
  const { setLook } = useThemeSchema();
  if (!controls) return null;
  const on = controls.appearance === "glass";
  return (
    <SettingsRow
      label={copy("settings.appearance.glass.label")}
      hint={copy("settings.appearance.glass.hint")}
      control={
        <ToggleSwitch
          checked={on}
          onChange={() => {
            controls.setAppearance(on ? "classic" : "glass");
            setLook({ glass: { controls: !on } });
          }}
          ariaLabel={copy("settings.appearance.glass.label")}
        />
      }
    />
  );
}

function BackdropRow() {
  const { look, setLook } = useThemeSchema();
  const fileInput = useRef(null);
  const backdrop = look.backdrop;
  const options = [
    { value: "none", label: copy("settings.theme.look.backdrop_none") },
    { value: "dunes", label: copy("settings.theme.look.backdrop_dunes") },
    { value: "aurora", label: copy("settings.theme.look.backdrop_aurora") },
    { value: "image", label: copy("settings.theme.look.backdrop_image") },
  ];
  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const held = await heldPicture(file);
    if (held) setLook({ backdrop: { kind: "image", image: held } });
    else showToast({ title: copy("settings.theme.look.backdrop_bad_image"), timeout: 5000 });
  };
  return (
    <SettingsRow
      label={copy("settings.theme.look.backdrop")}
      hint={copy("settings.theme.look.backdrop_hint")}
      control={
        <span className="flex flex-wrap items-center gap-2">
          <span className="tt-wallpapers" role="group" aria-label={copy("settings.theme.look.backdrop")}>
            {options.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className="tt-focus-ring"
                data-scene={value}
                aria-pressed={backdrop.kind === value}
                onClick={() => setLook({ backdrop: { kind: value } })}
              >
                <span aria-hidden="true">
                  {value === "image" && backdrop.image ? <img src={backdrop.image} alt="" /> : null}
                </span>
                {label}
              </button>
            ))}
          </span>
          {backdrop.kind === "image" ? (
            <span className="flex items-center gap-2">
              <Control type="button" onClick={() => fileInput.current?.click()} className={BUTTON_CLASS}>
                {backdrop.image ? copy("settings.theme.look.backdrop_change") : copy("settings.theme.look.backdrop_pick")}
              </Control>
              {backdrop.image ? (
                <Control type="button" onClick={() => setLook({ backdrop: { image: "" } })} className={BUTTON_CLASS}>
                  {copy("settings.theme.look.backdrop_clear")}
                </Control>
              ) : null}
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" onChange={onFile} className="hidden" />
            </span>
          ) : null}
        </span>
      }
    />
  );
}

function StyleChoice({ material, label, hint, selected }) {
  return (
    <button
      type="button"
      className="tt-style-choice"
      aria-label={label}
      aria-pressed={selected}
      data-style-preview={material ? "material" : "standard"}
      onClick={() => setMaterialDesktop(material)}
    >
      <span aria-hidden className="tt-style-window">
        <span className="tt-style-rail"><i /><i /><i /></span>
        <span className="tt-style-body"><i /><i /><i /></span>
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-oai-gray-600 dark:text-oai-gray-300">{hint}</span>
      </span>
      <span className="tt-style-check" aria-hidden>{selected && <Check size={13} strokeWidth={3} />}</span>
    </button>
  );
}

function InterfaceStyle({ material }) {
  return (
    <SectionCard title={copy("settings.theme.style.title")} subtitle={copy("settings.theme.style.hint")}>
      <div className="tt-style-options grid grid-cols-2 gap-3 pb-3" role="group" aria-label={copy("settings.theme.style.title")}>
        <StyleChoice material={false} selected={!material} label={copy("settings.theme.style.standard")} hint={copy("settings.theme.style.standard_hint")} />
        <StyleChoice material selected={material} label={copy("settings.theme.style.material")} hint={copy("settings.theme.style.material_hint")} />
      </div>
    </SectionCard>
  );
}

function GlassSettings() {
  const { look, setLook } = useThemeSchema();
  const glass = look.glass;
  return (
    <>
      <BackdropRow />
      <SettingsRow
        label={copy("settings.theme.look.surfaces")}
        hint={copy("settings.theme.look.surfaces_hint")}
        control={<ToggleSwitch checked={glass.surfaces} onChange={() => setLook({ glass: { surfaces: !glass.surfaces } })} ariaLabel={copy("settings.theme.look.surfaces")} />}
      />
      <SettingsRow
        label={copy("settings.theme.look.transparency")}
        hint={copy("settings.theme.look.transparency_hint")}
        control={<Slider label={copy("settings.theme.look.transparency")} min={0} max={90} value={Math.round(glass.transparency * 100)} text={percent(glass.transparency)} onChange={(next) => setLook({ glass: { transparency: next / 100 } })} />}
      />
      <SettingsRow
        label={copy("settings.theme.look.blur")}
        hint={copy("settings.theme.look.blur_hint")}
        control={<Slider label={copy("settings.theme.look.blur")} min={0} max={40} value={Math.round(glass.blur)} text={copy("settings.theme.look.px", { n: Math.round(glass.blur) })} onChange={(next) => setLook({ glass: { blur: next } })} />}
      />
      <LiquidSwitch />
      <SettingsRow
        label={copy("settings.theme.look.liquid")}
        hint={copy("settings.theme.look.liquid_hint")}
        control={<Slider label={copy("settings.theme.look.liquid")} min={0} max={200} value={Math.round(liquidOf(look) * 100)} text={percent(liquidOf(look))} onChange={(next) => setLook(withLiquid(look, next / 100))} />}
      />
    </>
  );
}

function LookSettings() {
  const { look, setLook } = useThemeSchema();
  return (
    <>
      <GlassSettings />
      <SettingsRow
        label={copy("settings.theme.look.radius")}
        hint={copy("settings.theme.look.radius_hint")}
        control={<Slider label={copy("settings.theme.look.radius")} min={0} max={200} value={Math.round(look.shape.radius * 100)} text={percent(look.shape.radius)} onChange={(next) => setLook({ shape: { radius: next / 100 } })} />}
      />
    </>
  );
}

function ThemeFiles({ onPack }) {
  const palette = useThemeSchema();
  const fileInput = useRef(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [problems, setProblems] = useState([]);
  // What is given out is the theme as it is worn: its colours with the glass and corners worn with them.
  const worn = palette.worn;
  const text = worn ? serializeTheme(worn) : "";
  const exportTheme = async (asFile) => {
    if (!worn) return;
    if (asFile) {
      downloadBlobAsFile(new Blob([text], { type: "application/json" }), `tt-theme-${worn.id}.json`);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast({ title: copy("settings.theme.copied"), timeout: 4000 });
    } catch {
      showToast({ title: copy("settings.theme.copy_failed"), timeout: 4000 });
    }
  };
  // What a file or a paste holds is applied only when it is a theme; otherwise its problems are shown.
  const bringIn = (held) => {
    let value;
    try { value = JSON.parse(held); } catch { /* existing import reports the parse error */ }
    if (value?.schema === PACK_SCHEMA) {
      const pack = parsePack(value);
      if (pack) {
        setProblems([]);
        setPasteOpen(false);
        onPack(pack);
      } else {
        setProblems([{ reason: "pack", path: "pack" }]);
        setPasteOpen(true);
      }
      return;
    }
    const result = palette.applyThemeText(held);
    if (result.theme) {
      setProblems([]);
      setPasteOpen(false);
      showToast({ title: copy("settings.theme.imported", { name: result.theme.name || result.theme.id }), timeout: 5000 });
      return;
    }
    setProblems(result.problems);
    setPasteOpen(true);
  };
  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) bringIn(file.size > 2200000 ? "" : await file.text().catch(() => ""));
  };
  const buttonClass = BUTTON_CLASS;
  return (
    <>
      <SettingsRow
        label={copy("settings.theme.export")}
        hint={worn ? copy("settings.theme.export_hint") : copy("settings.theme.export_none")}
        control={
          <span className="flex flex-wrap items-center gap-2">
            <Control type="button" disabled={!worn} onClick={() => void exportTheme(true)} className={buttonClass}>
              {copy("settings.theme.export_file")}
            </Control>
            <Control type="button" disabled={!worn} onClick={() => void exportTheme(false)} className={buttonClass}>
              {copy("settings.theme.export_copy")}
            </Control>
          </span>
        }
      />
      <SettingsRow
        label={copy("settings.theme.import")}
        hint={copy("settings.theme.import_hint")}
        control={
          <span className="flex flex-wrap items-center gap-2">
            <Control type="button" onClick={() => fileInput.current?.click()} className={buttonClass}>
              {copy("settings.theme.import_file")}
            </Control>
            <Control type="button" onClick={() => { setProblems([]); setPasteOpen(true); }} className={buttonClass}>
              {copy("settings.theme.import_paste")}
            </Control>
            <input ref={fileInput} type="file" accept="application/json,.json" onChange={onFile} className="hidden" />
          </span>
        }
      />
      {worn ? (
        <SettingsRow
          label={copy("settings.theme.reset")}
          hint={copy("settings.theme.reset_hint")}
          control={
            <Control type="button" onClick={palette.resetTheme} className={buttonClass}>
              {copy("settings.theme.reset")}
            </Control>
          }
        />
      ) : null}
      <ThemeImportDialog open={pasteOpen} problems={problems} onClose={() => setPasteOpen(false)} onApply={bringIn} />
    </>
  );
}

/** The Theme page. */
export function ThemePalette({ modeControl }) {
  const [editor, setEditor] = useState(null);
  const openEditor = (initial) => setEditor(prev => ({ initial, key: (prev?.key ?? 0) + 1 }));
  const current = useThemeSchema().theme;
  const hint = current
    ? copy("settings.theme.wearing", { name: themeName(current.id, current.name || current.id) })
    : copy("settings.theme.default_hint");
  return (
    <div className="space-y-4">
      <SectionCard title={copy("studio.title")} subtitle={copy("studio.hint")}>
        <div className="tt-studio py-3">
          <div className="tt-studio-actions">
            <button data-primary="" type="button" onClick={() => openEditor(null)}>{copy("studio.create")}</button>
            <a className="tt-action" href={siteUrl("/themes")} target="_blank" rel="noopener noreferrer">{copy("studio.community")}</a>
          </div>
          {editor && <div className="mt-3"><PackEditor key={editor.key} initial={editor.initial} onClose={() => setEditor(null)} /></div>}
        </div>
      </SectionCard>
      <SectionCard title={copy("settings.theme.built_in")} subtitle={hint} action={modeControl}>
        <ThemeCards />
      </SectionCard>
      <SectionCard title={copy("settings.theme.custom_title")} subtitle={copy("settings.theme.custom_hint")}>
        <CustomTheme />
      </SectionCard>
      <SectionCard title={copy("settings.theme.io_title")}>
        <ThemeFiles onPack={openEditor} />
      </SectionCard>
    </div>
  );
}

// Restore exactly what the visible sliders edit. A saved background,
// hidden glass switches and an imported palette must survive either action.
function sliderValues(look) {
  const { transparency, blur, refraction, rim, light, dispersion } = look.glass;
  return {
    shape: { radius: look.shape.radius },
    glass: { transparency, blur, refraction, rim, light, dispersion },
  };
}

function RestoreSliders({ onRestore }) {
  const { look, theme, setLook } = useThemeSchema();
  const [previous, setPrevious] = useState(null);
  const initial = sliderValues(lookOf(theme));
  const current = sliderValues(look);
  const changed = JSON.stringify(initial) !== JSON.stringify(current);
  const canUndo = !changed && previous && previous.theme === theme;
  const Icon = canUndo ? Undo2 : RotateCcw;

  return (
    <Control type="button" className={cn(BUTTON_CLASS, "gap-1.5")} disabled={!changed && !canUndo}
      onClick={() => {
        setLook(canUndo ? previous.values : initial);
        setPrevious(canUndo ? null : { theme, values: current });
        onRestore();
      }}>
      <Icon size={14} aria-hidden />
      {canUndo ? copy("settings.theme.look.undo") : copy("settings.theme.look.restore")}
    </Control>
  );
}

function nextRevision(previous) {
  return previous + 1;
}

export function GlassSettingsPage() {
  const material = useMaterialDesktop();
  // Discard uncommitted numeric text even for a slider that was already
  // at its default. Its persistent value has not changed in that case.
  const [revision, resetInputs] = React.useReducer(nextRevision, 0);
  return (
    <div className="space-y-4">
      <InterfaceStyle material={material} />
      <SectionCard
        title={copy("settings.theme.look_title")}
        subtitle={copy("settings.theme.look_hint")}
        action={<RestoreSliders onRestore={resetInputs} />}
      >
        <LookSettings key={revision} />
      </SectionCard>
    </div>
  );
}
