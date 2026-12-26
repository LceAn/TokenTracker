/**
 * InsForge Edge: the models a signed-in user merged into one row — read the
 * list, or replace it.
 *
 *   GET             { ok: true, groups: [{ name, members }] }
 *   POST   { groups }  the list after it was saved, or why it was refused:
 *                   { ok: false, error, index?, field?, model? }
 *   PUT    { groups }  same as POST
 *
 * A group says which spellings of one model are the same model: the name that
 * is shown (`name`), and the other spellings that fold into it (`members`).
 * The rules are the dashboard's (src/lib/model-groups.js): a spelling is
 * 1..200 characters with no control characters, at most 50 spellings in a
 * group (other than the name itself), at most 200 groups, names match without
 * case, and a spelling belongs to one group at most. The whole list is sent
 * each time and replaces the saved one.
 *
 * The user is identified by HS256 / RS256 JWT signature verification, same
 * template as tokentracker-official-link / tokentracker-device-rename:
 * InsForge does NOT validate JWTs at the gateway, so this verifies locally,
 * and every read and write is scoped to the verified subject.
 *
 * Rows live in tokentracker_model_groups — one row per account, created by
 * the self-host installer (server/self-host/model-groups.sql). The self-host
 * data layer does not carry the SDK's upsert, so a save is an update of the
 * row by user_id followed by an insert when no row was there to update.
 */
import { createClient } from "npm:@insforge/sdk";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

const TABLE = "tokentracker_model_groups";
const MAX_GROUPS = 200;
const MAX_MEMBERS = 50;
const MAX_ID_LENGTH = 200;
const MAX_BODY_BYTES = 512 * 1024;
const ROW = "groups,updated_at";

type Group = { name: string; members: string[] };
type Failure = { ok: false; code: string; index?: number; field?: string; model?: string };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (b64.length % 4)) % 4;
  const raw = atob(b64 + "=".repeat(pad));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function verifiedUserIdFromJwt(authHeader: string | null): Promise<string | null> {
  if (!authHeader) return null;
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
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
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))) as Record<string, unknown>;
    if (typeof payload.exp === "number" && Date.now() / 1000 > payload.exp) return null;
    const sub = payload.sub;
    if (typeof sub === "string" && sub.length > 0) return sub;
    const uid = payload.user_id;
    if (typeof uid === "string" && uid.length > 0) return uid;
  } catch { /* ignore */ }
  return null;
}

// A model id exactly as usage shows it: only the ends are trimmed. A control
// character has no business in one. Same rules as src/lib/model-groups.js.
function normalizeId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

function normalizeGroup(input: unknown): { ok: true; group: Group } | Failure {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, code: "not_an_object" };
  const record = input as Record<string, unknown>;
  const name = normalizeId(record.name);
  if (!name) return { ok: false, code: "name", field: "name" };
  const members = record.members === undefined ? [] : record.members;
  if (!Array.isArray(members)) return { ok: false, code: "members", field: "members" };
  if (members.length > MAX_MEMBERS) return { ok: false, code: "too_many_members", field: "members" };
  const seen = new Set([name.toLowerCase()]);
  const kept: string[] = [];
  for (const item of members) {
    const member = normalizeId(item);
    if (!member) return { ok: false, code: "member", field: "members" };
    const key = member.toLowerCase();
    // A spelling listed twice, or the canonical name again, is written once.
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(member);
  }
  // A group of one is no group: it would only rename the row.
  if (!kept.length) return { ok: false, code: "member", field: "members" };
  return { ok: true, group: { name, members: kept } };
}

// The whole list, checked: what the dashboard sends. → { ok: true, groups } |
// { ok: false, code, index?, field?, model? }
function normalizeGroups(input: unknown): { ok: true; groups: Group[] } | Failure {
  if (!Array.isArray(input)) return { ok: false, code: "not_a_list" };
  if (input.length > MAX_GROUPS) return { ok: false, code: "too_many_groups" };
  const groups: Group[] = [];
  const owner = new Map<string, number>(); // lower-cased spelling -> index of the group it is in
  for (const [index, item] of input.entries()) {
    const result = normalizeGroup(item);
    if (!result.ok) return { ...result, index };
    const { name, members } = result.group;
    for (const spelling of [name, ...members]) {
      const key = spelling.toLowerCase();
      if (owner.has(key)) {
        // A spelling in two groups would leave which name it is shown under a guess.
        return { ok: false, code: "duplicate_model", index, field: owner.get(key) === index ? "members" : "name", model: spelling };
      }
      owner.set(key, index);
    }
    groups.push(result.group);
  }
  return { ok: true, groups };
}

// What came back from the table: the stored groups, each read the way
// normalizeGroup reads one; anything malformed in storage is dropped rather
// than sent to the page.
function storedGroups(value: unknown): Group[] {
  if (!Array.isArray(value)) return [];
  const kept: Group[] = [];
  for (const item of value) {
    const result = normalizeGroup(item);
    if (result.ok) kept.push(result.group);
  }
  return kept;
}

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST" && req.method !== "PUT")
    return json({ error: "Method not allowed" }, 405);

  const baseUrl = Deno.env.get("INSFORGE_BASE_URL");
  if (!baseUrl) return json({ error: "server misconfigured" }, 500);
  const serviceRoleKey = Deno.env.get("INSFORGE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) return json({ error: "server misconfigured" }, 500);
  const incomingApiKey =
    req.headers.get("apikey") ?? req.headers.get("Apikey") ?? req.headers.get("x-api-key") ?? undefined;
  const anonKey =
    Deno.env.get("INSFORGE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? incomingApiKey ?? undefined;

  const userId = await verifiedUserIdFromJwt(req.headers.get("Authorization"));
  if (!userId) return json({ error: "Unauthorized" }, 401);

  const client = createClient({
    baseUrl,
    edgeFunctionToken: serviceRoleKey,
    anonKey,
    ...(anonKey ? { headers: { apikey: anonKey } } : {}),
  });
  // Every query starts from the table afresh: a query builder carries its
  // filters on to the next call made on it.
  try {
    if (req.method === "GET") {
      const { data, error } = await client.database.from(TABLE).select(ROW).eq("user_id", userId).maybeSingle();
      if (error) throw new Error(error.message);
      const row = data as { groups?: unknown; updated_at?: string } | null;
      return json({ ok: true, groups: storedGroups(row?.groups), updatedAt: row?.updated_at ?? null });
    }

    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: "too_large" }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw || "null");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ ok: false, error: "invalid_shape" }, 400);
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }
    const checked = normalizeGroups(body.groups);
    if (!checked.ok) {
      const { ok: _ok, code, ...rest } = checked;
      return json({ ok: false, error: code, ...rest }, 400);
    }
    const groups = checked.groups;

    // Written by hand rather than with the SDK's upsert, which the self-host
    // data layer does not carry: update the row by user_id; when there was
    // none, insert one.
    const now = new Date().toISOString();
    const changed = await client.database.from(TABLE).update({ groups, updated_at: now }).eq("user_id", userId).select(ROW);
    if (changed.error) throw new Error(changed.error.message);
    let rows = (Array.isArray(changed.data) ? changed.data : []) as { groups?: unknown; updated_at?: string }[];
    if (rows.length === 0) {
      const inserted = await client.database.from(TABLE).insert([{ user_id: userId, groups, updated_at: now }]).select(ROW);
      if (inserted.error) {
        // Two saves at once: the second insert hits the primary key the first
        // just wrote. One more update lands it on the row that is there now.
        if (/unique|duplicate|conflict|already exists|23505/i.test(inserted.error.message)) {
          const retried = await client.database.from(TABLE).update({ groups, updated_at: now }).eq("user_id", userId).select(ROW);
          if (retried.error) throw new Error(retried.error.message);
          rows = (Array.isArray(retried.data) ? retried.data : []) as { groups?: unknown; updated_at?: string }[];
        } else throw new Error(inserted.error.message);
      } else {
        rows = (Array.isArray(inserted.data) ? inserted.data : [inserted.data]) as { groups?: unknown; updated_at?: string }[];
      }
    }
    if (rows.length === 0) throw new Error("groups were not written");
    return json({ ok: true, groups, updatedAt: rows[0].updated_at ?? now });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message || "save_failed" }, 500);
  }
}
