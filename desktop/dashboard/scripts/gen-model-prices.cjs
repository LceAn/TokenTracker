#!/usr/bin/env node
// Writes the price table the settings page shows, out of the same snapshot the
// app prices usage with. It goes into public/ and is fetched only when that
// page opens, so it costs the bundle nothing.
//
// Run by `npm run gen:model-prices`, which the build runs first.

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const SNAPSHOT = path.resolve(ROOT, "../src/lib/pricing/seed-snapshot.json");
const OVERRIDES = path.resolve(ROOT, "../src/lib/pricing/curated-overrides.json");
const OUT = path.resolve(ROOT, "public/model-prices.json");

const perMillion = (value) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value * 1e6 * 1e6) / 1e6 : null);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function main() {
  const snapshot = readJson(SNAPSHOT);
  const overrides = fs.existsSync(OVERRIDES) ? readJson(OVERRIDES) : {};
  const meta = snapshot._meta || {};
  const models = [];

  for (const [id, entry] of Object.entries(snapshot)) {
    if (id === "_meta" || !entry || typeof entry !== "object") continue;
    const override = overrides[id] || {};
    const input = perMillion(entry.input_cost_per_token);
    const output = perMillion(entry.output_cost_per_token);
    if (input === null && output === null) continue;
    models.push({
      id,
      provider: entry.litellm_provider || override.provider || "",
      input,
      output,
      cacheRead: perMillion(entry.cache_read_input_token_cost),
    });
  }

  // Plain ids ("gpt-4o") before provider-qualified ones ("anthropic.claude-…"):
  // the qualified keys are the same models seen through a reseller.
  const plain = (id) => (/[./]/.test(id) ? 1 : 0);
  models.sort((a, b) => plain(a.id) - plain(b.id) || a.id.localeCompare(b.id));

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({
    generatedAt: meta.generated_at || "",
    source: meta.source || "",
    count: models.length,
    models,
  }));
  process.stdout.write(`[model-prices] ${models.length} models written to public/model-prices.json\n`);
}

main();
