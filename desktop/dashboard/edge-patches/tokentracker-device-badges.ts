/**
 * InsForge Edge: the badges a device computes, shared across an account's devices.
 *
 * Achievements are computed on each device, from project and model usage
 * that never leaves it: project_hopper, project_devotion, model_devotion and
 * night_owl. A result used to reach the device that computed it alone.
 * Signed in, a device now reports its results here and reads back the best
 * any of the account's devices has reported, so the badges are the same on
 * all of them.
 *
 *   GET                                  -> { achievements: [...] }
 *   POST { achievements: [...] }         -> the same shape, after the merge
 *
 * An achievement is { id, tier, metric_value, achieved } going up, with
 * achieved = { bronze, silver, gold, diamond }, each an ISO timestamp or
 * null; and { id, tier, metric_value, achieved, updated_at } coming back.
 *
 * What travels is the result alone. Never the usage it was computed from, a
 * project, a device, a threshold (each device keeps its own) or a serial
 * number; a report carrying anything else is refused whole.
 *
 * Auth: HS256 JWT_SECRET signature verification, RS256 when the instance has
 * a public key instead — the template of tokentracker-public-visibility.
 * InsForge does NOT validate JWTs at the gateway, so the signature is checked
 * here; the verified `sub` is the only account a request can read or write.
 *
 * The merge is the database's (tokentracker_device_badges_merge, installer
 * step 18): one statement per report, so two devices posting at once both
 * count, and a row only ever moves forward. A badge that is not earned is
 * reported too, so that its progress shows on the other devices.
 */
import { createClient } from "npm:@insforge/sdk";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

// The badges a device computes for itself, and the order they are answered
// in. A report may name no other id: the twelve computed from uploaded usage
// belong to the official cloud's catalog, which is not this instance's to
// write. model_devotion is this fork's (upstream #1259), from 2.2.5 on; an
// instance whose function was not deployed again refuses a report that
// carries it, and the desktop app then reports the other three alone.
const BADGE_IDS = ["project_hopper", "project_devotion", "model_devotion", "night_owl"];
const TIER_NAMES = ["bronze", "silver", "gold", "diamond"];
const REPORT_FIELDS = ["id", "tier", "metric_value", "achieved"];
const MAX_BADGES = BADGE_IDS.length;
// Four small objects. A body past this is not a report.
const MAX_BODY_LENGTH = 16 * 1024;
const MAX_TIMESTAMP_LENGTH = 40;
// ISO 8601 to the second, in UTC or at a stated offset. Each timestamp is
// written in one form once it is checked, so that the earliest is also the
// least and the database can compare them as they are written.
const ISO_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TierName = (typeof TIER_NAMES)[number];
type Achieved = Record<TierName, string | null>;

interface BadgeReport {
  id: string;
  tier: number;
  metric_value: number;
  achieved: Achieved;
}

interface BadgeRow extends BadgeReport {
  updated_at: string | null;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      // One account's own badges, different from another's; and the answer to
      // a read is to show what the other devices reported since.
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    },
  });
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (b64.length % 4)) % 4;
  const raw = atob(b64 + "=".repeat(pad));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Verify a JWT's signature and return its `sub`: HS256 with JWT_SECRET, RS256
 * with JWT_PUBLIC_KEY. Returns null on any failure (bad shape, bad signature,
 * expired, neither algorithm).
 */
async function verifiedUserIdFromJwt(token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0]))) as Record<string, unknown>;
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sig = b64urlToBytes(parts[2]);
    let ok = false;
    if (header.alg === "HS256") {
      const secret = Deno.env.get("JWT_SECRET");
      if (!secret) return null;
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
      ok = await crypto.subtle.verify("HMAC", key, sig, data);
    } else if (header.alg === "RS256") {
      const publicKeyPem = Deno.env.get("JWT_PUBLIC_KEY");
      if (!publicKeyPem) return null;
      const publicKeyDer = Uint8Array.from(atob(publicKeyPem.replace(/-----[^-]+-----|\s/g, "")), (char) => char.charCodeAt(0));
      const key = await crypto.subtle.importKey("spki", publicKeyDer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, data);
    } else return null;
    if (!ok) return null;
    const payloadStr = new TextDecoder().decode(b64urlToBytes(parts[1]));
    const payload = JSON.parse(payloadStr) as Record<string, unknown>;
    if (typeof payload.exp === "number" && Date.now() / 1000 > payload.exp) return null;
    const sub = payload.sub;
    if (typeof sub === "string" && sub.length > 0) return sub;
    const uid = payload.user_id;
    if (typeof uid === "string" && uid.length > 0) return uid;
  } catch {
    /* ignore */
  }
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const hasOnly = (object: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(object).every((key) => keys.includes(key));

/**
 * One `achieved` value as it is kept: null for a tier not reached, the
 * timestamp in its one written form — or undefined for anything else. A date
 * the calendar does not have is not a timestamp: JavaScript would carry
 * 31 April into May and 24:00 into the next day.
 */
function timestampOf(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > MAX_TIMESTAMP_LENGTH) return undefined;
  const parts = ISO_TIMESTAMP.exec(value);
  if (!parts || Number(parts[4]) > 23 || Number(parts[5]) > 59 || Number(parts[6]) > 59) return undefined;
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10)) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

/**
 * Check a report against what may be kept. Everything or nothing: the first
 * thing that is not allowed refuses the whole report, so that a device never
 * has half of what it said written and the rest silently dropped.
 */
function parseReport(body: unknown): { error: string } | { achievements: BadgeReport[] } {
  if (!isPlainObject(body)) return { error: "the report must be an object" };
  if (!Array.isArray(body.achievements)) return { error: "achievements must be an array" };
  if (!hasOnly(body, ["achievements"])) return { error: "achievements is all a report carries" };
  const incoming: unknown[] = body.achievements;
  if (incoming.length > MAX_BADGES) return { error: `at most ${MAX_BADGES} achievements` };
  const achievements: BadgeReport[] = [];
  const seen = new Set<string>();
  for (const [index, item] of incoming.entries()) {
    const at = `achievements[${index}]`;
    if (!isPlainObject(item)) return { error: `${at} must be an object` };
    if (!REPORT_FIELDS.every((field) => field in item)) {
      return { error: `${at} must hold ${REPORT_FIELDS.join(", ")}` };
    }
    if (!hasOnly(item, REPORT_FIELDS)) {
      return { error: `${at} must hold ${REPORT_FIELDS.join(", ")} and nothing else` };
    }
    if (typeof item.id !== "string" || !BADGE_IDS.includes(item.id)) {
      return { error: `${at}.id is not one of the ${MAX_BADGES} device badges` };
    }
    if (seen.has(item.id)) return { error: `${at}.id is reported twice` };
    if (typeof item.tier !== "number" || !Number.isInteger(item.tier) || item.tier < 0 || item.tier > 4) {
      return { error: `${at}.tier must be an integer from 0 to 4` };
    }
    if (typeof item.metric_value !== "number" || !Number.isFinite(item.metric_value) || item.metric_value < 0) {
      return { error: `${at}.metric_value must be a number of 0 or more` };
    }
    if (!isPlainObject(item.achieved)) return { error: `${at}.achieved must be an object` };
    if (!hasOnly(item.achieved, TIER_NAMES)) {
      return { error: `${at}.achieved must hold ${TIER_NAMES.join(", ")} and nothing else` };
    }
    const achieved = {} as Achieved;
    for (const name of TIER_NAMES) {
      // A tier the report says nothing about is one it has not reached.
      const reported = item.achieved[name];
      const value = reported === undefined ? null : timestampOf(reported);
      if (value === undefined) return { error: `${at}.achieved.${name} must be an ISO timestamp or null` };
      achieved[name] = value;
    }
    seen.add(item.id);
    achievements.push({ id: item.id, tier: item.tier, metric_value: item.metric_value, achieved });
  }
  return { achievements };
}

/** The account's badges as the dashboard reads them: only the ids it knows, in one order. */
function rowsOf(data: unknown): BadgeRow[] {
  const stored = new Map<string, Record<string, unknown>>();
  if (isPlainObject(data) && Array.isArray(data.achievements)) {
    for (const row of data.achievements) {
      if (isPlainObject(row) && typeof row.id === "string") stored.set(row.id, row);
    }
  }
  const rows: BadgeRow[] = [];
  for (const id of BADGE_IDS) {
    const row = stored.get(id);
    if (!row) continue;
    const dates = isPlainObject(row.achieved) ? row.achieved : {};
    const achieved = {} as Achieved;
    for (const name of TIER_NAMES) achieved[name] = timestampOf(dates[name]) ?? null;
    rows.push({
      id,
      tier: Math.min(4, Math.max(0, Math.trunc(Number(row.tier) || 0))),
      metric_value: Math.max(0, Number(row.metric_value)) || 0,
      achieved,
      updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
    });
  }
  return rows;
}

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // The caller is whoever signed the token — nobody without one.
  const authHeader = req.headers.get("Authorization");
  const userId = authHeader ? await verifiedUserIdFromJwt(authHeader.replace(/^Bearer\s+/i, "").trim()) : null;
  if (!userId || !UUID.test(userId)) return json({ error: "Unauthorized" }, 401);

  // What the device reports, checked before anything is written.
  let achievements: BadgeReport[] = [];
  if (req.method === "POST") {
    const declared = Number(req.headers.get("content-length"));
    if (declared > MAX_BODY_LENGTH) return json({ error: "Report is too large" }, 413);
    let body: unknown;
    try {
      const text = await req.text();
      if (text.length > MAX_BODY_LENGTH) return json({ error: "Report is too large" }, 413);
      body = text ? JSON.parse(text) : {};
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const report = parseReport(body);
    if ("error" in report) return json({ error: report.error }, 400);
    achievements = report.achievements;
  }

  const baseUrl = Deno.env.get("INSFORGE_BASE_URL");
  const serviceRoleKey = Deno.env.get("INSFORGE_SERVICE_ROLE_KEY");
  if (!baseUrl || !serviceRoleKey) return json({ error: "server misconfigured" }, 500);
  const incomingApiKey =
    req.headers.get("apikey") ?? req.headers.get("Apikey") ?? req.headers.get("x-api-key") ?? undefined;
  const anonKey =
    Deno.env.get("INSFORGE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? incomingApiKey ?? undefined;
  const client = createClient({
    baseUrl,
    edgeFunctionToken: serviceRoleKey,
    anonKey,
    ...(anonKey ? { headers: { apikey: anonKey } } : {}),
  });

  // One call merges what was reported — nothing, on a read — and answers with
  // the account's badges, so the answer to a report is what the report made.
  let data: unknown;
  try {
    const { data: merged, error } = await client.database.rpc("tokentracker_device_badges_merge", {
      p_user_id: userId,
      p_report: { achievements },
    });
    if (error) throw new Error(error.message || "Failed to merge device badges");
    data = merged;
  } catch {
    // The instance has not run installer step 18, or the database did not answer.
    return json({ error: req.method === "POST" ? "Failed to save achievements" : "Failed to read achievements" }, 500);
  }
  return json({ achievements: rowsOf(data) });
}
