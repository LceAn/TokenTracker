// Prices the user sets themselves (xiufengsun/TokenTracker#1194, #1118).
//
// A small JSON file beside config.json holds a list of rules. Each rule names
// a tool — a source id such as "dsh" or "codex", or "*" for every tool — and a
// model id exactly as usage shows it, and says what that model costs: the
// price of another model id, four rates per million tokens, or a multiplier for
// the cost the built-in tables compute.
//
//   {
//     "version": 1,
//     "rules": [
//       { "source": "dsh", "model": "gpt-6.2-sol-example-gateway", "alias": "gpt-6.2-sol" },
//       { "source": "*", "model": "qwen3.8-max-preview", "input": 2, "output": 6, "cache_read": 0.17, "cache_write": 2.5 },
//       { "source": "claude", "model": "claude-opus-4-8", "multiplier": 0.1 }
//     ]
//   }
//
// The file is the user's, written by hand or by the settings page. Anything
// wrong with it — unreadable, not JSON, one rule that does not hold up — means
// the whole file is ignored, never an error. Pure functions only;
// pricing/index.js keeps the rules that are loaded and says when to read.

const fs = require("node:fs");

const FILE_NAME = "pricing-overrides.json";
const VERSION = 1;
const RATE_FIELDS = ["input", "output", "cache_read", "cache_write"];
const MAX_RULES = 200;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_ID_LENGTH = 200;
const MAX_SOURCE_LENGTH = 64;
// USD per million tokens. Far above any list price, and close enough to keep
// a typo from turning into a bill with ten zeroes.
const MAX_RATE = 100_000;
const MIN_MULTIPLIER = 0.01;
const MAX_MULTIPLIER = 100;

const fail = (code, extra = {}) => ({ ok: false, code, ...extra });

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

// An id exactly as usage shows it: only the ends are trimmed. A control
// character has no business in one.
function normalizeId(value, maxLength) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

// A source id as the queue spells it ("dsh", "codex", "pi-anthropic"), or "*"
// for every tool. Rules are matched without case, so it is kept lower-case.
function normalizeSource(value) {
  if (typeof value !== "string") return null;
  if (value.trim() === "*") return "*";
  const id = normalizeId(value, MAX_SOURCE_LENGTH);
  if (!id || !/^[a-z0-9][a-z0-9._-]*$/i.test(id)) return null;
  return id.toLowerCase();
}

// Keys of one tool and model. A rule for the tool itself outranks "*" for it,
// and two rules for the same key would leave which one applies a guess.
function ruleKey(source, model) {
  return `${source}\0${model.toLowerCase()}`;
}

// One rule, checked. → { ok: true, rule } | { ok: false, code, field, source? }
// A rule is one of three kinds, and exactly one: `alias`, the four rates, or
// `multiplier`.
function normalizeRule(input, hasNoTokenPrice) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("not_an_object");
  const source = normalizeSource(input.source);
  if (!source) return fail("source", { field: "source" });
  const model = normalizeId(input.model, MAX_ID_LENGTH);
  if (!model) return fail("model", { field: "model" });
  if (hasNoTokenPrice(source)) return fail("no_token_price", { field: "source", source });

  const kinds = [
    ["alias", input.alias !== undefined],
    ["rates", RATE_FIELDS.some((field) => input[field] !== undefined)],
    ["multiplier", input.multiplier !== undefined],
  ].filter(([, present]) => present);
  if (kinds.length !== 1) return fail(kinds.length ? "ambiguous_kind" : "missing_kind");

  if (kinds[0][0] === "alias") {
    const alias = normalizeId(input.alias, MAX_ID_LENGTH);
    if (!alias) return fail("alias", { field: "alias" });
    // Pricing an id as itself is what happens with no rule at all.
    if (alias.toLowerCase() === model.toLowerCase()) return fail("alias_is_model", { field: "alias" });
    return { ok: true, rule: { source, model, alias } };
  }
  if (kinds[0][0] === "multiplier") {
    const { multiplier } = input;
    if (!isNumber(multiplier) || multiplier < MIN_MULTIPLIER || multiplier > MAX_MULTIPLIER) {
      return fail("multiplier", { field: "multiplier" });
    }
    return { ok: true, rule: { source, model, multiplier } };
  }
  const rule = { source, model };
  for (const field of RATE_FIELDS) {
    const value = input[field];
    if (!isNumber(value) || value < 0 || value > MAX_RATE) return fail("rate", { field });
    rule[field] = value;
  }
  return { ok: true, rule };
}

// The whole list, checked: what the settings page sends and what the file
// holds. → { ok: true, rules } | { ok: false, code, index, field?, source? }
function normalizeRules(input, { hasNoTokenPrice = () => false } = {}) {
  if (!Array.isArray(input)) return fail("not_a_list");
  if (input.length > MAX_RULES) return fail("too_many");
  const rules = [];
  const seen = new Set();
  for (const [index, item] of input.entries()) {
    const result = normalizeRule(item, hasNoTokenPrice);
    if (!result.ok) return { ...result, index };
    const key = ruleKey(result.rule.source, result.rule.model);
    if (seen.has(key)) return fail("duplicate_rule", { index, field: "model" });
    seen.add(key);
    rules.push(result.rule);
  }
  return { ok: true, rules };
}

// The file's text. Other fields than `rules` are left alone, for a later
// version to add; a file that says it is another version is not guessed at.
// → { ok: true, rules } | { ok: false, code, index? }
function parseUserPricingFile(text, options) {
  let parsed;
  try {
    parsed = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch {
    return fail("invalid_json");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("invalid_shape");
  if (parsed.version !== undefined && parsed.version !== VERSION) return fail("unsupported_version");
  return normalizeRules(parsed.rules, options);
}

// What is on disk at filePath, as { stamp, rules, error, index }. `stamp` is
// the file's text as it was read — or a word saying there is none — so a
// caller can tell a change from what it already holds however coarse the
// file system's clock is. Never throws: a file that cannot be read, or does
// not hold up, comes back as ignored (`error` says why, `index` names the rule).
function readUserPricingFile(filePath, options) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (error) {
    // Absent is the usual case: there is simply nothing to price with.
    const absent = error.code === "ENOENT" || error.code === "ENOTDIR";
    return { stamp: absent ? "absent" : `unreadable:${error.code || "error"}`, rules: [],
      error: absent ? null : "read_error", index: null };
  }
  if (!stat.isFile()) return { stamp: `not-a-file:${stat.ino}:${stat.mtimeMs}`, rules: [], error: "invalid_shape", index: null };
  if (stat.size > MAX_FILE_BYTES) {
    return { stamp: `too-large:${stat.ino}:${stat.size}:${stat.mtimeMs}`, rules: [], error: "too_large", index: null };
  }
  let text;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch {
    return { stamp: `unreadable:${stat.ino}:${stat.mtimeMs}`, rules: [], error: "read_error", index: null };
  }
  const parsed = parseUserPricingFile(text, options);
  if (!parsed.ok) return { stamp: text, rules: [], error: parsed.code, index: parsed.index ?? null };
  return { stamp: text, rules: parsed.rules, error: null, index: null };
}

// The file as it stands, for a save that replaces only its rules. Anything
// that does not parse to an object reads as empty, and is replaced whole.
function readUserPricingDocument(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

// The text of a file holding `rules`: they replace the old ones, and every
// other field of `document` survives.
function serializeUserPricingFile(document, rules) {
  const kept = document && typeof document === "object" && !Array.isArray(document) ? document : {};
  return `${JSON.stringify({ ...kept, version: VERSION, rules }, null, 2)}\n`;
}

module.exports = {
  FILE_NAME,
  RATE_FIELDS,
  ruleKey,
  normalizeRules,
  parseUserPricingFile,
  readUserPricingFile,
  readUserPricingDocument,
  serializeUserPricingFile,
};
