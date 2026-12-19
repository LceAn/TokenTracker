import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Settings } from "lucide-react";
import { copy } from "../../lib/copy";
import { isLocalDashboardHost } from "../../lib/host-mode";
import { LIMIT_DISPLAY_MODES, useLimitsDisplayPrefs } from "../../hooks/use-limits-display-prefs.js";
// This fork: the Limits page's own layout, kept apart from the preferences above.
import { useLimitsLayoutPrefs } from "../../hooks/use-limits-layout-prefs.js";
import { useSectionView } from "../../hooks/use-section-view.js";
import { Button } from "../../ui/components/Button.jsx";
import { LimitsSettingsPanel } from "../LimitsSettingsPanel.jsx";
import { CustomCreditSettings } from "./CustomCreditSettings.jsx";
import { SectionCard, SegmentedControl, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { SectionTabs } from "./SectionTabs.jsx";

// Usage & Limits has a page for how usage is shown, one for the custom credit
// service, and one for the providers. The service keeps an API key on this
// device, so its page exists only where a local app is backing the dashboard.
const DISPLAY_VIEW = "display";
const CUSTOM_VIEW = "custom";
const PROVIDERS_VIEW = "providers";
const VIEWS = [DISPLAY_VIEW, CUSTOM_VIEW, PROVIDERS_VIEW];
const VIEW_OPTIONS = [
  { id: DISPLAY_VIEW, label: "settings.limits.view.display" },
  { id: CUSTOM_VIEW, label: "settings.limits.view.custom" },
  { id: PROVIDERS_VIEW, label: "settings.limits.providers" },
];

function LimitsDisplayModeControl({ prefs }) {
  return (
    <SegmentedControl
      options={[
        { value: LIMIT_DISPLAY_MODES.USED, label: copy("limits.settings.display_mode_used") },
        { value: LIMIT_DISPLAY_MODES.REMAINING, label: copy("limits.settings.display_mode_remaining") },
      ]}
      value={prefs.displayMode}
      onChange={prefs.setDisplayMode}
    />
  );
}

/**
 * @param {object} props
 * @param {boolean} [props.active] - whether Usage & Limits is the section
 *   shown. Sections stay mounted while hidden, so the page that reads the
 *   custom credit settings waits for this.
 */
export function LimitsSection({ active = true }) {
  const limitsPrefs = useLimitsDisplayPrefs();
  const layoutPrefs = useLimitsLayoutPrefs();
  const navigate = useNavigate();
  const views = useMemo(
    () => (isLocalDashboardHost() ? VIEWS : VIEWS.filter((view) => view !== CUSTOM_VIEW)),
    [],
  );
  const { view, selectView } = useSectionView(views);

  return (
    <div className="space-y-4">
      <SectionTabs
        ariaLabel="settings.limits.view.label"
        options={VIEW_OPTIONS.filter((option) => views.includes(option.id))}
        value={view}
        onChange={selectView}
      />
      {view === DISPLAY_VIEW && (
        <SectionCard title={copy("settings.limits.view.display")}>
          <SettingsRow
            label={copy("limits.settings.display_mode_label")}
            control={<LimitsDisplayModeControl prefs={limitsPrefs} />}
          />
          <SettingsRow
            label={copy("settings.limits.showSubscriptions")}
            hint={copy("settings.limits.showSubscriptionsHint")}
            control={
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate("/limits?openSubscriptions=1")}
                  aria-label={copy("limits.page.openSubscriptions")}
                  title={copy("limits.page.openSubscriptions")}
                  className="!h-7 !w-7 !p-0 text-oai-gray-500 hover:text-oai-black dark:text-oai-gray-400 dark:hover:text-white"
                >
                  <Settings size={14} aria-hidden />
                </Button>
                <ToggleSwitch
                  checked={limitsPrefs.showSubscriptions !== false}
                  onChange={() => limitsPrefs.setShowSubscriptions(!limitsPrefs.showSubscriptions)}
                  ariaLabel={copy("settings.limits.showSubscriptions")}
                />
              </div>
            }
          />
          <SettingsRow
            label={copy("limits.settings.hideUnconnected")}
            hint={copy("limits.settings.hideUnconnectedHint")}
            control={
              <ToggleSwitch
                checked={layoutPrefs.hideUnconnected}
                onChange={() => layoutPrefs.setHideUnconnected(!layoutPrefs.hideUnconnected)}
                ariaLabel={copy("limits.settings.hideUnconnected")}
              />
            }
          />
        </SectionCard>
      )}
      {view === CUSTOM_VIEW && <CustomCreditSettings active={active} />}
      {view === PROVIDERS_VIEW && (
        <SectionCard title={copy("settings.limits.providers")}>
          <LimitsSettingsPanel prefs={limitsPrefs} />
        </SectionCard>
      )}
    </div>
  );
}
