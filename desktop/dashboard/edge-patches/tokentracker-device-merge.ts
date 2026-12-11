// InsForge Edge: fold one device record of the signed-in account into another.
// A machine that signed in twice, or a history brought over from another
// server, is listed twice and counted twice; cloud_merge_device_usage weighs
// the two and keeps the usage once. With preview=true the answer only says
// what the merge would do.
//
// Auth: HS256 JWT_SECRET signature verification (the same check as
// tokentracker-device-usage-reset). InsForge does NOT validate JWTs at the
// gateway, so the signature is verified here before anything is touched, and
// the SQL looks both records up under the user the token names: no account
// reaches the records of another.
import { createClient } from "npm:@insforge/sdk";
import { billingUserId } from "./cloud/auth.ts";
import { cloudEnvironment } from "./cloud/access.ts";
import { BillingError, object, uuid } from "./cloud/contracts.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
  "Cache-Control": "no-store",
};

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: cors });
}

function identifier(value: unknown): string {
  try { return uuid(value).toLowerCase(); }
  catch { throw new BillingError("cloud_device_merge_invalid_request", 400); }
}

function invalid(): never {
  throw new Error("Invalid device merge response");
}

const COUNTS = ["source_rows", "source_tokens", "target_tokens", "duplicate_rows", "duplicate_tokens",
  "added_rows", "added_tokens"] as const;

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ ok: false, code: "method_not_allowed", status: 405 }, 405);
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 4096) {
      return json({ ok: false, code: "cloud_device_merge_invalid_request", status: 413 }, 413);
    }
    let body: Record<string, unknown>;
    try { body = object(JSON.parse(raw)); }
    catch { throw new BillingError("cloud_device_merge_invalid_request", 400); }
    const sourceId = identifier(body.source_device_id);
    const targetId = identifier(body.target_device_id);
    if (sourceId === targetId) throw new BillingError("cloud_device_merge_invalid_request", 400);
    if (body.preview !== undefined && typeof body.preview !== "boolean") {
      throw new BillingError("cloud_device_merge_invalid_request", 400);
    }
    const preview = body.preview === true;
    const userId = await billingUserId(req.headers.get("Authorization"), {
      jwtSecret: Deno.env.get("JWT_SECRET"), jwtPublicKey: Deno.env.get("JWT_PUBLIC_KEY"),
    });
    const baseUrl = Deno.env.get("INSFORGE_BASE_URL");
    const serviceRoleKey = Deno.env.get("INSFORGE_SERVICE_ROLE_KEY");
    if (!baseUrl || !serviceRoleKey) throw new Error("Cloud device merge configuration unavailable");
    const client = createClient({ baseUrl, edgeFunctionToken: serviceRoleKey,
      anonKey: Deno.env.get("INSFORGE_ANON_KEY") ?? Deno.env.get("ANON_KEY"), isServerMode: true });
    const { data, error } = await client.database.rpc("cloud_merge_device_usage", {
      p_user_id: userId, p_source_device_id: sourceId, p_target_device_id: targetId,
      p_preview: preview, p_environment: cloudEnvironment(),
    });
    if (error || !data || typeof data !== "object" || typeof data.ok !== "boolean") {
      throw new Error("Cloud device merge RPC unavailable");
    }
    if (!data.ok) {
      const status = Number.isInteger(data.status) && data.status >= 400 && data.status < 600 ? data.status : 503;
      return json(data, status);
    }
    if (data.source_device_id !== sourceId || data.target_device_id !== targetId || data.preview !== preview) invalid();
    for (const key of COUNTS) {
      if (!Number.isSafeInteger(data[key]) || data[key] < 0) invalid();
    }
    return json(data);
  } catch (error) {
    const code = error instanceof BillingError ? error.code : "cloud_device_merge_unavailable";
    const status = error instanceof BillingError ? error.status : 503;
    return json({ ok: false, code, status }, status);
  }
}
