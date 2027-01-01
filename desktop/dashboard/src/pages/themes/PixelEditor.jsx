import React, { useRef, useState } from "react";
import { Eraser, Pencil, RotateCcw, Undo2 } from "lucide-react";
import { copy } from "../../lib/copy";
import { MOTIONS, PIXELS } from "../../lib/theme/pack";
import seed from "../../content/themes/sprout-pixel.json";

export function PixelEditor({ sprite, onChange }) {
  const [brush, setBrush] = useState(2);
  const [current, setCurrent] = useState(0);
  const [history, setHistory] = useState([]);
  const grid = useRef(null);
  const stroke = useRef(null);
  const undo = () => {
    if (!history.length) return;
    onChange(history.at(-1));
    setHistory(history.slice(0, -1));
  };
  function replace(next) {
    setHistory(items => [...items.slice(-23), sprite]);
    onChange(next);
  }
  if (!sprite) {
    return (
      <button type="button" className="tw-button" onClick={() => { setHistory([]); onChange(seed); }}>
        <Pencil size={15} />{copy("studio.draw")}
      </button>
    );
  }
  function paint(index) {
    const draft = stroke.current ?? sprite;
    const data = draft.rows.join("").split("");
    if (data[index] === String(brush)) return;
    data[index] = String(brush);
    const next = { ...draft, rows: data.join("").match(/.{12}/g) };
    if (stroke.current) {
      stroke.current = next;
      onChange(next);
    } else replace(next);
  }
  function key(event) {
    const offset = { ArrowRight:1, ArrowLeft:-1, ArrowDown:PIXELS, ArrowUp:-PIXELS }[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(PIXELS * PIXELS - 1, current + offset));
    grid.current.children[next]?.focus();
  }
  function draw(event) {
    if (!stroke.current) return;
    const bounds = grid.current.getBoundingClientRect();
    const col = Math.floor(PIXELS * (event.clientX - bounds.left) / bounds.width);
    const row = Math.floor(PIXELS * (event.clientY - bounds.top) / bounds.height);
    if (col < 0 || row < 0 || col >= PIXELS || row >= PIXELS) return;
    paint(row * PIXELS + col);
  }
  function end() { stroke.current = null; }
  return (
    <div className="tt-pixel-tools">
      <div className="tw-line">
        <span>{copy("studio.canvas")}</span>
        <button className="tw-minor" type="button" onClick={() => onChange(undefined)}>{copy("studio.builtIn")}</button>
      </div>
      <div className="tt-pixel-body">
        <div className="tt-pixel-grid" role="group" ref={grid} aria-label={copy("studio.canvas")}
          onKeyDown={key}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            setHistory(items => [...items.slice(-23), sprite]);
            stroke.current = sprite;
            draw(event);
          }}
          onPointerMove={draw} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
          {sprite.rows.join("").split("").map((value,i) => (
            <button type="button" key={i} tabIndex={current === i ? 0 : -1} onFocus={() => setCurrent(i)}
              aria-label={copy("studio.cell", { x:i%PIXELS+1, y:Math.floor(i/PIXELS)+1, value })}
              style={{backgroundColor:sprite.colors[Number(value)-1] || "transparent"}}
              onClick={event => { if (!event.detail) paint(i); }} />
          ))}
        </div>
        <div className="tt-pixel-palette" role="group" aria-label={copy("studio.brush")}>
          {sprite.colors.map((color,i) => (
            <button key={i} type="button" style={{backgroundColor:color}} aria-pressed={brush === i+1}
              aria-label={copy("studio.pen",{n:i+1})} onClick={() => setBrush(i+1)} />
          ))}
          <button type="button" aria-label={copy("studio.eraser")} title={copy("studio.eraser")}
            aria-pressed={!brush} onClick={() => setBrush(0)}><Eraser size={16} /></button>
          <label>
            <Pencil size={15} />
            <input type="color" disabled={!brush} value={sprite.colors[brush-1] || sprite.colors[0]}
              aria-label={copy("studio.changePen")} onChange={event => {
                const colors = sprite.colors.slice();
                colors[brush-1] = event.target.value;
                replace({ ...sprite, colors });
              }} />
          </label>
          <button type="button" disabled={!history.length} onClick={undo} title={copy("studio.undo")} aria-label={copy("studio.undo")}><Undo2 size={16} /></button>
          <button type="button" onClick={() => replace(seed)} title={copy("studio.resetPixel")} aria-label={copy("studio.resetPixel")}><RotateCcw size={16} /></button>
        </div>
      </div>
      <p>{copy("studio.keyboard")}</p>
      <label className="tw-choice">
        <span>{copy("studio.motion")}</span>
        <select value={sprite.motion} onChange={event => replace({ ...sprite, motion:event.target.value })}>
          {MOTIONS.map(value => <option key={value} value={value}>{copy(`studio.${value}`)}</option>)}
        </select>
      </label>
    </div>
  );
}
