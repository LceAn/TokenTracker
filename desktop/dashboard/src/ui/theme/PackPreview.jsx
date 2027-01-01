import React from "react";
import { DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { WidgetFace, PackCompanion } from "./PortableParts.jsx";
import { MenuStrip } from "./MenuBar.jsx";
import "./studio.css";

const series = [22, 38, 27, 48, 61, 45, 58, 86, 72, 100, 88, 64, 78, 96];
const sizes = { small: 48, medium: 66, large: 84 };

// A sample scene only. No account data or imported image is loaded for a tile.
export function PackPreview({ pack, mode }) {
  const { dashboard, widget, pet, menubar } = pack;
  const colors = (dashboard?.theme?.colors ?? DEFAULT_PREVIEW)[mode];
  const look = dashboard?.theme ?? dashboard?.look;
  const tone = widget?.accent ?? menubar?.accent;
  const tint = tone && tone !== "auto" ? tone : colors.accent;
  const style = {
    "--instrument-accent": colors.accent,
    "--scene-accent": dashboard ? colors.accent : tint,
    "--scene-ink": colors.text, "--scene-surface": colors.surface,
    "--scene-bg": colors.bg, "--scene-widget": tint,
    "--scene-radius": (look?.shape.radius ?? 1) * 12 + "px",
    "--scene-font": dashboard?.font === "serif" ? "Georgia, serif" : dashboard?.font === "mono" ? "monospace" : "system-ui",
    "--scene-size": (dashboard?.scale ?? 100) * 0.16 + "px",
  };
  return (
    <div className="tt-scene" data-dashboard={!!dashboard} data-widget={!!widget} data-pet={!!pet} data-menu={!!menubar} style={style} aria-hidden>
      {menubar && <div className="tt-scene-menu"><MenuStrip bar={menubar} pet={pet} dropdown /></div>}
      {dashboard && (
        <div className="tt-scene-window" data-card={dashboard.cards} data-edge={dashboard.edge}>
          <div className="tt-scene-dots"><i /><i /><i /></div>
          <strong>{"12.8M"}</strong>
          <div className="tt-scene-chart">
            {series.map((height, index) => <i key={index} style={{ height: height + "%" }} />)}
          </div>
        </div>
      )}
      {widget && (
        <div className="tt-scene-meter" data-layout={widget.layout} data-skin={widget.skin} data-bar={widget.bar}>
          <WidgetFace widget={widget} />
        </div>
      )}
      {pet && (
        <div className="tt-scene-pet">
          <PackCompanion pet={pet} size={sizes[pet.size]} />
        </div>
      )}
    </div>
  );
}
