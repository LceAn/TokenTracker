import React, { useEffect, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { copy } from "../../lib/copy";
import { WidgetFace } from "./PortableParts.jsx";

export function RunningWidget({ widget }) {
  const duration = (widget.minutes ?? 25) * 60;
  const [left, setLeft] = useState(duration);
  const [end, setEnd] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!end && widget.kind !== "clock" && widget.kind !== "calendar") return;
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
    <div className="tt-desk-meter" data-layout={widget.layout} data-skin={widget.skin} style={{ "--meter-color": widget.accent === "auto" ? "var(--brand-primary, currentColor)" : widget.accent }}>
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
