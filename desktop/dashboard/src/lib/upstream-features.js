// The original project's features as the feature guide groups them: what the
// landing page lists, in twelve groups, each with an icon and the copy keys of
// its title and description. The numbers some descriptions quote come from
// FEATURE_FACTS (feature-facts.js).
export const UPSTREAM_FEATURES = [
  { id: "dashboard", icon: "LayoutDashboard" },
  { id: "cost", icon: "Coins" },
  { id: "limits", icon: "Gauge" },
  { id: "sessions", icon: "MessagesSquare" },
  { id: "skills", icon: "Puzzle" },
  { id: "cloud", icon: "Cloud" },
  { id: "community", icon: "Trophy" },
  { id: "apps", icon: "Monitor" },
  { id: "widgets", icon: "AppWindow" },
  { id: "pet", icon: "Cat" },
  { id: "cli", icon: "Terminal" },
  { id: "export", icon: "ShieldCheck" },
];

// The values the descriptions interpolate, by group.
export const UPSTREAM_FEATURE_FACTS = {
  dashboard: (facts) => ({ tools: facts.tools }),
  cost: (facts) => ({ models: facts.models }),
  limits: (facts) => ({ providers: facts.quotaProviders }),
  widgets: (facts) => ({ widgets: facts.widgets }),
};
