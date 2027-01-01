"use strict";

// Prices the user sets themselves: a list of rules in pricing-overrides.json,
// beside config.json (xiufengsun/TokenTracker#1194, #1118). A rule prices one
// model id under one tool as another model, at four rates of the user's, or at
// the computed cost times a factor.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");
const { test, beforeEach, afterEach } = require("node:test");

const pricing = require("../src/lib/pricing");
const userOverrides = require("../src/lib/pricing/user-overrides");
const { withHome } = require("./helpers/with-home");

// The id of #1194: a GPT-6.2 SKU behind a gateway, which the built-in tables
// leave unpriced on purpose.
const GATEWAY_ID = "gpt-6.2-sol-example-gateway";
const SOL = { input: 2, output: 10, cache_read: 0.1, cache_write: 2.5 };
const RATES = ["input", "output", "cache_read", "cache_write"];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// One million tokens of each kind, so a row's cost is the sum of its rates.
function row(source, model, extra = {}) {
  return { source, model, hour_start: "2026-11-18T00:00:00Z", input_tokens: 1e6, output_tokens: 1e6,
    cached_input_tokens: 1e6, cache_creation_input_tokens: 1e6, reasoning_output_tokens: 0,
    total_tokens: 4e6, conversation_count: 1, ...extra };
}

let tmpHome;
let restoreHome;
let trackerDir;
let overridesPath;

beforeEach(() => {
  tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "tt-user-pricing-"));
  restoreHome = withHome(tmpHome);
  trackerDir = path.join(tmpHome, ".tokentracker", "tracker");
  overridesPath = path.join(trackerDir, userOverrides.FILE_NAME);
  pricing.setUserPricingDirectory(trackerDir);
});

afterEach(() => {
  pricing.setUserPricingDirectory(null);
  restoreHome();
  fs.rmSync(tmpHome, { recursive: true, force: true });
});

// What the settings page leaves on disk.
function saveRules(rules, extra = {}) {
  fs.mkdirSync(trackerDir, { recursive: true });
  fs.writeFileSync(overridesPath, JSON.stringify({ version: 1, rules, ...extra }, null, 2));
  pricing.reloadUserPricing();
}

// The contract session-performance.test.js pins, for a model a rule prices.
function assertInfoMatchesRates(model, opts) {
  const priced = pricing.getModelPricing(model, opts);
  const info = pricing.getModelPricingInfo(model, opts);
  const { status, source, ...rates } = info;
  assert.equal(status, "priced");
  assert.equal(source, "user");
  for (const key of Object.keys(rates)) assert.equal(rates[key], priced[key], key);
  return priced;
}

test("a rate change respects gateway aliases, multipliers and fixed user prices in either date order", () => {
  const model = "gemini-3.6-flash";
  const source = "dsh";
  saveRules([
    { source, model: GATEWAY_ID, alias: model },
    { source, model, multiplier: 0.5 },
    { source, model: "gemini-3.7-flash", ...SOL },
  ]);
  const before = "2026-12-31T23:59:59.999Z";
  const after = "2027-01-01T00:00:00Z";
  for (const [at, input] of [[after, 1.5], [before, 0.75], [after, 1.5]]) {
    const opts = { source, at };
    for (const [id, factor] of [[GATEWAY_ID, 1], [model, 0.5]]) {
      const rates = pricing.getModelPricing(id, opts);
      const info = pricing.getModelPricingInfo(id, opts);
      assert.equal(info.source, "user");
      assert.equal(info.status, "priced");
      assert.equal("price_change" in rates, false);
      for (const [field, value] of Object.entries({
        input, output: input * 5, cache_read: input / 10,
      })) {
        close(rates[field], value * factor);
        close(info[field], value * factor);
      }
      // Gemini publishes no separate per-token write rate.
      assert.equal(rates.cache_write ?? 0, 0);
      assert.equal(info.cache_write, 0);
    }
    const fixed = assertInfoMatchesRates("gemini-3.7-flash", opts);
    for (const field of RATES) assert.equal(fixed[field], SOL[field]);
    const usage = { hour_start: at, cached_input_tokens: 0, cache_creation_input_tokens: 0 };
    close(pricing.computeRowCost(row(source, GATEWAY_ID, usage)), input * 6);
    close(pricing.computeRowCost(row(source, model, usage)), input * 3);
  }
});

test("a session behind a user-defined alias sums the prices of its dated usage", () => {
  const { listSessionsForBrowser } = require("../src/lib/session-analytics");
  const source = "opencode";
  const model = "custom-flash-deployment";
  saveRules([{ source, model, alias: "gemini-3.8-flash" }]);
  const dates = ["2026-12-31T23:00:00Z", "2027-01-01T00:00:00Z"];
  const usage = (count) => ({ input_tokens: 1e6 * count, output_tokens: 1e6 * count,
    cached_input_tokens: 1e6 * count, cache_creation_input_tokens: 0,
    reasoning_output_tokens: 0, total_tokens: 3e6 * count });
  const record = {
    session_hash: "alias-flash", session_id: "alias-flash", model, source,
    started_at: dates[0], ended_at: dates[1], tokens: usage(2), total_tokens: usage(2).total_tokens,
    model_usage: [{ model, ...usage(2) }],
    usage_buckets: dates.map(timestamp => ({ model, timestamp, ...usage(1) })),
  };
  const { sessions } = listSessionsForBrowser([record], { timeZone: "UTC" });
  close(sessions[0].cost_usd, 4.575 + 9.15);
  close(sessions[0].model_usage[0].cost_usd, 4.575 + 9.15);
});

test("a Hy4 alias keeps dated cache writes and session costs across the discount deadline", () => {
  const { listSessionsForBrowser } = require("../src/lib/session-analytics");
  const source = "workbuddy";
  const model = "private-gateway";
  saveRules([{ source, model, alias: "tencent/hy4-agent" }]);
  const dates = ["2027-03-31T15:30:00Z", "2027-03-31T16:00:00Z"];
  const costs = [0.4167 + 1.25 + 0.020833 + 0.4167, 0.833 + 2.5 + 0.042 + 0.833];
  for (const i of [1, 0, 1]) {
    const rates = assertInfoMatchesRates(model, { source, at: dates[i] });
    close(rates.cache_write, i ? 0.833 : 0.4167);
  }
  const usage = (n) => ({ input_tokens: n * 1e6, output_tokens: n * 1e6, cached_input_tokens: n * 1e6,
    cache_creation_input_tokens: n * 1e6, reasoning_output_tokens: 0, total_tokens: n * 4e6 });
  const record = {
    session_hash: "alias-hy4", session_id: "alias-hy4", model, source,
    started_at: dates[0], ended_at: dates[1], tokens: usage(2), total_tokens: usage(2).total_tokens,
    model_usage: [{ model, ...usage(2) }],
    usage_buckets: dates.map(timestamp => ({ model, timestamp, ...usage(1) })),
  };
  const { sessions } = listSessionsForBrowser([record], { timeZone: "Asia/Shanghai" });
  close(sessions[0].cost_usd, costs[0] + costs[1]);
  close(sessions[0].model_usage[0].cost_usd, costs[0] + costs[1]);
  assert.equal(sessions[0].usage_buckets.length, 2);
  sessions[0].usage_buckets.forEach((bucket, i) => close(bucket.cost_usd, costs[i]));
});

test("an alias prices an id the tables do not know, as its target, with source user (#1194)", () => {
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
  saveRules([{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" }]);

  const priced = assertInfoMatchesRates(GATEWAY_ID, { source: "dsh" });
  for (const field of RATES) assert.equal(priced[field], SOL[field], field);
  // The Fast ratio comes with the target's rates.
  assert.equal(priced.priority_multiplier, 2);
  close(pricing.computeRowCost(row("dsh", GATEWAY_ID)), pricing.computeRowCost(row("dsh", "gpt-6.2-sol")));
  close(pricing.computeRowCost(row("dsh", GATEWAY_ID)), 14.6);
  // The id is matched without case, as the built-in tables do.
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID.toUpperCase(), { source: "dsh" }).status, "priced");

  // A rule holds for the tool it names.
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "codex" }).status, "unpriced");
  saveRules([{ source: "*", model: GATEWAY_ID, alias: "gpt-6.2-sol" }]);
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "codex" }).source, "user");
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID).source, "user");
  // A rule for the tool outranks one for every tool.
  saveRules([
    { source: "*", model: GATEWAY_ID, alias: "gpt-6.2-astra" },
    { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" },
  ]);
  assert.equal(pricing.getModelPricing(GATEWAY_ID, { source: "dsh" }).input, SOL.input);
  assert.equal(pricing.getModelPricing(GATEWAY_ID, { source: "zed" }).input, 8);
});

test("an alias does not relax the GPT-6.2 guard, and one to an unknown id prices nothing", () => {
  saveRules([{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-astra-pro" }]);
  const info = pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" });
  assert.equal(info.status, "unpriced");
  assert.equal(info.source, null);
  assert.equal(pricing.computeRowCost(row("dsh", GATEWAY_ID)), 0);
  // Unknown 6.2 variants stay unpriced, alias or not.
  for (const model of ["gpt-6.2-astra-pro", "openai/gpt-6.2-sol-preview", "gpt-6.2-astra-2026-11-17"]) {
    assert.equal(pricing.getModelPricingInfo(model, { source: "dsh" }).status, "unpriced", model);
  }
  // An id the tables miss keeps the built-in price it would get anyway.
  saveRules([{ source: "dsh", model: GATEWAY_ID, alias: "no-such-model-anywhere" }]);
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
});

test("the user's rates replace the built-in ones, and zero rates make a model free", () => {
  // Left unpriced upstream on purpose (issue #744).
  assert.equal(pricing.getModelPricingInfo("qwen3.8-max-preview", { source: "opencode" }).status, "unpriced");
  saveRules([{ source: "opencode", model: "qwen3.8-max-preview", input: 2, output: 6, cache_read: 0.17, cache_write: 2.5 }]);
  const preview = assertInfoMatchesRates("qwen3.8-max-preview", { source: "opencode" });
  assert.equal(preview.priority_multiplier, undefined, "four flat rates carry no speed tier");
  close(pricing.computeRowCost(row("opencode", "qwen3.8-max-preview")), 10.67);

  // Over a model the tables already price: the user's number wins.
  assert.equal(pricing.getModelPricing("gpt-6.2-sol", { source: "codex" }).input, SOL.input);
  saveRules([{ source: "codex", model: "gpt-6.2-sol", input: 1, output: 5, cache_read: 0.05, cache_write: 1 }]);
  assertInfoMatchesRates("gpt-6.2-sol", { source: "codex" });
  assert.equal(pricing.getModelPricing("gpt-6.2-sol", { source: "codex" }).input, 1);
  close(pricing.computeRowCost(row("codex", "gpt-6.2-sol")), 7.05);
  // Another tool keeps the list price.
  assert.equal(pricing.getModelPricing("gpt-6.2-sol", { source: "claude" }).input, SOL.input);

  // A model the user knows is included: free, which is a price, not a missing one (#980).
  assert.equal(pricing.getModelPricingInfo("codex-auto-review", { source: "codex" }).status, "unpriced");
  saveRules([{ source: "codex", model: "codex-auto-review", input: 0, output: 0, cache_read: 0, cache_write: 0 }]);
  const free = pricing.getModelPricingInfo("codex-auto-review", { source: "codex" });
  assert.equal(free.status, "free");
  assert.equal(free.source, "user");
  assert.equal(pricing.computeRowCost(row("codex", "codex-auto-review")), 0);
});

test("a multiplier scales the computed cost, tiers included, and leaves reported costs alone (#1118)", () => {
  const fast = row("claude", "gpt-6.2-sol", { priority_input_tokens: 5e5, priority_cached_input_tokens: 5e5,
    priority_output_tokens: 5e5, priority_cache_creation_input_tokens: 5e5 });
  const list = pricing.computeRowCost(fast);
  assert.equal(pricing.getModelPricingInfo("gpt-6.2-sol", { source: "claude" }).source, "curated:exact");

  saveRules([{ source: "claude", model: "gpt-6.2-sol", multiplier: 0.5 }]);
  close(pricing.computeRowCost(fast), list / 2);
  const scaled = assertInfoMatchesRates("gpt-6.2-sol", { source: "claude" });
  for (const field of RATES) assert.equal(scaled[field], SOL[field] / 2, field);
  assert.equal(scaled.priority_multiplier, 2, "a ratio is not scaled");
  // The tier split still adds up to the cost.
  const split = pricing.computeRowTierCosts(fast);
  close(split.standard + split.priority + split.ultrafast, pricing.computeRowCost(fast));
  // Rounded to where a price is printed: no 0.30000000000000004.
  saveRules([{ source: "claude", model: "gpt-6.2-sol", multiplier: 0.15 }]);
  assert.equal(pricing.getModelPricing("gpt-6.2-sol", { source: "claude" }).input, 0.3);
  // Another tool is not touched.
  assert.equal(pricing.getModelPricing("gpt-6.2-sol", { source: "codex" }).input, SOL.input);

  // An amount the provider reported is what the provider said.
  saveRules([{ source: "*", model: "gpt-6.2-sol", multiplier: 0.5 }]);
  assert.equal(pricing.computeRowCost(row("grok", "gpt-6.2-sol", { total_cost_usd: 7.25 })), 7.25);
  // A model the tables do not price has nothing to multiply.
  saveRules([{ source: "*", model: "codex-auto-review", multiplier: 2 }]);
  assert.equal(pricing.getModelPricingInfo("codex-auto-review", { source: "codex" }).status, "unpriced");
  assert.equal(pricing.getModelPricingInfo("codex-auto-review", { source: "codex" }).source, null);
});

test("loading, replacing and removing rules moves the pricing revision; an unchanged file does not", () => {
  const start = pricing.getPricingRevision();
  // A miss is remembered, and a rule still prices the id afterwards.
  assert.equal(pricing.getModelPricing("brand-new-model", { source: "dsh" }).input, 0);
  assert.equal(pricing.__getStateForTests().negativeCache.has(`dsh\0brand-new-model`), true);
  saveRules([{ source: "dsh", model: "brand-new-model", input: 3, output: 15, cache_read: 0.3, cache_write: 3.75 }]);
  const loaded = pricing.getPricingRevision();
  assert.ok(loaded > start);
  assert.equal(pricing.getModelPricing("brand-new-model", { source: "dsh" }).input, 3);

  // Every cache keyed on the revision is dropped: the same lookup answers anew.
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
  saveRules([{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" }]);
  const replaced = pricing.getPricingRevision();
  assert.ok(replaced > loaded);
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "priced");

  // Reading the same file again is not a change.
  pricing.reloadUserPricing();
  assert.equal(pricing.getPricingRevision(), replaced);
  saveRules([{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" }]);
  assert.equal(pricing.getPricingRevision(), replaced);

  saveRules([]);
  assert.ok(pricing.getPricingRevision() > replaced);
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
});

test("a file edited by hand applies without a restart", () => {
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
  fs.mkdirSync(trackerDir, { recursive: true });
  fs.writeFileSync(overridesPath, JSON.stringify({ version: 1, rules: [{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" }] }));
  // Too soon to look at the file again.
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
  // Once the interval has passed, the next lookup finds it.
  const now = Date.now;
  Date.now = () => now() + 60_000;
  try {
    assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "priced");
  } finally {
    Date.now = now;
  }
});

test("an invalid file is ignored whole, never fatal, and says why", () => {
  const alias = { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" };
  const cases = [
    ["{not json", "invalid_json", null],
    ["[]", "invalid_shape", null],
    ["", "invalid_json", null],
    [JSON.stringify({ version: 1, rules: {} }), "not_a_list", null],
    [JSON.stringify({ version: 2, rules: [] }), "unsupported_version", null],
    [JSON.stringify({ rules: [alias, { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-astra" }] }), "duplicate_rule", 1],
    [JSON.stringify({ rules: [alias, { source: "*", model: "x", input: "2", output: 1, cache_read: 0, cache_write: 0 }] }), "rate", 1],
    [JSON.stringify({ rules: [{ source: "*", model: "x", input: 1, output: 1 }] }), "rate", 0],
    [JSON.stringify({ rules: [{ source: "*", model: "x", multiplier: 0 }] }), "multiplier", 0],
    [JSON.stringify({ rules: [{ source: "*", model: "x", alias: "y", multiplier: 2 }] }), "ambiguous_kind", 0],
    [JSON.stringify({ rules: [{ source: "lmstudio", model: "x", alias: "gpt-6.2-sol" }] }), "no_token_price", 0],
  ];
  for (const [text, error, index] of cases) {
    fs.mkdirSync(trackerDir, { recursive: true });
    fs.writeFileSync(overridesPath, text);
    assert.doesNotThrow(() => pricing.reloadUserPricing(), error);
    assert.deepEqual(pricing.getUserPricingRules(), { rules: [], error, errorIndex: index }, error);
    // The valid rule in front of the bad one is not applied either.
    assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced", error);
  }
  // A file too large to be a list of rules.
  fs.writeFileSync(overridesPath, JSON.stringify({ rules: [], padding: "x".repeat(300 * 1024) }));
  pricing.reloadUserPricing();
  assert.equal(pricing.getUserPricingRules().error, "too_large");
  // A directory where the file should be.
  fs.rmSync(overridesPath);
  fs.mkdirSync(overridesPath);
  pricing.reloadUserPricing();
  assert.equal(pricing.getUserPricingRules().error, "invalid_shape");
  fs.rmdirSync(overridesPath);

  // Saving from the page replaces whatever was wrong.
  fs.writeFileSync(overridesPath, "{not json");
  pricing.reloadUserPricing();
  fs.writeFileSync(overridesPath, userOverrides.serializeUserPricingFile({ note: "mine" }, [alias]));
  pricing.reloadUserPricing();
  assert.deepEqual(pricing.getUserPricingRules(), { rules: [alias], error: null, errorIndex: null });
  assert.equal(JSON.parse(fs.readFileSync(overridesPath, "utf8")).note, "mine", "other fields of the file stay");
  // A byte-order mark, as Windows editors leave one, is not an error.
  fs.writeFileSync(overridesPath, `\uFEFF${JSON.stringify({ rules: [alias] })}`);
  pricing.reloadUserPricing();
  assert.equal(pricing.getUserPricingRules().error, null);
});

test("no file at all is the usual case: nothing is priced differently and the revision stands", () => {
  const revision = pricing.getPricingRevision();
  pricing.reloadUserPricing();
  assert.equal(pricing.getPricingRevision(), revision);
  assert.deepEqual(pricing.getUserPricingRules(), { rules: [], error: null, errorIndex: null });
  assert.equal(pricing.getModelPricingInfo(GATEWAY_ID, { source: "dsh" }).status, "unpriced");
});

test("a rule never prices tools whose usage has no per-token price", () => {
  saveRules([{ source: "*", model: "gpt-6.2-sol", multiplier: 2 }]);
  for (const source of ["lmstudio", "ollama", "mlx", "pi-copilot", "pi-github-copilot"]) {
    assert.equal(pricing.computeRowCost(row(source, "gpt-6.2-sol")), 0, source);
    assert.equal(pricing.getModelPricingInfo("gpt-6.2-sol", { source }).status, "free", source);
  }
  // Such a rule is refused outright, naming the tool. The tool is matched
  // without case, like the model.
  const refused = pricing.validateUserPricingRules([{ source: "LMStudio", model: "gpt-6.2-sol", input: 1, output: 1, cache_read: 0, cache_write: 0 }]);
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "no_token_price");
  assert.equal(refused.source, "lmstudio");
});

test("a rule also prices the part of a Claude model's usage that went through a custom gateway", () => {
  const model = "claude-sonnet-4-5";
  // The relay's share is the input; Anthropic's own API served the rest.
  const relayPart = { backend: "custom", backend_origin: "https://relay.example", total_tokens: 1e6, input_tokens: 1e6,
    output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0 };
  const apiPart = { backend: "anthropic", backend_origin: "https://api.anthropic.com", total_tokens: 3e6, input_tokens: 0,
    output_tokens: 1e6, cached_input_tokens: 1e6, cache_creation_input_tokens: 1e6, reasoning_output_tokens: 0 };
  const usage = row("claude", model, { backend_usage: [apiPart, relayPart] });
  const whole = pricing.computeRowCost(row("claude", model));
  const list = pricing.getModelPricing(model, { source: "claude" });

  // Built in: the relay's part has a cost nobody knows. It is left out, and
  // the model reads unpriced.
  assert.equal(pricing.getModelPricingInfo(model, usage).status, "unpriced");
  close(pricing.computeRowCost(usage), whole - list.input);

  // With a rule the user says what the model costs them, relay or not.
  saveRules([{ source: "claude", model, multiplier: 0.1 }]);
  const info = pricing.getModelPricingInfo(model, usage);
  assert.equal(info.status, "priced");
  assert.equal(info.source, "user");
  close(pricing.computeRowCost(usage), whole / 10);

  // A rule for another model leaves the relay part out, as before.
  saveRules([{ source: "claude", model: "claude-opus-4-5", multiplier: 0.1 }]);
  assert.equal(pricing.getModelPricingInfo(model, usage).status, "unpriced");
  close(pricing.computeRowCost(usage), whole - list.input);
});

// ---------------------------------------------------------------------------
// /functions/tokentracker-pricing-config
// ---------------------------------------------------------------------------

function makeReq({ method = "GET", urlObj, headers = {}, body } = {}) {
  const base = Readable.from(body != null ? [Buffer.from(body)] : []);
  base.method = method;
  base.url = urlObj.pathname + urlObj.search;
  base.headers = { host: "localhost", ...headers };
  return base;
}

function makeRes() {
  const chunks = [];
  return {
    statusCode: 200,
    setHeader() {},
    writeHead(status) {
      this.statusCode = status;
    },
    end(body) {
      if (body) chunks.push(body);
    },
    json() {
      return JSON.parse(chunks.join(""));
    },
  };
}

async function call(handler, { method = "GET", endpoint, headers = {}, body } = {}) {
  const url = new URL(`http://localhost${endpoint}`);
  const res = makeRes();
  const handled = await handler(makeReq({ method, urlObj: url, headers, body }), res, url);
  assert.ok(handled, `endpoint must be handled: ${endpoint}`);
  return res;
}

function freshHandler(queuePath) {
  delete require.cache[require.resolve("../src/lib/local-api")];
  const { createLocalApiHandler } = require("../src/lib/local-api");
  return createLocalApiHandler({ queuePath });
}

async function setupQueue(rows) {
  const queuePath = path.join(trackerDir, "queue.jsonl");
  fs.mkdirSync(trackerDir, { recursive: true });
  fs.writeFileSync(queuePath, rows.map((entry) => JSON.stringify(entry)).join("\n") + "\n");
  const handler = freshHandler(queuePath);
  const auth = await call(handler, { endpoint: "/api/local-auth" });
  return { handler, token: auth.json().token };
}

const ENDPOINT = "/functions/tokentracker-pricing-config";
// The day every row of these tests is from.
const DAY = "from=2026-11-18&to=2026-11-18&tz=UTC";

test("the endpoint lists rules and tools without auth, and refuses a write without it", async () => {
  const { handler, token } = await setupQueue([row("dsh", GATEWAY_ID), row("codex", "gpt-6.2-sol")]);

  const listed = await call(handler, { endpoint: ENDPOINT });
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(listed.json(), { ok: true, rules: [], error: null, errorIndex: null, sources: ["codex", "dsh"] });
  assert.equal(fs.existsSync(overridesPath), false);

  // No token, the wrong token, another site's page with the right one.
  const rules = JSON.stringify({ rules: [{ source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" }] });
  for (const headers of [{}, { "x-tokentracker-local-auth": "not-the-token" },
    { "x-tokentracker-local-auth": token, origin: "https://evil.example" },
    { "x-tokentracker-local-auth": token, referer: "https://evil.example/" }]) {
    const denied = await call(handler, { method: "POST", endpoint: ENDPOINT, headers, body: rules });
    assert.equal(denied.statusCode, 401, JSON.stringify(headers));
    assert.equal(denied.json().ok, false);
  }
  assert.equal(fs.existsSync(overridesPath), false, "a refused write leaves no file");
  assert.equal((await call(handler, { method: "DELETE", endpoint: ENDPOINT })).statusCode, 405);
});

test("POST replaces the rules, the prices follow at once, and the file keeps its other fields", async () => {
  // One row the tables cannot price, one they price at 14.6 for this row.
  const { handler, token } = await setupQueue([row("dsh", GATEWAY_ID), row("codex", "gpt-6.2-sol")]);
  const post = (payload) => call(handler, { method: "POST", endpoint: ENDPOINT,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: typeof payload === "string" ? payload : JSON.stringify(payload) });
  // The number the menu bar and the tray read.
  const total = async () => (await call(handler, { endpoint: `/functions/tokentracker-usage-summary?${DAY}` })).json().totals.total_cost_usd;
  assert.equal(await total(), "14.600000");

  // What cannot be a rule is refused with a code, and the rule and field it is in.
  const bad = await post({ rules: [
    { source: "dsh", model: GATEWAY_ID, alias: GATEWAY_ID },
    { source: "*", model: "x", input: -1, output: 1, cache_read: 0, cache_write: 1 },
  ] });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(bad.json(), { ok: false, error: "alias_is_model", index: 0, field: "alias", source: null });
  assert.equal((await post({ rules: "nope" })).json().error, "not_a_list");
  assert.equal((await post({})).json().error, "not_a_list");
  assert.equal((await post("{not json")).statusCode, 400);
  assert.equal((await post({ rules: [{ source: "lmstudio", model: "x", alias: "gpt-6.2-sol" }] })).json().source, "lmstudio");
  assert.equal(fs.existsSync(overridesPath), false, "a refused write leaves no file");
  assert.equal(await total(), "14.600000");

  const alias = { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" };
  const saved = await post({ rules: [alias] });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(saved.json().rules, [alias]);
  assert.deepEqual(JSON.parse(fs.readFileSync(overridesPath, "utf8")), { version: 1, rules: [alias] });
  // The same list the page reads back.
  assert.deepEqual((await call(handler, { endpoint: ENDPOINT })).json().rules, [alias]);

  // No restart, no new server: usage is priced with the rule from here on.
  assert.equal(await total(), "29.200000");
  const breakdown = (await call(handler, { endpoint: `/functions/tokentracker-usage-model-breakdown?${DAY}` })).json();
  const [dsh] = breakdown.sources.filter((entry) => entry.source === "dsh");
  assert.equal(dsh.models[0].model, GATEWAY_ID);
  assert.equal(dsh.models[0].pricing.status, "priced");
  assert.equal(dsh.models[0].pricing.source, "user");
  assert.equal(dsh.models[0].totals.total_cost_usd, "14.600000");

  // Rates of the user's own win over the tables, for every tool.
  const rates = { source: "*", model: GATEWAY_ID, input: 1, output: 5, cache_read: 0.05, cache_write: 1 };
  assert.deepEqual((await post({ rules: [rates] })).json().rules, [rates]);
  assert.equal(await total(), "21.650000");

  // A multiplier reaches the menu bar's number the same way.
  const times = { source: "codex", model: "gpt-6.2-sol", multiplier: 0.25 };
  assert.deepEqual((await post({ rules: [alias, times] })).json().rules, [alias, times]);
  assert.equal(await total(), "18.250000");

  // Replacing the list replaces the file's rules; what else the file holds stays.
  fs.writeFileSync(overridesPath, JSON.stringify({ version: 1, rules: [], note: "kept by hand" }));
  assert.deepEqual((await post({ rules: [alias] })).json().rules, [alias]);
  assert.equal(JSON.parse(fs.readFileSync(overridesPath, "utf8")).note, "kept by hand");

  // An empty list is a valid list: it removes every rule.
  const cleared = await post({ rules: [] });
  assert.equal(cleared.statusCode, 200);
  assert.deepEqual(cleared.json().rules, []);
  assert.equal(await total(), "14.600000");
});

test("the endpoint says which saved rules change nothing, and why a file was ignored", async () => {
  const { handler, token } = await setupQueue([row("dsh", GATEWAY_ID)]);
  const post = (payload) => call(handler, { method: "POST", endpoint: ENDPOINT,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token }, body: JSON.stringify(payload) });

  // An alias to an id the tables do not know, and a multiplier on one they do
  // not price, have nothing to give: the page is told which id.
  const saved = await post({ rules: [
    { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-astra-pro" },
    { source: "*", model: "codex-auto-review", multiplier: 2 },
    { source: "dsh", model: "no-such-model-anywhere", input: 1, output: 1, cache_read: 0, cache_write: 0 },
    { source: "zed", model: "a-tool-with-no-usage-yet", alias: "gpt-6.2-sol" },
  ] });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(saved.json().rules.map((rule) => rule.note || null), ["gpt-6.2-astra-pro", "codex-auto-review", null, null]);

  // A file that does not hold up is reported, rule by number, and the page's
  // save repairs it.
  fs.writeFileSync(overridesPath, JSON.stringify({ version: 1, rules: [
    { source: "dsh", model: "a", alias: "gpt-6.2-sol" }, { source: "dsh", model: "b", input: 1 },
  ] }));
  const broken = (await call(handler, { endpoint: ENDPOINT })).json();
  assert.equal(broken.ok, true);
  assert.deepEqual(broken.rules, []);
  assert.equal(broken.error, "rate");
  assert.equal(broken.errorIndex, 1);

  const alias = { source: "dsh", model: GATEWAY_ID, alias: "gpt-6.2-sol" };
  const repaired = (await post({ rules: [alias] })).json();
  assert.equal(repaired.error, null);
  assert.equal(repaired.errorIndex, null);
  assert.deepEqual(repaired.rules, [alias]);
});
