import React from "react";
import { BarChart3, CalendarDays, Layers, Moon, Settings2, Sun } from "lucide-react";
import { copy } from "../../lib/copy";
import { DEFAULT_PREVIEW } from "../../content/themes/built-ins.js";
import { WidgetFace, PackCompanion } from "../../ui/theme/PortableParts.jsx";

import { MenuStrip, ShortcutPreview } from "../../ui/theme/MenuBar.jsx";

const bars = [28,44,30,62,46,33,40,73,84,48,62,54,40,78,65,89,72,55,77,100,85,72,88,58];
const sizes = { small: 66, medium: 86, large: 105 };

// This artwork is tinted with the draft's own colours. Imported backgrounds
// never trigger a network request while someone is browsing another person's pack.
export function Landscape() {
  return (
    <svg className="tw-hills" aria-hidden="true" viewBox="0 0 660 360" preserveAspectRatio="none" fill="currentColor">
      <path opacity=".12" d="M0 209C82 129 116 172 164 160S257 93 317 119S412 202 498 149S606 67 660 95V360H0Z" />
      <path opacity=".19" d="M0 113C95 118 142 252 250 229S377 115 470 150S556 228 660 153V360H0Z" />
      <path opacity=".29" d="M0 185C135 283 200 162 316 214S491 301 660 184V360H0Z" />
      <path opacity=".35" d="M0 218C79 192 172 280 271 282S507 152 660 261V360H0Z" />
      <path opacity=".45" d="M0 308C113 239 247 333 365 325S538 251 660 303V360H0Z" />
    </svg>
  );
}

function SampleDashboard({ dashboard }) {
  return (
    <div className="tw-window" data-depth={dashboard.cards} data-edge={dashboard.edge}>
      <div className="tw-window-bar"><i /><i /><i /><span>{copy("shared.app_name")}</span></div>
      <div className="tw-window-body">
        <div className="tw-rail">
          <BarChart3 /><CalendarDays /><Layers /><Settings2 />
        </div>
        <div className="tw-plot">
          <span>{copy("menubar.metric.total_tokens")}</span>
          <strong>{"12.8M"}</strong>
          <div className="tw-bars">
            {bars.map((value,index) => <i key={index} style={{ height: value + "%" }} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function SampleWidget({ widget }) {
  return (
    <div className="tw-meter" data-layout={widget.layout} data-skin={widget.skin} data-bar={widget.bar}>
      <WidgetFace widget={widget} />
    </div>
  );
}

export function WorkshopPreview({ pack, mode, onMode }) {
  const { dashboard, widget, pet, menubar } = pack;
  const look = dashboard?.theme ?? dashboard?.look;
  const palette = (dashboard?.theme?.colors ?? DEFAULT_PREVIEW)[mode];
  const tone = widget?.accent ?? menubar?.accent;
  const tint = tone && tone !== "auto" ? tone : palette.accent;
  const style = {
    "--instrument-accent": palette.accent,
    "--tw-tint": dashboard ? palette.accent : tint, "--tw-ink": palette.text,
    "--tw-bg": palette.bg, "--tw-paper": palette.surface, "--tw-quota": tint,
    "--tw-edge": palette.border, "--tw-caption": palette.muted,
    "--tw-radius": (look?.shape.radius ?? 1) * 16 + "px",
    "--tw-font": dashboard?.font === "serif" ? "Georgia, serif" : dashboard?.font === "mono" ? "Geist Mono, monospace" : "inherit",
    "--tw-scale": (dashboard?.scale ?? 100) / 100,
    "--tw-alpha": (look?.glass.surfaces ? 1 - look.glass.transparency * 0.48 : 1) * 100 + "%",
    "--tw-blur": (look?.glass.blur ?? 0) + "px",
  };
  return (
    <div className="tw-canvas" style={style} data-mode={mode} data-aurora={look?.backdrop.kind === "aurora"}>
      <Landscape />
      <div className="tw-canvas-head" style={{ color: DEFAULT_PREVIEW[mode].text, "--tw-paper": DEFAULT_PREVIEW[mode].surface }}>
        <span>{copy("themes.preview")}</span>
        <div className="tw-modes" role="group" aria-label={copy("themes.preview")}>
          {["light","dark"].map(value => (
            <button type="button" key={value} aria-pressed={value === mode}
              aria-label={copy(`settings.appearance.theme.${value}`)} title={copy(`settings.appearance.theme.${value}`)}
              onClick={() => onMode(value)}>
              {value === "light" ? <Sun /> : <Moon />}
            </button>
          ))}
        </div>
      </div>
      <div className="tw-objects" aria-hidden="true" data-window={!!dashboard} data-widget={!!widget} data-pet={!!pet} data-menu={!!menubar}>
        {menubar && (
          <div className="tw-bar">
            <MenuStrip bar={menubar} pet={pet} dropdown />
            {!dashboard && !widget && !pet && <ShortcutPreview bar={menubar} />}
          </div>
        )}
        {dashboard && <SampleDashboard dashboard={dashboard} />}
        {widget && <SampleWidget widget={widget} />}
        {pet && (
          <div className="tw-companion">
            <PackCompanion pet={pet} size={sizes[pet.size]} />
          </div>
        )}
      </div>
      {!dashboard && !widget && !pet && !menubar && <p className="tw-none">{copy("themes.choose")}</p>}
    </div>
  );
}
