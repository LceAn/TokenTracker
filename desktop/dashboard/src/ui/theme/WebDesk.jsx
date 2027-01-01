import React, { useEffect, useState } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, Pause, Play, RotateCcw, X } from "lucide-react";
import { copy } from "../../lib/copy";
import { readDesk, pinDesk, watchDesk } from "./web-desk";
import { PackCompanion, WidgetFace } from "./PortableParts.jsx";
import "./web-desk.css";

function RunningWidget({ widget }) {
  const duration = (widget.minutes ?? 25) * 60;
  const [left, setLeft] = useState(duration);
  const [end, setEnd] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!end && widget.kind !== "clock") return;
    function tick() {
      const time = new Date();
      if (end) {
        const next = Math.max(0, Math.ceil((end - time.getTime()) / 1000));
        setLeft(next);
        if (!next) setEnd(0);
      } else setNow(time);
    }
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [end, widget.kind]);
  function toggle() {
    if (end) {
      setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
      setEnd(0);
    } else setEnd(Date.now() + (left || duration) * 1000);
  }
  return (
    <div className="tt-desk-meter" style={{ "--meter-color": widget.accent === "auto" ? "var(--brand-primary, currentColor)" : widget.accent }}>
      <WidgetFace widget={widget} date={now} seconds={left} pinned />
      {widget.kind === "focus" && (
        <>
          {!left && <span role="status">{copy("studio.complete")}</span>}
          <div className="tt-desk-row">
            <button type="button" onClick={toggle}>
              {end ? <Pause size={13} /> : <Play size={13} />}
              {copy(end ? "studio.pause" : "studio.start")}
            </button>
            <button type="button" onClick={() => { setEnd(0); setLeft(duration); }} aria-label={copy("studio.restart")}>
              <RotateCcw size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function WebDesk() {
  const [desk, setDesk] = useState(readDesk);
  const [minimized, setMinimized] = useState(false);
  const [left, setLeft] = useState(false);
  useEffect(() => watchDesk(next => { setDesk(next); setMinimized(false); }), []);
  if (!desk) return null;
  const { widget, pet } = desk;
  return (
    <aside className="tt-web-desk" aria-label={copy("studio.desk")} data-side={left ? "left" : "right"}>
      <div className="tt-desk-row">
        <button type="button" title={copy("studio.flip")} aria-label={copy("studio.flip")} onClick={() => setLeft(!left)}>
          <ArrowLeftRight size={14} />
        </button>
        <button type="button" aria-label={copy(minimized ? "studio.restore" : "studio.collapse")}
          aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}>
          {minimized ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <button type="button" title={copy("studio.unpin")} aria-label={copy("studio.unpin")} onClick={() => pinDesk(null)}><X size={15} /></button>
      </div>
      <div hidden={minimized}>
        {pet && <div className="tt-desk-pet"><PackCompanion pet={pet} size={{ small:48,medium:70,large:96 }[pet.size]} /></div>}
        {widget && <RunningWidget key={JSON.stringify(widget)} widget={widget} />}
      </div>
    </aside>
  );
}
