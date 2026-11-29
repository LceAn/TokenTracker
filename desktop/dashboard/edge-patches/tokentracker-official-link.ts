/**
 * InsForge Edge: the official cloud account a user of this instance has bound
 * to their account here — read it, bind one, or drop the binding.
 *
 *   GET            { linked, official: { id, email, display_name, linked_at } | null }
 *   POST   { token }  the same, after binding
 *   DELETE           { linked: false, official: null }
 *
 * The user is identified by HS256 / RS256 JWT signature verification, same
 * template as tokentracker-account-devices / tokentracker-device-rename:
 * InsForge does NOT validate JWTs at the gateway, so this verifies locally,
 * and every read and write is scoped to the verified subject.
 *
 * `token` is a short-lived access token for the official cloud, which the
 * user's own client obtains by signing in there. This instance cannot check
 * its signature — the official cloud holds that secret — so it asks the
 * official cloud who the token is for, and keeps the answer: the account's
 * id, email and display name. The token serves that one request and is not
 * stored.
 *
 * Asking the official cloud is the one thing here a user can make happen
 * repeatedly, so it is bounded twice: a token that does not parse, or has
 * expired, is turned away without a request, and each account has a handful
 * of attempts per ten minutes, counted in the database (not in memory: the
 * self-host runtime runs this module anew for every request).
 *
 * An official account belongs to one account here. A second account binding
 * it is refused (409 official_account_taken), as is the race where two binds
 * land at once — the unique index on official_user_id raises, and that is
 * reported the same way.
 */
import { createClient } from "npm:@insforge/sdk";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

// The official cloud's API, in front of its InsForge instance. The sign-in
// and the current-session read live there (server/cloudflare/worker/src/
// auth.ts), and the access tokens it issues live fifteen minutes.
const OFFICIAL_API = "https://api.tokentracker.cc";
const TABLE = "tokentracker_official_account_links";
const ATTEMPT_FUNCTION = "tokentracker_official_link_attempt";
const MAX_TOKEN_LEN = 4096;
const MAX_NAME_LEN = 100;
const ATTEMPTS = 5;
const ROW = "official_user_id,official_email,official_display_name,linked_at";

type LinkRow = { official_user_id: string | null; official_email: string | null; official_display_name: string; linked_at: string | null };
type Link = { id: string; email: string; display_name: string; linked_at: string };
type OfficialAnswer =
  | { ok: true; user: { id: string; email: string; displayName: string } }
  | { ok: false; reason: "rejected" | "unreachable" };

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

// Whether the token is shaped like a JWT that has not expired. No signature
// check here: the official cloud does that, and only it can.
function looksLive(token: string): boolean {
  if (!token || token.length > MAX_TOKEN_LEN) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))) as Record<string, unknown>;
    return typeof payload.exp !== "number" || payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

async function officialUserOf(token: string): Promise<OfficialAnswer> {
  let response: Response;
  try {
    response = await fetch(`${OFFICIAL_API}/api/auth/sessions/current`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  // Only the official cloud says whether the token is good; anything else on
  // the way means it could not be asked.
  if (response.status === 401) return { ok: false, reason: "rejected" };
  if (!response.ok) return { ok: false, reason: "unreachable" };
  const data = (await response.json().catch(() => null)) as { user?: Record<string, unknown> } | null;
  const user = data?.user;
  const id = typeof user?.id === "string" ? user.id : "";
  const email = typeof user?.email === "string" ? user.email.trim() : "";
  if (!id || !email) return { ok: false, reason: "rejected" };
  const profile = user?.profile && typeof user.profile === "object" ? (user.profile as Record<string, unknown>) : {};
  return {
    ok: true,
    user: {
      id,
      email,
      displayName: typeof profile.name === "string" ? profile.name.trim().slice(0, MAX_NAME_LEN) : "",
    },
  };
}

const linkOf = (row: LinkRow): Link => ({
  id: row.official_user_id as string,
  email: row.official_email as string,
  display_name: row.official_display_name,
  linked_at: row.linked_at as string,
});

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST" && req.method !== "DELETE")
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
      const row = data as LinkRow | null;
      return json(row?.official_user_id ? { linked: true, official: linkOf(row) } : { linked: false, official: null });
    }

    // Dropping the binding clears it and keeps the row: it still counts the
    // account's attempts, which must not start over with every unbind.
    if (req.method === "DELETE") {
      const { error } = await client.database.from(TABLE)
        .update({ official_user_id: null, official_email: null, official_display_name: "", linked_at: null, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return json({ linked: false, official: null });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!looksLive(token)) return json({ error: "invalid_token" }, 400);

    // Counted before the official cloud is asked, so a refused token costs
    // an attempt too.
    const { data: count, error: countError } = await client.database.rpc(ATTEMPT_FUNCTION, { p_user_id: userId });
    if (countError) throw new Error(countError.message);
    if (typeof count !== "number" || count > ATTEMPTS) return json({ error: "too_many_attempts" }, 429);

    const answer = await officialUserOf(token);
    if (!answer.ok) {
      return json(
        { error: answer.reason === "rejected" ? "official_token_rejected" : "official_unreachable" },
        answer.reason === "rejected" ? 401 : 502,
      );
    }
    const { id, email, displayName } = answer.user;

    const { data: taker, error: takerError } = await client.database.from(TABLE).select("user_id").eq("official_user_id", id).maybeSingle();
    if (takerError) throw new Error(takerError.message);
    if (taker && (taker as { user_id?: string }).user_id !== userId)
      return json({ error: "official_account_taken" }, 409);

    // Written by hand rather than with the SDK's upsert, which the self-host
    // data layer does not carry. The row exists since the attempt was counted;
    // the insert covers an installation where it does not.
    const now = new Date().toISOString();
    const values = {
      official_user_id: id,
      official_email: email,
      official_display_name: displayName.slice(0, MAX_NAME_LEN),
      linked_at: now,
      updated_at: now,
    };
    const changed = await client.database.from(TABLE).update(values).eq("user_id", userId).select(ROW);
    if (changed.error) throw new Error(changed.error.message);
    let rows = (Array.isArray(changed.data) ? changed.data : []) as LinkRow[];
    if (rows.length === 0) {
      const inserted = await client.database.from(TABLE).insert([{ user_id: userId, ...values }]).select(ROW);
      if (inserted.error) throw new Error(inserted.error.message);
      rows = (Array.isArray(inserted.data) ? inserted.data : [inserted.data]) as LinkRow[];
    }
    if (rows.length === 0) throw new Error("binding was not written");
    return json({ linked: true, official: linkOf(rows[0]) });
  } catch (e) {
    const msg = (e as Error).message || "";
    if (/unique|duplicate|conflict|already exists|23505/i.test(msg))
      return json({ error: "official_account_taken" }, 409);
    return json({ error: msg }, 500);
  }
}
