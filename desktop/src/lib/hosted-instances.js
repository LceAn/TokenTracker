// Cloud instances this fork runs itself. The dashboard offers them as
// one-click choices next to the official cloud, so a user does not have to
// copy an address and a key out of a README. The values are public by design:
// the anon key ships in the instance's own web page, and isPublicAnonKey
// refuses anything privileged.
const { normalizeInstanceBaseUrl, isPublicAnonKey } = require("./runtime-config");

const HOSTED_INSTANCES = Object.freeze([
  Object.freeze({
    id: "lcean",
    baseUrl: "https://token-api.lcean.com",
    anonKey: "anon_79c2466a4c5e1056782103762bd223554bf33be1",
    // The web dashboard lives on its own host; device pairing opens this.
    dashboardUrl: "https://token.lcean.com",
  }),
]);

for (const instance of HOSTED_INSTANCES) {
  if (!normalizeInstanceBaseUrl(instance.baseUrl) || normalizeInstanceBaseUrl(instance.baseUrl) !== instance.baseUrl) {
    throw new Error(`Hosted instance ${instance.id} has an address that does not normalize to itself`);
  }
  if (!isPublicAnonKey(instance.anonKey)) {
    throw new Error(`Hosted instance ${instance.id} does not carry a public anon key`);
  }
  if (!normalizeInstanceBaseUrl(instance.dashboardUrl)) {
    throw new Error(`Hosted instance ${instance.id} has an invalid dashboard address`);
  }
}

const byBaseUrl = new Map(HOSTED_INSTANCES.map((instance) => [normalizeInstanceBaseUrl(instance.baseUrl), instance]));
const byId = new Map(HOSTED_INSTANCES.map((instance) => [instance.id, instance]));

// The instance behind an address, or null for the official cloud and for
// anybody else's deployment.
function findHostedInstance(baseUrl) {
  const normalized = normalizeInstanceBaseUrl(baseUrl);
  return normalized ? byBaseUrl.get(normalized) || null : null;
}

function findHostedInstanceById(id) {
  return typeof id === "string" ? byId.get(id) || null : null;
}

// What a fresh install of this fork starts on.
function defaultHostedInstance() {
  return HOSTED_INSTANCES[0] || null;
}

// For the settings page: everything except the key, which the local server
// fills in when a preset is chosen.
function describeHostedInstances() {
  return HOSTED_INSTANCES.map((instance) => ({
    id: instance.id,
    baseUrl: instance.baseUrl,
    dashboardUrl: instance.dashboardUrl,
  }));
}

module.exports = {
  HOSTED_INSTANCES,
  defaultHostedInstance,
  describeHostedInstances,
  findHostedInstance,
  findHostedInstanceById,
};
