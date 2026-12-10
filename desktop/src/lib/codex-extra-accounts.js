"use strict";

// Other Codex accounts on this machine (xiufengsun/TokenTracker#1163).
//
// The limits aggregate reads one Codex sign-in: the one at CODEX_HOME or
// ~/.codex. A user with several accounts keeps each in its own Codex home and
// lists them under config.scanRoots.codex (#657), where the session scan
// already finds their rollouts. This module reads the usage of every listed
// home besides the primary one, so the Limits page can show them side by
// side with the account the Codex client is using.
//
// Read-only, unlike the primary account's read:
//   - no token refresh. A refresh rotates the refresh token, and the Codex
//     client that owns that home would be logged out by it, so a home whose
//     access token has expired reports "sign in again" instead.
//   - no write of any kind, neither auth.json nor a cache file. A failed read
//     is reported for that account alone and is gone at the next round.
//   - only homes the user listed are read. A hidden Codex provider reads
//     none of them: the caller never gets here.
//
// The cost is bounded twice. At most EXTRA_ACCOUNT_CONCURRENCY usage reads
// are in flight, so a long list is not a burst against chatgpt.com, and the
// whole group shares one deadline: the provider timeout, counted from the
// start of the round. That is the ceiling every provider of the round
// already has, so the round never runs longer because of these accounts than
// it can with a hung Codex today.

const path = require("node:path");

const { readJson } = require("./fs");
const { resolveTrackerDir } = require("./limits-cache");
const { expandHome, normalizeScanRootsConfig } = require("./scan-roots");
const { readCodexAuthBundleForHome, resolveCodexHome } = require("./subscriptions");

const EXTRA_ACCOUNT_CONCURRENCY = 3;
// DEFAULT_PROVIDER_TIMEOUT_MS in usage-limits.js, for a caller that passes
// nothing usable.
const DEFAULT_PROVIDER_TIMEOUT_MS = 15_000;
// The one wham status that means the sign-in itself was refused. 403 and 404
// stay the neutral empty state the primary account shows for them.
const SIGN_IN_REJECTED_STATUS = 401;
const SIGN_IN_EXPIRED_ERROR =
  "Codex refused this account's sign-in (HTTP 401). Its tokens are only read here, never refreshed.";
// The same text a timed-out Codex read carries on the primary account.
const TIMED_OUT_ERROR = "Codex usage request timed out.";

// Resolved by the shared deadline timer, so it can never be confused with a
// credential or a usage result.
const DEADLINE = Symbol("codex extra accounts deadline");

// Two spellings of one folder — separators, a trailing slash, and on Windows
// the case — must not turn the primary home into an "extra" account.
function homeIdentity(value) {
  const resolved = path.resolve(value).replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

// The Codex homes to read besides the primary one, in config order. Only
// path arithmetic here. resolveScanRoots probes every root with synchronous
// stat / opendir / realpath calls: fine in a sync run, but inside the local
// API it would stop the event loop on a root that sits on an unmounted
// network share. Whether a home is signed in is answered by reading its
// auth.json, asynchronously, as part of the round.
async function listExtraCodexHomes({ home, env, trackerDir } = {}) {
  // Without a home there is nothing to resolve against; the primary account
  // is not read either in that case.
  if (typeof home !== "string" || !home.trim()) return [];
  const config = await readJson(path.join(resolveTrackerDir({ home, trackerDir }), "config.json"));
  const configured = normalizeScanRootsConfig(
    config && typeof config === "object" ? config.scanRoots : null,
  ).codex;
  // CODEX_HOME is the spawning process's implicit root, as in the session
  // scan. It is the primary home whenever it is absolute, and is dropped below.
  const candidates = [expandHome(env?.CODEX_HOME, home)];
  for (const entry of configured) candidates.push(expandHome(entry, home));

  const primaryKey = homeIdentity(resolveCodexHome({ home, env }));
  const seen = new Set();
  const homes = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const key = homeIdentity(candidate);
    if (key === primaryKey || seen.has(key)) continue;
    seen.add(key);
    homes.push(path.resolve(candidate));
  }
  return homes;
}

// The name an account is listed under: its folder's own name, or the name of
// the folder holding it when the home is itself called ".codex", as a home
// made for one account usually is. Never the account id — the payload
// carries no identifier beyond what the primary account already shows.
function homeLabel(codexHome) {
  const base = path.basename(codexHome);
  if (base.toLowerCase() !== ".codex") return base;
  return path.basename(path.dirname(codexHome)) || base;
}

// Two accounts may share a folder name. Number the later ones.
function numberRepeatedLabels(accounts) {
  const seen = new Map();
  for (const account of accounts) {
    const count = (seen.get(account.label) || 0) + 1;
    seen.set(account.label, count);
    if (count > 1) account.label = `${account.label} (${count})`;
  }
}

// The sign-in of one home, reduced to what the usage call needs, or null
// when the home has none or its auth.json cannot be read. Never rejects.
async function readCredentials(codexHome, context) {
  const auth = await Promise.resolve()
    .then(() => context.readAuthBundle(codexHome))
    .catch(() => null);
  if (typeof auth?.accessToken !== "string" || !auth.accessToken) return null;
  return {
    accessToken: auth.accessToken,
    accountId: typeof auth.accountId === "string" && auth.accountId ? auth.accountId : null,
    planType: auth.planType || null,
    authPath: typeof auth.authPath === "string" ? auth.authPath : null,
  };
}

// One home. Resolves to the account's public entry, or to null when the home
// is left out: no credentials, the primary account under another spelling,
// an account an earlier home already brought, or a sign-in that could not be
// read before the deadline. Never rejects.
async function readExtraAccount(index, context) {
  const codexHome = context.homes[index];
  const entry = { configured: true, label: homeLabel(codexHome) };
  const timedOut = (credentials) => ({
    ...entry,
    plan_type: credentials.planType,
    error: TIMED_OUT_ERROR,
  });
  try {
    const credentials = await Promise.race([context.credentials[index], context.deadline]);
    if (credentials === DEADLINE) {
      // Signed in, but never got its turn before the deadline. Whether it is
      // signed in at all is not known when its auth.json did not answer.
      const known = context.known[index];
      if (!known || context.accountIds.has(known.accountId)) return null;
      return timedOut(known);
    }
    if (!credentials) return null;
    if (credentials.accountId) {
      if (credentials.accountId === context.primaryAccountId
        || context.accountIds.has(credentials.accountId)) {
        return null;
      }
      context.accountIds.add(credentials.accountId);
    }
    // Covers a primary home reached through a link when neither file names an account.
    if (context.primaryAuthKey
      && credentials.authPath
      && homeIdentity(credentials.authPath) === context.primaryAuthKey) {
      return null;
    }

    entry.plan_type = credentials.planType;
    // The access token goes to the usage call and nowhere else: what leaves
    // this function is picked field by field from the call's result.
    const remainingMs = context.deadlineMs - Date.now();
    if (remainingMs <= 0) return { ...entry, error: TIMED_OUT_ERROR };
    const usage = await Promise.race([
      // Started in a microtask so a usage call that throws outright is an
      // error of this account, not of the round.
      Promise.resolve()
        .then(() => context.fetchUsage(credentials.accessToken, {
          fetchImpl: context.fetchImpl,
          accountId: credentials.accountId,
          // An account that waited for a free slot still ends at the deadline.
          providerTimeoutMs: Math.min(context.providerTimeoutMs, remainingMs),
        }))
        .then(
          (value) => ({ value }),
          (reason) => ({ reason }),
        ),
      context.deadline,
    ]);
    if (usage === DEADLINE) return { ...entry, error: TIMED_OUT_ERROR };
    if ("reason" in usage) return { ...entry, error: usage.reason?.message || "Unknown error" };
    const value = usage.value || {};
    if (value.upstream_status === SIGN_IN_REJECTED_STATUS) {
      return { ...entry, error: SIGN_IN_EXPIRED_ERROR, auth_action_required: "reauth" };
    }
    return {
      ...entry,
      error: null,
      primary_window: value.primary_window ?? null,
      secondary_window: value.secondary_window ?? null,
      credit_window: value.credit_window ?? null,
      spark_primary_window: value.spark_primary_window ?? null,
      spark_secondary_window: value.spark_secondary_window ?? null,
      reset_credits: value.reset_credits ?? null,
      stale: false,
      cached_at: new Date(context.nowMs).toISOString(),
    };
  } catch (_err) {
    return { ...entry, error: "Unknown error" };
  }
}

/**
 * Reads the usage of every extra Codex home and resolves to their entries in
 * config order. Never rejects: nothing here may fail the provider round.
 *
 *   fetchUsage     the primary account's usage call (fetchCodexUsageLimits)
 *   fetchImpl      the round's fetch, already wrapped with the abort timeout
 *   providerTimeoutMs  both the per-account budget and the group's deadline
 *   primaryAccountId / primaryAuthPath  what the primary account is, so it
 *                  is never listed a second time
 */
async function readCodexExtraAccounts({
  home,
  env,
  trackerDir,
  fetchImpl,
  fetchUsage,
  providerTimeoutMs,
  primaryAccountId = null,
  primaryAuthPath = null,
  concurrency = EXTRA_ACCOUNT_CONCURRENCY,
  readAuthBundle = readCodexAuthBundleForHome,
  nowMs = Date.now(),
} = {}) {
  const homes = await listExtraCodexHomes({ home, env, trackerDir });
  if (homes.length === 0 || typeof fetchUsage !== "function") return [];

  const timeoutMs = Number.isFinite(providerTimeoutMs) && providerTimeoutMs > 0
    ? providerTimeoutMs
    : DEFAULT_PROVIDER_TIMEOUT_MS;
  const startedAtMs = Date.now();
  let timer;
  const context = {
    homes,
    deadline: new Promise((resolve) => {
      timer = setTimeout(() => resolve(DEADLINE), timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    }),
    deadlineMs: startedAtMs + timeoutMs,
    providerTimeoutMs: timeoutMs,
    fetchImpl,
    fetchUsage,
    readAuthBundle,
    nowMs: Number.isFinite(nowMs) ? nowMs : startedAtMs,
    primaryAccountId: typeof primaryAccountId === "string" && primaryAccountId ? primaryAccountId : null,
    primaryAuthKey: typeof primaryAuthPath === "string" && primaryAuthPath ? homeIdentity(primaryAuthPath) : null,
    accountIds: new Set(),
    // Filled in as each sign-in is read; read after the deadline only.
    known: new Array(homes.length).fill(null),
  };
  // Sign-ins are read locally and are small, so every home's read starts at
  // once: a home on a slow or dead share then holds no slot in the pool
  // below, and an account still waiting for a slot when the deadline passes
  // is already known to be signed in and can be reported as timed out.
  context.credentials = homes.map((codexHome, index) => (
    readCredentials(codexHome, context).then((credentials) => {
      context.known[index] = credentials;
      return credentials;
    })
  ));

  // A pool of `width` workers over the homes, in order. Each awaits its
  // account's usage read, so a slot frees exactly when that read is done or
  // has timed out.
  const width = Number.isInteger(concurrency) && concurrency > 0
    ? concurrency
    : EXTRA_ACCOUNT_CONCURRENCY;
  const results = new Array(homes.length);
  let next = 0;
  const worker = async () => {
    while (next < homes.length) {
      const index = next;
      next += 1;
      results[index] = await readExtraAccount(index, context);
    }
  };
  try {
    const workers = [];
    for (let i = 0; i < Math.min(width, homes.length); i += 1) workers.push(worker());
    await Promise.all(workers);
  } finally {
    clearTimeout(timer);
  }

  const accounts = results.filter(Boolean);
  numberRepeatedLabels(accounts);
  return accounts;
}

module.exports = {
  EXTRA_ACCOUNT_CONCURRENCY,
  homeLabel,
  listExtraCodexHomes,
  readCodexExtraAccounts,
};
