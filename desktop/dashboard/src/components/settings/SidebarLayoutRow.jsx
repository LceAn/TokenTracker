import React from "react";
import { copy } from "../../lib/copy";
import { COMMUNITY_LAYOUT, OFFICIAL_LAYOUT, useSidebarLayout } from "../../hooks/use-sidebar-layout.js";
import { SegmentedControl, SettingsRow } from "./Controls.jsx";

// Which arrangement of the sidebar to show. Both do the same things: the
// community edition starts on its own, and the layout the original project
// draws stays a choice away. The sidebar is on screen beside this page, so
// the change shows at once.
export function SidebarLayoutRow() {
  const [layout, setLayout] = useSidebarLayout();

  return (
    <SettingsRow
      label={copy("settings.appearance.sidebar_layout.label")}
      hint={copy("settings.appearance.sidebar_layout.hint")}
      control={
        <SegmentedControl
          options={[
            { value: COMMUNITY_LAYOUT, label: copy("settings.appearance.sidebar_layout.community") },
            { value: OFFICIAL_LAYOUT, label: copy("settings.appearance.sidebar_layout.official") },
          ]}
          value={layout}
          onChange={setLayout}
        />
      }
    />
  );
}
