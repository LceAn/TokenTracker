import { LIMIT_PROVIDER_IDS } from "./limits-providers.js";

// Numbers the feature guide quotes. Those that come from a list in this
// package are counted here; the two written out are tied to the lists they
// describe by feature-facts.test.js, so they cannot drift apart unnoticed.
export const FEATURE_FACTS = Object.freeze({
  // The AI coding tools the landing page lists (dashboard/index.html).
  tools: 48,
  // The offline price snapshot shipped with the CLI (src/lib/pricing).
  models: "2,200+",
  quotaProviders: LIMIT_PROVIDER_IDS.length,
  widgets: 4,
  // Functions a self-hosted server installs (server/self-host/manifest.cjs).
  functions: 15,
});
