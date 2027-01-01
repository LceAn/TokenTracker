import React from "react";
import { BarChart3, Check, Gauge, History, LayoutGrid, Settings, Trophy, UserRound, Zap } from "lucide-react";
import { copy } from "../../lib/copy";
import {
  COMMUNITY_LAYOUT, COMMUNITY_V1_LAYOUT, FOCUS_LAYOUT, GRID_LAYOUT, OFFICIAL_LAYOUT, RAIL_LAYOUT, useSidebarLayout,
} from "../../hooks/use-sidebar-layout.js";
import { useSidebarTint } from "../../hooks/use-sidebar-tint.js";
import { SegmentedControl, SettingsRow } from "./Controls.jsx";

const layouts = [
  [COMMUNITY_LAYOUT, "settings.appearance.sidebar_layout.community", "settings.sidebar.top"],
  [COMMUNITY_V1_LAYOUT, "settings.appearance.sidebar_layout.communityV1", "settings.sidebar.bottom"],
  [OFFICIAL_LAYOUT, "settings.appearance.sidebar_layout.official", "settings.sidebar.upstream"],
  [FOCUS_LAYOUT, "settings.sidebar.focus", "settings.sidebar.focus_hint"],
  [RAIL_LAYOUT, "settings.sidebar.rail", "settings.sidebar.rail_hint"],
  [GRID_LAYOUT, "settings.sidebar.grid", "settings.sidebar.grid_hint"],
];
const icons = [BarChart3, History, Gauge, Trophy, LayoutGrid, Settings];

function LayoutSample({ id }) {
  const accountTop = id === COMMUNITY_V1_LAYOUT || id === OFFICIAL_LAYOUT;
  const HeaderIcon = accountTop ? UserRound : Zap;
  const FooterIcon = accountTop ? Zap : UserRound;
  return (
    <span className="tt-nav-sample" data-preview={id} aria-hidden>
      <span className="tt-nav-sample-bar">
        <span><HeaderIcon size={10} /><i /></span>
        <span className="tt-nav-sample-items">
          {icons.slice(0, id === RAIL_LAYOUT ? 4 : 6).map((Icon, index) => (
            <span key={index}><Icon size={8} /><i /></span>
          ))}
        </span>
        <span>{id !== OFFICIAL_LAYOUT && <FooterIcon size={10} />}<i /></span>
      </span>
      <span className="tt-nav-sample-pane"><i /><i /><i /></span>
    </span>
  );
}

export function SidebarLayoutRow() {
  const [layout, setLayout] = useSidebarLayout();
  const [tint, setTint] = useSidebarTint();
  const label = copy("settings.appearance.sidebar_layout.label");
  const tintLabel = copy("settings.sidebar.icons");
  return (
    <>
      <div data-settings-label={label} className="py-4">
        <h3 className="text-sm font-medium">{label}</h3>
        <div className="tt-sidebar-samples" role="group" aria-label={label}>
          {layouts.map(([id, key, hint]) => (
            <button key={id} type="button" aria-pressed={layout === id} aria-label={copy(key)}
              className="tt-focus-ring" onClick={() => setLayout(id)}>
              <LayoutSample id={id} />
              <span className="flex justify-between gap-1 items-center text-sm font-semibold">
                {copy(key)}
                {layout === id && <Check size={16} aria-hidden className="shrink-0" />}
              </span>
              <span className="block text-xs leading-5 opacity-75">{copy(hint)}</span>
            </button>
          ))}
        </div>
      </div>
      {layout !== OFFICIAL_LAYOUT && (
        <SettingsRow label={tintLabel} control={
          <SegmentedControl ariaLabel={tintLabel} value={tint} onChange={setTint} options={[
            { value: "auto", label: copy("settings.sidebar.auto") },
            { value: "color", label: copy("settings.sidebar.color") },
            { value: "mono", label: copy("settings.sidebar.mono") },
          ]} />
        } />
      )}
    </>
  );
}
