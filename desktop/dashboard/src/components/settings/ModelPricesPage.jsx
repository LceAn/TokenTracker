import React, { useMemo } from "react";
import { useSectionView } from "../../hooks/use-section-view.js";
import { isLocalDashboardHost } from "../../lib/host-mode";
import { SectionTabs } from "./SectionTabs.jsx";
import { PriceCatalog } from "./PriceCatalog.jsx";
import { PricingRulesCard } from "./PricingRulesCard.jsx";
import { ModelGroupsCard } from "./ModelGroupsCard.jsx";

const VIEWS = [
  { id: "table", label: "settings.prices.view.table" },
  { id: "rules", label: "settings.prices.rules.title" },
  { id: "groups", label: "settings.prices.view.groups" },
];
const HOSTED_VIEWS = VIEWS.filter(({ id }) => id !== "rules");

function nextAttempt(attempt) {
  return attempt + 1;
}

// Inactive forms stay mounted so a price lookup never erases a draft.
// Their data requests are gated by the current subpage.
export function ModelPricesPage({ active = true } = {}) {
  const local = isLocalDashboardHost();
  const options = local ? VIEWS : HOSTED_VIEWS;
  const ids = useMemo(() => options.map((entry) => entry.id), [options]);
  const { view, selectView } = useSectionView(ids);
  const [ruleAttempt, retryRules] = React.useReducer(nextAttempt, 0);
  const [groupAttempt, retryGroups] = React.useReducer(nextAttempt, 0);

  return (
    <div className="space-y-4">
      <SectionTabs ariaLabel="settings.section.prices" options={options} value={view} onChange={selectView} />
      <div hidden={view !== "table"}>
        <PriceCatalog active={active && view === "table"} />
      </div>
      {local && (
        <div hidden={view !== "rules"}>
          <PricingRulesCard key={ruleAttempt} active={active && view === "rules"} onRetry={retryRules} />
        </div>
      )}
      <div hidden={view !== "groups"}>
        <ModelGroupsCard key={groupAttempt} active={active && view === "groups"} onRetry={retryGroups} />
      </div>
    </div>
  );
}
