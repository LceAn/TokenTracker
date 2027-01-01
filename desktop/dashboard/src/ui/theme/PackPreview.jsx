import React from "react";
import { copy } from "../../lib/copy";
import { DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { ClawdAnimated } from "../foundation/ClawdAnimated.jsx";
import "./studio.css";

const series = [22, 38, 27, 48, 61, 45, 58, 86, 72, 100, 88, 64, 78, 96];
const sizes = { small: 48, medium: 66, large: 84 };

// A sample scene only. No account data or imported image is loaded for a tile.
export function PackPreview({ pack, mode }) {
  const { dashboard, widget, pet } = pack;
  const colors = (dashboard?.theme?.colors ?? DEFAULT_PREVIEW)[mode];
  const look = dashboard?.theme ?? dashboard?.look;
  const tint = widget && widget.accent !== "auto" ? widget.accent : colors.accent;
  const style = {
    "--scene-accent": dashboard ? colors.accent : tint,
    "--scene-ink": colors.text, "--scene-surface": colors.surface,
    "--scene-bg": colors.bg, "--scene-widget": tint,
    "--scene-radius": (look?.shape.radius ?? 1) * 12 + "px",
    "--scene-font": dashboard?.font === "serif" ? "Georgia, serif" : dashboard?.font === "mono" ? "monospace" : "system-ui",
    "--scene-size": (dashboard?.scale ?? 100) * 0.16 + "px",
  };
  return (
    <div className="tt-scene" data-dashboard={!!dashboard} data-widget={!!widget} data-pet={!!pet} style={style} aria-hidden>
      {dashboard && (
        <div className="tt-scene-window" data-card={dashboard.cards}>
          <div className="tt-scene-dots"><i /><i /><i /></div>
          <strong>{"12.8M"}</strong>
          <div className="tt-scene-chart">
            {series.map((height, index) => <i key={index} style={{ height: height + "%" }} />)}
          </div>
        </div>
      )}
      {widget && (
        <div className="tt-scene-meter" data-bar={widget.bar}>
          <div><span>{copy("quota.remaining")}</span><strong>{"72%"}</strong></div>
          <div className="tt-scene-track"><i /></div>
          {widget.showReset !== false && <small>{copy("widgets.preview.reset_hours_minutes", { hours: 2, minutes: 35 })}</small>}
        </div>
      )}
      {pet && (
        <div className="tt-scene-pet">
          <ClawdAnimated state="idle-living" size={sizes[pet.size]} character={pet.character} botColor={pet.botColor} />
        </div>
      )}
    </div>
  );
}
