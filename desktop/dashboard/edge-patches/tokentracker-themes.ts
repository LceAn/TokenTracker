import { createClient } from "npm:@insforge/sdk";
import { verifiedUserIdFromJwt } from "./verified-user";
import { parsePack, SHARE_BYTES } from "../src/lib/theme/pack";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}

async function readBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > SHARE_BYTES + 128) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function validId(id: unknown) {
  return typeof id === "number" && Number.isInteger(id) && id > 0 && id <= 2147483647;
}

export default async function (req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "method" }, 405);
  const user = await verifiedUserIdFromJwt(req.headers.get("Authorization"), true);
  const before = new URL(req.url).searchParams.get("before");
  let id = before === null ? null : Number(before);
  let action = "list";
  let pack = null;
  if (req.method === "POST") {
    if (!user) return reply({ error: "unauthorized" }, 401);
    const body = await readBody(req).catch(() => null);
    action = body?.action;
    if (action === "publish") {
      pack = parsePack(body.pack, true);
      if (!pack) return reply({ error: "invalid_pack" }, 400);
      id = null;
    } else if (action === "remove" && validId(body.id)) {
      id = body.id;
    } else return reply({ error: "action" }, 400);
  }
  if (id !== null && !validId(id)) return reply({ error: "cursor" }, 400);

  const baseUrl = Deno.env.get("INSFORGE_BASE_URL");
  const edgeFunctionToken = Deno.env.get("INSFORGE_SERVICE_ROLE_KEY");
  if (!baseUrl || !edgeFunctionToken) return reply({ error: "configuration" }, 503);
  const anonKey = Deno.env.get("INSFORGE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? req.headers.get("apikey") ?? undefined;
  try {
    const client = createClient({ baseUrl, edgeFunctionToken, anonKey,
      ...(anonKey ? { headers: { apikey: anonKey } } : {}) });
    const { data, error } = await client.database.rpc("self_host_themes", {
      p_action: action, p_user: user, p_id: id, p_pack: pack,
    });
    if (error || !data) return reply({ error: "storage" }, 503);
    if (data.error) return reply(data, data.error === "missing" ? 404 : data.error === "limit" ? 429 : 400);
    return reply(data, action === "publish" ? 201 : 200);
  } catch {
    return reply({ error: "storage" }, 503);
  }
}
