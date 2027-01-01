import React, { useState } from "react";
import { ArrowLeft, CheckCircle2, CircleAlert, WandSparkles } from "lucide-react";
import { copy } from "../../lib/copy";
import { contrastRatio, parseHex, toHex } from "../../lib/theme/color";
import { COLOR_KEYS, MIN_CONTRAST } from "../../lib/theme/schema";

const modes = ["light", "dark"];
const modeName = mode => copy(`settings.appearance.theme.${mode}`);
const colourName = id => id === "accent" ? copy("studio.accent") : copy(`themes.colour.${id}`);

function contrast(colors, text = parseHex(colors.text)) {
  return Math.min(...["bg", "surface"].map(key => contrastRatio(text, parseHex(colors[key]))));
}

// Use the same two surfaces and cutoff as the desktop importer.
export function unreadableMode(theme) {
  return theme && modes.find(mode => {
    return contrast(theme.colors[mode]) < MIN_CONTRAST;
  });
}

function suggestedText(colors) {
  let best = null;
  let score = MIN_CONTRAST;
  for (let v = 0; v <= 255; v++) {
    const sample = { r: v, g: v, b: v };
    const ratio = contrast(colors, sample);
    if (ratio >= score) {
      best = toHex(sample);
      score = ratio;
    }
  }
  return best;
}

function ColourField({ title, value, set }) {
  const [input, setInput] = useState(null);
  const asHex = raw => parseHex(raw.startsWith("#") ? raw : "#" + raw);
  function type(raw) {
    setInput(raw);
    const rgb = asHex(raw);
    if (rgb && raw.replace("#", "").length === 6) set(toHex(rgb));
  }
  function finish() {
    const rgb = input && asHex(input);
    if (rgb && toHex(rgb) !== value) set(toHex(rgb));
    setInput(null);
  }
  return (
    <div className="tw-channel">
      <label className="tw-chip" style={{ backgroundColor: value }} title={title}>
        <input type="color" value={value} onChange={e => { setInput(null); set(e.target.value); }} aria-label={title} />
      </label>
      <label>
        <span>{title}</span>
        <input type="text" aria-label={title + " HEX"} spellCheck={false} autoComplete="off"
          value={input ?? value.toUpperCase()} aria-invalid={input !== null && !asHex(input)}
          onFocus={e => e.target.select()} onChange={e => type(e.target.value.trim())} maxLength={7}
          onBlur={finish} onKeyDown={e => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setInput(null);
          }} />
      </label>
    </div>
  );
}

export function PaletteTools({ theme, change, mode, onMode, onBack }) {
  const colors = theme.colors[mode];
  const ratio = contrast(colors);
  const weak = ratio < MIN_CONTRAST;
  const fix = weak ? suggestedText(colors) : null;
  function update(id, value) {
    change({ theme: { ...theme, colors: { ...theme.colors, [mode]: { ...colors, [id]: value } } } });
  }
  return (
    <div className="tw-fine">
      <div className="tw-line">
        <button type="button" className="tw-minor" onClick={onBack}>
          <ArrowLeft size={15} />{copy("studio.dashboard")}
        </button>
        <div className="tw-polarity" role="group" aria-label={copy("themes.colour.edit")}>
          {modes.map(id => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}>{modeName(id)}</button>
          ))}
        </div>
      </div>
      <div className="tw-channel-grid" key={mode}>
        {COLOR_KEYS.map(id => (
          <ColourField key={id} title={colourName(id)} value={colors[id]} set={value => update(id, value)} />
        ))}
      </div>
      <div className="tw-check-text" data-weak={weak}>
        {weak ? <CircleAlert size={15} /> : <CheckCircle2 size={15} />}
        <span>{copy("themes.colour.contrast")} <b>{ratio.toFixed(2)}{":1"}</b></span>
        {fix && <button type="button" className="tw-minor" onClick={() => update("text", fix)}>
          <WandSparkles size={14} />{copy("themes.colour.fix")}
        </button>}
      </div>
    </div>
  );
}
