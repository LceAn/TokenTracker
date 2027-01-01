import React from "react";
import { copy } from "../../lib/copy";
import { ClawdAnimated } from "../foundation/ClawdAnimated.jsx";
import "./portable-parts.css";

export function PackCompanion({ pet, size }) {
  const { sprite } = pet;
  if (!sprite) {
    return <ClawdAnimated state="idle-living" size={size} character={pet.character} botColor={pet.botColor} />;
  }
  return (
    <svg className="tt-pixel-friend" width={size} height={size} viewBox="0 0 12 12" data-motion={sprite.motion}
      shapeRendering="crispEdges" aria-hidden="true">
      {sprite.rows.join("").split("").map((cell,i) => {
        if (cell === "0") return null;
        return <rect key={i} x={i%12} y={Math.floor(i/12)} width={1} height={1} fill={sprite.colors[Number(cell)-1]} />;
      })}
    </svg>
  );
}

const two = n => String(n).padStart(2, "0");
export function widgetReading(widget, date, seconds) {
  const kind = widget.kind ?? "quota";
  if (kind === "calendar") {
    const current = date ?? new Date(2027,0,8);
    const progress = (current.getDay()+6)%7;
    return { value: two(current.getMonth()+1)+"/"+two(current.getDate()), percent: (progress+1)*100/7,
      caption: copy("studio.calendar"), week:progress };
  }
  if (kind === "clock") {
    const h = date?.getHours() ?? 14;
    const m = date?.getMinutes() ?? 36;
    return { value: two(h) + ":" + two(m) + (widget.seconds ? ":" + two(date?.getSeconds() ?? 0) : ""), percent: (h * 60 + m) / 14.4, caption: copy("studio.clock") };
  }
  if (kind === "focus") {
    const total = (widget.minutes ?? 25) * 60;
    const left = seconds ?? total;
    return { value: two(Math.floor(left / 60)) + ":" + two(left % 60),
      percent: 100 * left / total, caption: copy("studio.focus") };
  }
  return { value: "72%", percent: 72, caption: copy("quota.remaining") };
}

// Pure preview. Only the explicitly pinned clock and timer run an interval.
export function WidgetFace({ widget, date, seconds, pinned }) {
  const { caption, percent, value, week } = widgetReading(widget, date, seconds);
  const calendar = widget.kind === "calendar";
  const quota = !widget.kind || widget.kind === "quota";
  return (
    <div className="tt-portable-face" data-face={calendar ? "calendar" : widget.face ?? "bar"} data-bar={widget.bar} data-layout={widget.layout}
      style={{ "--progress": percent + "%" }}>
      <div className="tt-portable-row">
        <span><bdi>{widget.caption || caption}</bdi></span><strong>{value}</strong>
      </div>
      {calendar ? <div className="tt-week">
        {Array.from(copy("studio.weekdays")).map((day,i) => (
          <span key={i} data-active={week === i} aria-current={week === i ? "date" : undefined}>{day}</span>
        ))}
      </div> : <div className="tt-portable-gauge" aria-hidden><i /></div>}
      {quota && widget.showReset !== false && <small>{copy("widgets.preview.reset_hours_minutes", { hours: 2, minutes: 35 })}</small>}
      {quota && pinned && <small>{copy("studio.demo")}</small>}
    </div>
  );
}
