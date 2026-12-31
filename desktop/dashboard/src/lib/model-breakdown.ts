import { toFiniteNumber } from "./format";

type AnyRecord = Record<string, any>;

function normalizeModelId(value: any) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.toLowerCase();
}

function resolveModelId(model: any) {
  const id = normalizeModelId(model?.model_id);
  if (id) return id;
  return null;
}

function resolveModelName(model: any, fallback: any) {
  if (model?.model) return String(model.model);
  return fallback;
}

function buildBareModelNameIndex(models: any[]) {
  const bareNames = new Map();
  const weights = new Map();
  for (const model of models) {
    const name = typeof model?.name === "string" ? model.name.trim() : "";
    const key = normalizeModelId(name);
    if (!key || key.includes("/")) continue;
    const weight = Math.max(0, toFiniteNumber(model?.weight) ?? 0);
    if (!bareNames.has(key) || weight >= (weights.get(key) || 0)) {
      bareNames.set(key, name);
      weights.set(key, weight);
    }
  }
  return bareNames;
}

function resolveAggregateModelIdentity(name: string, bareNames: Map<string, string>) {
  const normalized = normalizeModelId(name);
  if (!normalized) return null;
  const slash = normalized.lastIndexOf("/");
  if (slash > 0) {
    const suffix = normalized.slice(slash + 1);
    if (bareNames.has(suffix)) {
      return { key: suffix, name: bareNames.get(suffix) };
    }
  }
  return { key: normalized, name };
}

// Keep raw spellings when editing the aggregate list. One visible name
// may stand for both a bare ID and several vendor-prefixed IDs.
export function modelRowIdentities(fleet: any[]) {
  const rows = fleet.flatMap(provider => provider.models || []);
  const bare = buildBareModelNameIndex(rows);
  const byName = new Map<string, string>();
  const spellings = new Map<string, Set<string>>();
  for (const row of rows) {
    const raw = normalizeModelId(row.name);
    const key = row.groupName || resolveAggregateModelIdentity(row.name, bare)?.key;
    if (!raw || !key) continue;
    byName.set(raw, key);
    const names = spellings.get(key) || new Set<string>();
    names.add(row.name);
    spellings.set(key, names);
  }
  return { byName, spellings };
}

export function resolveDisplayTokens(totals: any, fallback = 0) {
  const billableTokens = toFiniteNumber(totals?.billable_total_tokens);
  const totalTokens = toFiniteNumber(totals?.total_tokens);
  if (billableTokens != null && billableTokens > 0) return billableTokens;
  if (totalTokens != null && totalTokens > 0) return totalTokens;
  return billableTokens ?? totalTokens ?? fallback;
}

// Deprecated source names folded into their canonical spelling at display
// time. "deepseek" was the first dsh-integration source name; it was renamed
// to "dsh", but a cloud upload from before the rename still carries the old
// name. Folding it back keeps one "DeepSeek Harness" provider instead of two
// ("DEEPSEEK" + "DeepSeek Harness"). This only changes presentation; the
// underlying cloud rows are not rewritten.
const SOURCE_ALIASES: Record<string, string> = {
  deepseek: "dsh",
};

function canonicalSource(source: any): string {
  const raw = typeof source === "string" ? source : "";
  return SOURCE_ALIASES[raw] || raw;
}

const TOKEN_TOTAL_KEYS = [
  "total_tokens",
  "billable_total_tokens",
  "input_tokens",
  "output_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "reasoning_output_tokens",
  // Not a token measure, but it rides the same totals plumbing so alias
  // merging keeps request-only providers intact (issue 948).
  "conversation_count",
];

// Token-type split keys as carried on provider/all-model entries (`tokens`
// object). Single source of truth for aggregation and the expandable UI rows.
export const MODEL_TOKEN_SPLIT_KEYS = [
  "input",
  "output",
  "cached",
  "cacheCreate",
  "reasoning",
];

/**
 * Sum of one entry's token-type splits. Pure helper so .jsx consumers never
 * need inline comparisons (keeps the ui-hardcode scanner quiet).
 */
export function modelTokenSplitsTotal(tokens: any) {
  let total = 0;
  for (const key of MODEL_TOKEN_SPLIT_KEYS) {
    total += Math.max(0, Number(tokens?.[key]) || 0);
  }
  return total;
}

/** Whether a model entry carries backend token-type splits worth expanding. */
export function hasModelTokenSplits(model: any) {
  return modelTokenSplitsTotal(model?.tokens) > 0;
}

// ---------------------------------------------------------------------------
// Speed tiers (issue 886): Codex Fast (`priority_*`) and Ultrafast
// (`ultrafast_*`) subsets that /usage-model-breakdown sums onto each model's
// totals, with the per-tier cost the backend allocates. Tier `tokens` reuse
// the MODEL_TOKEN_SPLIT_KEYS shape so the same totals helpers apply.
// ---------------------------------------------------------------------------

export type ModelSpeedTierKey = "priority" | "ultrafast";

export const MODEL_SPEED_TIER_KEYS: ModelSpeedTierKey[] = ["priority", "ultrafast"];

export interface ModelSpeedTierSplit {
  tokens: { input: number; output: number; cached: number; cacheCreate: number; reasoning: number };
  cost: number;
}

export type ModelSpeedTiers = Partial<Record<ModelSpeedTierKey, ModelSpeedTierSplit>>;

// Typed view of MODEL_TOKEN_SPLIT_KEYS so the strictly-shaped tier token
// objects can be indexed without implicit-any string indexing.
const SPEED_TIER_SPLIT_KEYS = MODEL_TOKEN_SPLIT_KEYS as (keyof ModelSpeedTierSplit["tokens"])[];

const SPEED_TIER_API_FIELDS: Record<ModelSpeedTierKey, { tokens: Record<string, string>; cost: string }> = {
  priority: {
    tokens: {
      input: "priority_input_tokens",
      cached: "priority_cached_input_tokens",
      cacheCreate: "priority_cache_creation_input_tokens",
      output: "priority_output_tokens",
      reasoning: "priority_reasoning_output_tokens",
    },
    cost: "priority_cost_usd",
  },
  ultrafast: {
    tokens: {
      input: "ultrafast_input_tokens",
      cached: "ultrafast_cached_input_tokens",
      cacheCreate: "ultrafast_cache_creation_input_tokens",
      output: "ultrafast_output_tokens",
      reasoning: "ultrafast_reasoning_output_tokens",
    },
    cost: "ultrafast_cost_usd",
  },
};

/** Tier subsets observed on one model's API totals; null when the model has none. */
function extractSpeedTiers(rawTotals: any): ModelSpeedTiers | null {
  const tiers: ModelSpeedTiers = {};
  let hasAny = false;
  for (const key of MODEL_SPEED_TIER_KEYS) {
    const spec = SPEED_TIER_API_FIELDS[key];
    const tokens = {
      input: Math.max(0, toFiniteNumber(rawTotals?.[spec.tokens.input]) ?? 0),
      output: Math.max(0, toFiniteNumber(rawTotals?.[spec.tokens.output]) ?? 0),
      cached: Math.max(0, toFiniteNumber(rawTotals?.[spec.tokens.cached]) ?? 0),
      cacheCreate: Math.max(0, toFiniteNumber(rawTotals?.[spec.tokens.cacheCreate]) ?? 0),
      reasoning: Math.max(0, toFiniteNumber(rawTotals?.[spec.tokens.reasoning]) ?? 0),
    };
    const cost = Math.max(0, toFiniteNumber(rawTotals?.[spec.cost]) ?? 0);
    if (modelTokenSplitsTotal(tokens) <= 0 && cost <= 0) continue;
    tiers[key] = { tokens, cost };
    hasAny = true;
  }
  return hasAny ? tiers : null;
}

/** Sum two tier maps (alias/source/model merges); either side may be null. */
function mergeSpeedTiers(target: ModelSpeedTiers | null, add: ModelSpeedTiers | null): ModelSpeedTiers | null {
  if (!add || !Object.keys(add).length) return target;
  const merged: ModelSpeedTiers = { ...(target || {}) };
  for (const key of MODEL_SPEED_TIER_KEYS) {
    const added = add[key];
    if (!added) continue;
    const current = merged[key];
    if (!current) {
      merged[key] = { tokens: { ...added.tokens }, cost: added.cost };
      continue;
    }
    for (const splitKey of SPEED_TIER_SPLIT_KEYS) {
      current.tokens[splitKey] += added.tokens[splitKey] || 0;
    }
    current.cost += added.cost || 0;
  }
  return merged;
}

/** Whether a model entry carries any observed Fast/Ultrafast subsets. */
export function hasModelSpeedTiers(model: any): boolean {
  return Boolean(model?.tiers?.priority || model?.tiers?.ultrafast);
}

/** One tier's multiplier from the backend pricing info; 0 when unavailable or not >1. */
export function modelSpeedTierMultiplier(model: any, tier: ModelSpeedTierKey): number {
  const value = Number(model?.pricing?.[`${tier}_multiplier`]);
  return Number.isFinite(value) && value > 1 ? value : 0;
}

/**
 * The implicit Standard tier of a model with speed tiers: base columns minus
 * both observed subsets (tokens), model cost minus both tier costs. Null when
 * the model has no tiers or nothing is left after both subsets — an empty
 * Standard row is noise, not information.
 */
export function modelSpeedTierStandard(model: any): ModelSpeedTierSplit | null {
  if (!hasModelSpeedTiers(model)) return null;
  const tokens = {
    input: 0,
    output: 0,
    cached: 0,
    cacheCreate: 0,
    reasoning: 0,
  };
  let anyTokens = false;
  for (const splitKey of SPEED_TIER_SPLIT_KEYS) {
    let residual = Math.max(0, Number(model?.tokens?.[splitKey]) || 0);
    for (const tierKey of MODEL_SPEED_TIER_KEYS) {
      residual -= Math.max(0, Number(model?.tiers?.[tierKey]?.tokens?.[splitKey]) || 0);
    }
    tokens[splitKey] = Math.max(0, residual);
    if (tokens[splitKey] > 0) anyTokens = true;
  }
  let cost = Math.max(0, toFiniteNumber(model?.cost) ?? 0);
  for (const tierKey of MODEL_SPEED_TIER_KEYS) {
    cost -= Math.max(0, Number(model?.tiers?.[tierKey]?.cost) || 0);
  }
  cost = Math.max(0, cost);
  if (!anyTokens && cost <= 0) return null;
  return { tokens, cost };
}

/**
 * True when a row's cost is unknown because no published rate prices it and
 * the cost is not provider-reported. Fleet rows carry `pricing`/`costSource`
 * straight from the edge; aggregated ranking rows from buildAllModels carry
 * the precomputed `unpriced` flag instead. Same rule as the cost analysis
 * modal: only an explicit "unpriced" status counts, so rows without pricing
 * metadata (older CLI, undeployed edge) and free models stay unflagged.
 */
export function isUnpricedModel(model: any) {
  if (model?.unpriced === true) return true;
  return !["provider_reported", "allocated"].includes(model?.costSource) && model?.pricing?.status === "unpriced";
}

function addTotalsInto(target: any, add: any) {
  for (const key of TOKEN_TOTAL_KEYS) {
    target[key] = (Number(target[key]) || 0) + (Number(add?.[key]) || 0);
  }
  target.total_cost_usd = String(
    Number(target.total_cost_usd || 0) + Number(add?.total_cost_usd || 0),
  );
}

function emptyTotals() {
  return {
    total_tokens: 0,
    billable_total_tokens: 0,
    input_tokens: 0,
    output_tokens: 0,
    cached_input_tokens: 0,
    cache_creation_input_tokens: 0,
    reasoning_output_tokens: 0,
    conversation_count: 0,
    total_cost_usd: "0",
  };
}

// ---------------------------------------------------------------------------
// Groups the user made (model-groups.json, /functions/tokentracker-model-groups)
// ---------------------------------------------------------------------------

/**
 * The groups as the dashboard reads them: a list of `{ name, members }` where
 * lowercase spellings are unique across the list. Anything else about the
 * groups — a spelling in two groups, an empty member, a group of one — is
 * dropped rather than guessed at, the same way the server treats a file that
 * does not hold up.
 */
export function normalizeModelGroups(groups: any): { name: string; members: string[] }[] {
  if (!Array.isArray(groups)) return [];
  const owner = new Map<string, number>();
  const kept: { name: string; members: string[] }[] = [];
  for (const group of groups) {
    const name = typeof group?.name === "string" ? group.name.trim().toLowerCase() : "";
    if (!name) continue;
    const members: string[] = [];
    for (const member of Array.isArray(group?.members) ? group.members : []) {
      const spelling = typeof member === "string" ? member.trim().toLowerCase() : "";
      if (!spelling) continue;
      members.push(spelling);
    }
    if (!members.length) continue;
    const spellings = [name, ...members.filter((m, i) => m !== name && members.indexOf(m) === i)];
    if (spellings.some((spelling) => owner.has(spelling))) continue;
    owner.set(name, kept.length);
    for (const spelling of spellings) owner.set(spelling, kept.length);
    kept.push({ name, members: spellings.filter((spelling) => spelling !== name) });
  }
  return kept;
}

/** One spelling of a model name: trimmed and lower-cased; null when blank. */
export function modelNameKey(value: any): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toLowerCase();
  return key ? key : null;
}

/**
 * Folds model rows whose names belong to the same group into one row. Each row
 * needs a `name`; the first row of a group (or its canonical name where there
 * is one) names the result. What a group does to a row's numbers is left to the
 * caller's `merge(first, added)` — it returns nothing, changing `first` in
 * place. `first.groupName` is the canonical spelling of the group, set on the
 * merged row before the merge runs.
 *
 * Rows outside any group pass through untouched, in their order; a group's
 * row takes the place of the first row of that group.
 */
export function foldGroupedRows<T extends { name: any; id?: any }>(
  rows: T[],
  groups: { name: string; members: string[] }[] | null | undefined,
  merge: (first: T, added: T, group: { name: string; members: string[]; firstRow?: T; wasFirst?: boolean }) => void,
): (T & { groupName?: string; merged?: boolean; members?: ModelGroupMember[] })[] {
  const normalized = normalizeModelGroups(groups);
  if (!normalized.length || !Array.isArray(rows) || !rows.length) return rows || [];
  // Which group a spelling belongs to; a spelling that is a group's canonical
  // name belongs there, not to a group that merely lists it as a member.
  const spellingGroup = new Map<string, { name: string; members: string[] }>();
  for (const group of normalized) {
    for (const spelling of [group.name, ...group.members]) spellingGroup.set(spelling, group);
  }
  const out: (T & { groupName?: string; merged?: boolean; members?: ModelGroupMember[] })[] = [];
  const firstOf = new Map<string, (T & { groupName?: string; merged?: boolean; members?: ModelGroupMember[] })[]>();
  for (const row of rows) {
    const key = modelNameKey(row?.name);
    const group = key ? spellingGroup.get(key) : undefined;
    if (!group) {
      out.push(row);
      continue;
    }
    const seen = firstOf.get(group.name);
    if (!seen) {
      // The first row of a group keeps its own name until a second row folds
      // into it: a group with one spelling reported here is no group yet.
      const placed = { ...row, groupName: group.name, members: [] };
      firstOf.set(group.name, [placed]);
      out.push(placed);
    } else {
      const first = seen[0];
      // The first time a second row joins, the group's canonical name takes
      // over. The row as it was is handed to the merge once, as `firstRow`,
      // so the caller can list it as the first member.
      let wasFirst = false;
      let firstRow: T | undefined;
      if (first.members!.length === 0) {
        const own = { ...first } as any;
        first.name = group.name;
        first.id = `group:${group.name}`;
        first.merged = true;
        first.members = [];
        wasFirst = true;
        firstRow = own;
      }
      merge(first as T, row, { ...group, firstRow, wasFirst });
    }
  }
  return out;
}

// Merge API sources whose canonical name collides after alias resolution
// (e.g. a stale "deepseek" plus the current "dsh"), summing totals and
// combining per-model rows keyed by model id.
function mergeSourcesByAlias(sources: any[]) {
  const bySource = new Map();
  for (const entry of sources || []) {
    const source = canonicalSource(entry?.source);
    if (!source) continue;
    let merged = bySource.get(source);
    if (!merged) {
      merged = { source, source_scope: entry?.source_scope, totals: emptyTotals(), models: new Map() };
      bySource.set(source, merged);
    }
    addTotalsInto(merged.totals, entry?.totals);
    for (const model of Array.isArray(entry?.models) ? entry.models : []) {
      const id = model?.model_id || model?.model || "";
      if (!id) continue;
      let modelRow = merged.models.get(id);
      // Speed tiers live on the API totals, which addTotalsInto rebuilds from
      // TOKEN_TOTAL_KEYS only — extract them here so they survive the merge
      // (issue 886).
      const modelTiers = extractSpeedTiers(model?.totals);
      if (!modelRow) {
        modelRow = { ...model, model: model?.model || id, model_id: id, totals: emptyTotals() };
        modelRow.tiers = modelTiers;
        merged.models.set(id, modelRow);
      } else {
        modelRow.tiers = mergeSpeedTiers(modelRow.tiers ?? null, modelTiers);
        if (modelRow.cost_source !== model?.cost_source && (modelRow.cost_source || model?.cost_source)) modelRow.cost_source = "mixed";
        if (model?.has_allocated_cost) modelRow.has_allocated_cost = true;
      }
      addTotalsInto(modelRow.totals, model?.totals);
    }
  }
  return Array.from(bySource.values()).map((s) => ({
    ...s,
    models: Array.from(s.models.values()),
  }));
}

// One spelling of a model inside a group of rows: what it used, what it cost
// and its token-type splits, as the expanded part of a merged row shows them.
export interface ModelGroupMember {
  id: string;
  name: string;
  usage: number;
  requests: number;
  cost: number | null;
  tokens: { input: number; output: number; cached: number; cacheCreate: number; reasoning: number };
  tokensTotal: number;
  source?: string;
  groupName?: string;
}

// Fold the spellings one group holds, within one tool, into one row: tokens
// and cost add up, the splits add up key by key, and the speed tiers merge.
// A folded row carries `members` — what went in, one entry per spelling the
// tool reported — and the group's canonical name as `groupName`.
function foldGroupedModels(models: any[], groups: { name: string; members: string[] }[]) {
  if (!groups.length) return models;
  const folded = foldGroupedRows(models, groups, (first: any, added: any, group: any) => {
    // When a second row joins, the first row's own numbers go into the list
    // first (the group copy is passed with the row as it was: `firstRow`).
    if (group.wasFirst && group.firstRow) first.members = [memberOf(group.firstRow)];
    first.usage = Math.max(0, Number(first.usage) || 0) + Math.max(0, Number(added.usage) || 0);
    first.requests = Math.max(0, Number(first.requests) || 0) + Math.max(0, Number(added.requests) || 0);
    if (first.cost != null || added.cost != null) first.cost = (Number(first.cost) || 0) + (Number(added.cost) || 0);
    for (const splitKey of MODEL_TOKEN_SPLIT_KEYS) {
      first.tokens[splitKey] = Math.max(0, Number(first.tokens?.[splitKey]) || 0)
        + Math.max(0, Number(added.tokens?.[splitKey]) || 0);
    }
    first.tiers = mergeSpeedTiers(first.tiers ?? null, added.tiers ?? null);
    if (!first.costSource) first.costSource = added.costSource;
    else if (added.costSource && first.costSource !== added.costSource) first.costSource = "mixed";
    if (added.costSource === "allocated" || added.hasAllocatedCost) first.hasAllocatedCost = true;
    if (isUnpricedModel(added) && added.usage > 0) first.unpriced = true;
    first.members = [...first.members, memberOf(added)];
  });
  // A group with one spelling reported by this tool keeps its own name and id
  // and is not marked as merged: the group only shows when there is something
  // to unfold. The marks the fold added are taken off again either way, so a
  // row keeps exactly the shape it had before groups existed.
  const out: any[] = [];
  for (const row of folded as any[]) {
    const { groupName, members, merged: _merged, unpriced: _unpriced, ...rest } = row;
    if (!groupName) {
      out.push(rest);
      continue;
    }
    if (members.length < 2) {
      // One spelling of the group is reported by this tool. The row keeps its
      // spelling and the group's name rides along, for the ranking to fold it
      // with the group's rows from the other tools.
      out.push({ ...rest, groupName });
      continue;
    }
    out.push({ ...rest, groupName, merged: true, members });
  }
  return out;
}

function memberOf(model: any): ModelGroupMember {
  const tokens = {
    input: Math.max(0, Number(model?.tokens?.input) || 0),
    output: Math.max(0, Number(model?.tokens?.output) || 0),
    cached: Math.max(0, Number(model?.tokens?.cached) || 0),
    cacheCreate: Math.max(0, Number(model?.tokens?.cacheCreate) || 0),
    reasoning: Math.max(0, Number(model?.tokens?.reasoning) || 0),
  };
  return {
    id: String(model?.id ?? model?.name ?? ""),
    name: String(model?.name ?? ""),
    usage: Math.max(0, Number(model?.usage) || 0),
    requests: Math.max(0, Number(model?.requests) || 0),
    cost: model?.cost == null ? null : Number(model.cost) || 0,
    tokens,
    tokensTotal: modelTokenSplitsTotal(tokens),
  };
}

/**
 * Normalize the API model breakdown into provider-oriented fleet rows: one
 * entry per source with totals, cache stats and its per-model ranking. Each
 * model row carries the token-type splits (`tokens`) that feed the expandable
 * detail rows in the All-models and per-provider lists.
 *
 * `groups` are the models the user merged (model-groups.json): spellings in
 * one group fold into a single row named after the group's canonical name,
 * carrying `members` so the row can be unfolded, and `groupName`.
 */
export function buildFleetData(modelBreakdown: any, { copyFn, groups }: AnyRecord = {}) {
  const safeCopy = typeof copyFn === "function" ? copyFn : (key: string) => key;
  const normalizedGroups = normalizeModelGroups(groups);
  const sources: any[] = mergeSourcesByAlias(
    Array.isArray(modelBreakdown?.sources) ? modelBreakdown.sources : [],
  );
  const normalizedSources = sources
    .map((entry: any) => {
      const totalTokens = resolveDisplayTokens(entry?.totals);
      const totalCost = toFiniteNumber(entry?.totals?.total_cost_usd) ?? 0;
      // Request-only providers (issue 948: credit-billed transcripts that
      // report no tokens) carry their activity as conversation_count.
      const totalRequests = Math.max(0, toFiniteNumber(entry?.totals?.conversation_count) ?? 0);
      return {
        source: entry?.source,
        totalTokens: Number.isFinite(totalTokens) ? totalTokens : 0,
        totalRequests,
        totalCost: Number.isFinite(totalCost) ? totalCost : 0,
        inputTokens: Math.max(0, toFiniteNumber(entry?.totals?.input_tokens) ?? 0),
        cacheRead: Math.max(0, toFiniteNumber(entry?.totals?.cached_input_tokens) ?? 0),
        cacheCreate: Math.max(0, toFiniteNumber(entry?.totals?.cache_creation_input_tokens) ?? 0),
        models: Array.isArray(entry?.models) ? entry.models : [],
      };
    })
    .filter((entry) => entry.totalTokens > 0 || entry.totalRequests > 0);

  if (!normalizedSources.length) return [];

  const grandTotal = normalizedSources.reduce((acc, entry) => acc + entry.totalTokens, 0);
  const pricingMode =
    typeof modelBreakdown?.pricing?.pricing_mode === "string"
      ? modelBreakdown.pricing.pricing_mode.toUpperCase()
      : null;

  return normalizedSources
    .slice()
    // Token-backed providers keep today's order; request-only providers sink
    // to the bottom, ordered among themselves by request count (issue 948).
    .sort((a: any, b: any) => (b.totalTokens - a.totalTokens) || (b.totalRequests - a.totalRequests))
    .map((entry: any) => {
      const label = entry.source
        ? String(entry.source).toUpperCase()
        : safeCopy("shared.placeholder.short");
      const totalPercentRaw = grandTotal > 0 ? (entry.totalTokens / grandTotal) * 100 : 0;
      const totalPercent = Number.isFinite(totalPercentRaw) ? totalPercentRaw.toFixed(2) : "0.00";
      const rawModels = entry.models
        .map((model: any) => {
          const modelTokens = resolveDisplayTokens(model?.totals);
          const modelRequests = Math.max(0, toFiniteNumber(model?.totals?.conversation_count) ?? 0);
          if ((!Number.isFinite(modelTokens) || modelTokens <= 0) && modelRequests <= 0) return null;
          const share =
            entry.totalTokens > 0 ? Math.round((modelTokens / entry.totalTokens) * 1000) / 10 : 0;
          const name = resolveModelName(model, safeCopy("shared.placeholder.short"));
          const id = resolveModelId(model);
          const explicitModelCost = toFiniteNumber(model?.totals?.total_cost_usd);
          // Tokens are not a prerequisite for a recorded request-only charge.
          const hasRecordedCost = ["provider_reported", "allocated", "mixed"].includes(model?.cost_source);
          const modelCost = explicitModelCost != null && (modelTokens > 0 || hasRecordedCost)
            ? explicitModelCost
            : modelTokens > 0 && entry.totalCost > 0 && entry.totalTokens > 0
              ? (modelTokens / entry.totalTokens) * entry.totalCost : null;
          // Per-model token-type splits feed the expandable detail rows in
          // the All-models and per-provider model lists. The API already
          // returns them; previously they were dropped here. Speed tiers were
          // extracted from the API totals during alias merging.
          const rawTotals = model?.totals || {};
          return {
            id,
            name,
            share,
            usage: modelTokens,
            requests: modelRequests,
            cost: modelCost,
            tokens: {
              input: Math.max(0, toFiniteNumber(rawTotals?.input_tokens) ?? 0),
              output: Math.max(0, toFiniteNumber(rawTotals?.output_tokens) ?? 0),
              cached: Math.max(0, toFiniteNumber(rawTotals?.cached_input_tokens) ?? 0),
              cacheCreate: Math.max(0, toFiniteNumber(rawTotals?.cache_creation_input_tokens) ?? 0),
              reasoning: Math.max(0, toFiniteNumber(rawTotals?.reasoning_output_tokens) ?? 0),
            },
            tiers: model?.tiers ?? null,
            pricing: model?.pricing || null,
            costSource: model?.cost_source || null,
            ...(model?.has_allocated_cost ? { hasAllocatedCost: true } : {}),
          };
        })
        .filter(Boolean);
      const models = foldGroupedModels(rawModels, normalizedGroups).map((row: any) => {
        // Share within the tool is worked out again after folding: the group
        // row is bigger than the spelling it stood in for.
        const share = entry.totalTokens > 0 ? Math.round((row.usage / entry.totalTokens) * 1000) / 10 : 0;
        return { ...row, share };
      });
      // Input-side cache hit rate = cache reads / all input-side tokens
      // (non-cached input + cache reads + cache writes). cached_input_tokens are
      // reads, cache_creation_input_tokens are writes. null when the source does
      // no caching at all (e.g. Gemini/Antigravity report neither) so the UI omits
      // the line instead of showing a meaningless 0%.
      const cacheInputTokens = entry.inputTokens + entry.cacheRead + entry.cacheCreate;
      const hasCacheActivity = entry.cacheRead + entry.cacheCreate > 0;
      const cacheHitRate =
        hasCacheActivity && cacheInputTokens > 0
          ? Math.round((entry.cacheRead / cacheInputTokens) * 100)
          : null;
      return {
        source: entry.source,
        label,
        totalPercent: String(totalPercent),
        totalPercentValue: totalPercentRaw,
        usd: entry.totalCost,
        usage: entry.totalTokens,
        requests: entry.totalRequests,
        cacheHitRate,
        cacheReusedTokens: entry.cacheRead,
        cacheInputTokens,
        models,
      };
    });
}

/**
 * Flatten the provider-oriented fleet data into one personal model ranking.
 * The same model name can be emitted by several tools, so names are matched
 * case-insensitively and their token/cost totals are combined before ranking.
 *
 * Rows the user merged in a group (see buildFleetData's `groups`) already
 * carry `groupName`: every tool's row of that group becomes one ranking row,
 * named after the group, and `members` lists what went in — each tool's row
 * of each spelling the group holds (one row when a spelling has no row of its
 * own), which is what the row's chevron unfolds.
 */
export function buildAllModels(fleetData: any) {
  const providers: any[] = Array.isArray(fleetData) ? fleetData : [];
  const byModel = new Map();
  const groupsByKey = new Map<string, { name: string; hasRows: boolean }>();
  const groupMembers = new Map<string, any[]>();
  const modelRows = [];

  for (const provider of providers) {
    const models: any[] = Array.isArray(provider?.models) ? provider.models : [];
    const perProviderGroup = new Map<string, Set<string>>();
    for (const model of models) {
      const usage = toFiniteNumber(model?.usage);
      // Request-only rows (issue 948) carry no usage but do carry a request count.
      const requests = Math.max(0, toFiniteNumber(model?.requests) ?? 0);
      if ((usage == null || usage <= 0) && requests <= 0) continue;
      // usage stays null for request-only rows; normalize once so the
      // aggregation loop below never sees a possibly-null number.
      const usageValue = usage ?? 0;
      const name = typeof model?.name === "string" && model.name.trim()
        ? model.name.trim()
        : typeof model?.id === "string" && model.id.trim()
          ? model.id.trim()
          : null;
      if (!name) continue;
      modelRows.push({ model, name, usage: usageValue, requests, provider });
      const groupName = typeof model?.groupName === "string" ? model.groupName : null;
      if (groupName) {
        const group = groupsByKey.get(groupName) || { name: groupName, hasRows: false };
        // A group row means more than one spelling of it was reported here.
        group.hasRows ||= model?.merged === true;
        groupsByKey.set(groupName, group);
        const members = groupMembers.get(groupName) || [];
        // One entry per tool and spelling: grouped rows give what the tool
        // folded; a lone row of a group gives itself.
        const folded: ModelGroupMember[] = Array.isArray(model.members) && model.members.length
          ? model.members
          : [{ id: String(model?.id ?? name), name, usage: usageValue, requests,
               cost: model?.cost == null ? null : Number(model.cost) || 0,
               tokens: model?.tokens || {}, tokensTotal: modelTokenSplitsTotal(model?.tokens) }];
        const seen = perProviderGroup.get(groupName) || new Set<string>();
        for (const member of folded) {
          if (seen.has(member.id)) continue;
          seen.add(member.id);
          members.push({ ...member, source: provider?.source || provider?.label || "" });
        }
        perProviderGroup.set(groupName, seen);
        groupMembers.set(groupName, members);
      }
    }
  }

  const bareNames = buildBareModelNameIndex(
    modelRows.map((row) => ({ name: row.name, weight: row.usage })),
  );

  for (const { model, name, usage, requests } of modelRows) {
    const groupName = typeof model?.groupName === "string" ? model.groupName : null;
    const identity = resolveAggregateModelIdentity(name, bareNames);
    if (!identity) continue;
    // A grouped row's identity is its group's canonical name (lower-cased, as
    // every aggregated key is), whether or not the canonical spelling itself
    // was reported; the name it is shown under is the group's own spelling.
    const key = groupName || identity.key;
    const displayName = groupName || identity.name;
    const current = byModel.get(key) || {
      id: key,
      name: displayName,
      usage: 0,
      requests: 0,
      cost: 0,
      hasCost: false,
      unpriced: false,
      nameWeight: 0,
      tokens: { input: 0, output: 0, cached: 0, cacheCreate: 0, reasoning: 0 },
      tiers: null as ModelSpeedTiers | null,
      pricing: null as any,
      costSources: new Set<string>(),
      hasAllocatedCost: false,
    };
    if (model?.costSource) current.costSources.add(model.costSource);
    current.hasAllocatedCost ||= Boolean(model?.hasAllocatedCost || model?.costSource === "allocated");
    current.usage += usage;
    current.requests += requests;
    // Combine token-type splits across tools alongside the usage total.
    const splits = model?.tokens || {};
    for (const splitKey of MODEL_TOKEN_SPLIT_KEYS) {
      current.tokens[splitKey] += Math.max(0, Number(splits[splitKey]) || 0);
    }
    // Speed tiers merge the same way, so a model run on Fast/Ultrafast through
    // several tools keeps one combined tier split. Pricing info (tier
    // multipliers) rides along from the first source that carries it.
    current.tiers = mergeSpeedTiers(current.tiers, model?.tiers ?? null);
    if (!current.pricing && model?.pricing) current.pricing = model.pricing;
    // OR-combined so a merged row keeps the flag when any contributing tool
    // lacks a published rate for the model. Request-only contributors never
    // set it: they book no cost regardless of pricing, so their unpriced
    // status says nothing about the merged row's cost.
    if (usage > 0 && isUnpricedModel(model)) {
      current.unpriced = true;
    }
    const cost = toFiniteNumber(model?.cost);
    if (cost != null) {
      current.cost += cost;
      current.hasCost = true;
    }
    // Preserve the spelling from the source that contributes the most.
    if (groupName) {
      current.name = groupName;
    } else if (bareNames.has(key)) {
      current.name = bareNames.get(key);
    } else if (usage >= current.nameWeight) {
      current.name = name;
      current.nameWeight = usage;
    }
    byModel.set(key, current);
  }

  const totalUsage = Array.from(byModel.values())
    .reduce((sum, model) => sum + model.usage, 0);

  return Array.from(byModel.values())
    .map((model) => {
      const members = groupMembers.get(model.id);
      // Only a group with something to unfold is marked: more than one row
      // came in (several spellings in one tool, or the same spelling in
      // several tools). A group that folded nothing is an ordinary row.
      // A different spelling may have come from each of two separate tools.
      const grouped = Boolean(members && members.length > 1 && (
        groupsByKey.get(model.id)?.hasRows ||
        members.some(member => normalizeModelId(member.name) !== normalizeModelId(members[0].name))
      ));
      return {
        id: model.id,
        name: model.name,
        usage: model.usage,
        requests: model.requests,
        cost: model.hasCost ? model.cost : null,
        unpriced: model.unpriced === true,
        tokens: { ...model.tokens },
        tiers: model.tiers,
        pricing: model.pricing,
        ...(model.hasAllocatedCost ? { hasAllocatedCost: true } : {}),
        ...(model.costSources.size ? { costSource: model.costSources.size === 1 ? [...model.costSources][0] : "mixed" } : {}),
        ...(grouped ? { merged: true, members } : {}),
        share: totalUsage > 0
          ? Math.round((model.usage / totalUsage) * 1000) / 10
          : 0,
      };
    })
    .sort((a, b) => {
      if (b.usage !== a.usage) return b.usage - a.usage;
      return String(a.name).localeCompare(String(b.name));
    });
}

// Match the All-models table's prefix rules. Pool the numerators and
// denominators before dividing so a short sample cannot skew a long one.
export function modelSpeeds(models: any[], samples: any[]) {
  const names = buildBareModelNameIndex(models);
  const sums = new Map<string, { tokens: number; ms: number }>();
  for (const sample of samples) {
    const id = resolveAggregateModelIdentity(sample?.model, names)?.key;
    if (!id || !(sample.output_tokens > 0) || !(sample.duration_ms > 0)) continue;
    const sum = sums.get(id) || { tokens: 0, ms: 0 };
    sum.tokens += Number(sample.output_tokens);
    sum.ms += Number(sample.duration_ms);
    sums.set(id, sum);
  }
  return new Map([...sums].map(([id, sum]) => [id, 1000 * sum.tokens / sum.ms]));
}

export function buildTopModels(modelBreakdown: any, { limit = 3, copyFn, groups }: AnyRecord = {}) {
  const safeCopy = typeof copyFn === "function" ? copyFn : (key: string) => key;
  const sources: any[] = Array.isArray(modelBreakdown?.sources) ? modelBreakdown.sources : [];
  if (!sources.length) return [];

  // The user's groups fold the spellings of one model into one entry here as
  // they do in the fleet rows: the hero's top three ranks the groups too.
  const normalizedGroups = normalizeModelGroups(groups);
  const groupOf = new Map<string, string>();
  for (const group of normalizedGroups) {
    for (const spelling of [group.name, ...group.members]) groupOf.set(spelling, group.name);
  }
  const totalsByKey = new Map();
  const nameByKey = new Map();
  const nameWeight = new Map();
  const modelRows = [];
  let totalTokensAll = 0;

  for (const source of sources) {
    const models: any[] = Array.isArray(source?.models) ? source.models : [];
    for (const model of models) {
      const tokens = resolveDisplayTokens(model?.totals);
      // Request-only models (issue 948) stay out on purpose: this is a token
      // ranking for the hero, and a zero-token model has no share to show.
      if (!Number.isFinite(tokens) || tokens <= 0) continue;
      totalTokensAll += tokens;
      const name = resolveModelName(model, safeCopy("shared.placeholder.short"));
      modelRows.push({ name, tokens, group: groupOf.get(String(name).trim().toLowerCase()) || null });
    }
  }

  const bareNames = buildBareModelNameIndex(
    modelRows.map((row) => ({ name: row.name, weight: row.tokens })),
  );
  for (const { name, tokens, group } of modelRows) {
      if (group) {
        const key = `group:${group}`;
        totalsByKey.set(key, (totalsByKey.get(key) || 0) + tokens);
        nameByKey.set(key, group);
        continue;
      }
      const identity = resolveAggregateModelIdentity(name, bareNames);
      if (!identity) continue;
      // A spelling that is in no group but looks like one's name (a bare name
      // another model's vendor-prefixed spelling folded onto) stays out of
      // that group's row: the group's own canonical name is its row.
      const { key } = identity;
      if (nameByKey.get(key) && groupOf.has(key)) continue;
      totalsByKey.set(key, (totalsByKey.get(key) || 0) + tokens);
      if (bareNames.has(key)) {
        nameByKey.set(key, bareNames.get(key));
      } else if (tokens >= (nameWeight.get(key) || 0)) {
        nameWeight.set(key, tokens);
        nameByKey.set(key, name);
      }
  }

  if (!totalsByKey.size) return [];

  const knownTotal = Array.from(totalsByKey.values()).reduce((acc, value) => acc + value, 0);
  const totalTokens = totalTokensAll > 0 ? totalTokensAll : knownTotal;

  const normalizedLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3;
  return Array.from(totalsByKey.entries())
    .map(([key, tokens]) => {
      const percent = totalTokens > 0 ? ((tokens / totalTokens) * 100).toFixed(1) : "0.0";
      return {
        id: key,
        name: nameByKey.get(key) || safeCopy("shared.placeholder.short"),
        tokens,
        percent: String(percent),
      };
    })
    .sort((a, b) => {
      if (b.tokens !== a.tokens) return b.tokens - a.tokens;
      return String(a.name).localeCompare(String(b.name));
    })
    .slice(0, normalizedLimit);
}
