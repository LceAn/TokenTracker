// This fork: the Theme page under Settings, Appearance — the themes that come
// with the app and the default look as cards to choose from, a theme of one's
// own from an accent and a tone, the glass and the corners the page wears,
// and a theme brought in or given out as a tt-theme/v1 file. What is chosen
// here is worn by the whole page at once.
//
// The validator that counts raw text in a JSX file takes anything between a
// closing angle bracket and the next opening one for words, so every block of
// markup here sits directly inside a function of its own.
import React, { useRef, useState } from "react";
import { Pipette } from "lucide-react";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { MAX_IMAGE, parseTheme, serializeTheme } from "../../lib/theme/schema";
import { liquidOf, withLiquid } from "../../lib/theme/look";
import { ACCENT_PRESETS, CUSTOM_THEME_ID, previewOf, themeFromAccent, toneOf } from "../../lib/theme/tokens";
import { BUILT_IN_THEMES, DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { downloadBlobAsFile } from "../../ui/share/capture-share-card";
import { showToast } from "../../ui/components/Toast.jsx";
import { Control } from "../../ui/components/GlassControls.jsx";
import { useAppearance } from "../../ui/foundation/AppearanceProvider.jsx";
import { useThemeSchema } from "../../ui/foundation/ThemeSchemaProvider.jsx";
import { SectionCard, SegmentedControl, SettingsRow, Slider, ToggleSwitch } from "./Controls.jsx";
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

/** A theme's name as this page says it: the ones that come with the app have a name in each language. */
function themeName(id, fallback) {
  if (id === "sea-salt") return copy("settings.theme.name.sea-salt");
  if (id === "amber") return copy("settings.theme.name.amber");
  if (id === "violet") return copy("settings.theme.name.violet");
  if (id === "sakura") return copy("settings.theme.name.sakura");
  if (id === "graphite") return copy("settings.theme.name.graphite");
  return fallback;
}

function toneLabel(tone) {
  if (tone === "warm") return copy("settings.theme.tone.warm");
  if (tone === "cool") return copy("settings.theme.tone.cool");
  if (tone === "accent") return copy("settings.theme.tone.accent");
  return copy("settings.theme.tone.gray");
}

function Preview({ colours }) {
  return (
    <span
      className="block overflow-hidden rounded-lg border border-oai-gray-200 dark:border-oai-gray-700"
      style={{ background: colours.bg }}
      aria-hidden
    >
      <span className="block border-b" style={{ background: colours.surface, borderColor: colours.muted }}>
        <span className="flex items-center gap-1.5 px-2.5 py-2">
          <span className="h-2 w-2 rounded-full" style={{ background: colours.accent }} />
          <span className="h-1.5 w-8 rounded-full" style={{ background: colours.text, opacity: 0.8 }} />
          <span className="ml-auto h-3 w-3 rounded-full" style={{ background: colours.accent, opacity: 0.25 }} />
        </span>
      </span>
      <span className="flex flex-col gap-1.5 px-2.5 py-2.5">
        <span className="h-1.5 w-3/4 rounded-full" style={{ background: colours.text, opacity: 0.85 }} />
        <span className="h-1.5 w-1/2 rounded-full" style={{ background: colours.text, opacity: 0.4 }} />
        <span className="mt-1 h-4 w-10 rounded-md" style={{ background: colours.accent }} />
      </span>
    </span>
  );
}

// A card is a plain button, not a glass control: a control is made a pill of
// one fixed height, and a card holds a picture and a name.
function ThemeCard({ id, name, author, preview, selected, onPick }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={name}
      title={author ? copy("settings.theme.by", { name: author }) : undefined}
      onClick={onPick}
      className={cn(
        "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-oai-white p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oai-brand-500 dark:bg-oai-gray-900",
        selected
          ? "border-oai-brand-500 ring-1 ring-oai-brand-500"
          : "border-oai-gray-200 hover:border-oai-gray-300 dark:border-oai-gray-800 dark:hover:border-oai-gray-700",
      )}
    >
      <Preview colours={preview} />
      <span className="truncate text-xs font-medium text-oai-black dark:text-oai-white">{name}</span>
    </button>
  );
}

function ThemeCards() {
  const palette = useThemeSchema();
  const mode = palette.mode;
  const current = palette.theme;
  // A theme that comes with the app is checked like any other before it is offered.
  const offered = BUILT_IN_THEMES.map((theme) => ({ theme: parseTheme(theme).theme, name: themeName(theme.id, theme.name), author: theme.author || "" }))
    .filter((entry) => entry.theme);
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
    if (theme) palette.setTheme(theme, { keepLook });
    else palette.resetTheme();
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => (
        <ThemeCard
          key={card.id || "default"}
          id={card.id}
          name={card.name}
          author={card.author}
          preview={card.preview}
          selected={current ? current.id === card.id : card.id === ""}
          onPick={() => pick(card.theme)}
        />
      ))}
      {own ? (
        <ThemeCard
          id={own.id}
          name={own.name || copy("settings.theme.custom_name")}
          author={own.author}
          preview={previewOf(own)[mode]}
          selected
          onPick={() => pick(own, true)}
        />
      ) : null}
    </div>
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
          <span className="flex flex-wrap items-center gap-2" role="group" aria-label={copy("settings.theme.accent")}>
            {ACCENT_PRESETS.map((colour) => (
              <Swatch key={colour} colour={colour} label={colour} selected={accent === colour} onPick={(next) => make(next, tone)} />
            ))}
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
          <SegmentedControl
            ariaLabel={copy("settings.theme.look.backdrop")}
            options={options}
            value={backdrop.kind}
            onChange={(kind) => setLook({ backdrop: { kind } })}
          />
          {backdrop.kind === "image" ? (
            <span className="flex items-center gap-2">
              {backdrop.image ? (
                <img src={backdrop.image} alt="" className="h-8 w-12 rounded border border-oai-gray-200 object-cover dark:border-oai-gray-700" />
              ) : null}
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

/** The glass and the corners the page wears, with the default look or with a theme. */
function LookSettings() {
  const { look, setLook } = useThemeSchema();
  const glass = look.glass;
  return (
    <>
      <LiquidSwitch />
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
      <SettingsRow
        label={copy("settings.theme.look.liquid")}
        hint={copy("settings.theme.look.liquid_hint")}
        control={<Slider label={copy("settings.theme.look.liquid")} min={0} max={200} value={Math.round(liquidOf(look) * 100)} text={percent(liquidOf(look))} onChange={(next) => setLook(withLiquid(look, next / 100))} />}
      />
      <BackdropRow />
      <SettingsRow
        label={copy("settings.theme.look.radius")}
        hint={copy("settings.theme.look.radius_hint")}
        control={<Slider label={copy("settings.theme.look.radius")} min={0} max={200} value={Math.round(look.shape.radius * 100)} text={percent(look.shape.radius)} onChange={(next) => setLook({ shape: { radius: next / 100 } })} />}
      />
    </>
  );
}

function ThemeFiles() {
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
    if (file) bringIn(await file.text());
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
export function ThemePalette() {
  const current = useThemeSchema().theme;
  const hint = current
    ? copy("settings.theme.wearing", { name: themeName(current.id, current.name || current.id) })
    : copy("settings.theme.default_hint");
  return (
    <div className="space-y-4">
      <SectionCard title={copy("settings.theme.built_in")} subtitle={hint}>
        <ThemeCards />
      </SectionCard>
      <SectionCard title={copy("settings.theme.custom_title")} subtitle={copy("settings.theme.custom_hint")}>
        <CustomTheme />
      </SectionCard>
      <SectionCard title={copy("settings.theme.look_title")} subtitle={copy("settings.theme.look_hint")}>
        <LookSettings />
      </SectionCard>
      <SectionCard title={copy("settings.theme.io_title")}>
        <ThemeFiles />
      </SectionCard>
    </div>
  );
}
