/**
 * The switch that takes a user off this instance's board, and what the board
 * shows of them.
 *
 * build-functions.cjs puts upstream's function in front of this, whole, with
 * its handler under another name. That handler still reads and saves all it
 * always kept — whether a user is on the board, whether they go without a
 * name, the name, the GitHub link and whether to show it — and every request
 * is passed to it first, so one it refuses is refused as it always was. What
 * is here goes around that, and is two things.
 *
 * The first is how a missing row reads. On the official cloud a profile is
 * public by choice: a user without a row has not chosen it, and upstream
 * reads them as off. On a private instance the board is public by default and
 * the row appears when a user leaves it (step 17), so a user without a row is
 * on it.
 *
 * The second is what a user wears of their achievements (step 21): the badge
 * worn as a title beside their name, and up to six chosen to be shown first
 * on their profile. Both are saved for the signed-in user alone — the token
 * is verified here by the same function that verifies it upstream — and
 * whether a badge may be worn is the database's decision, not this
 * handler's: the two are a badge the user holds, and the database refuses
 * any other and writes nothing. An instance that has not run the step
 * answers without the two and saves nothing of them: said so, with a code,
 * when they are asked for.
 */
import { BADGE_MAX_AGE_SECONDS, wornBadges, wornOf } from "self-host-leaderboard-shared";
import type { WornBadges } from "self-host-leaderboard-shared";

type Client = ReturnType<typeof createClient>;

// What a save may be refused for, in a word a dashboard can read.
type Refusal = "unsupported" | "badge_not_held" | "showcase_not_held" | "failed";

/**
 * The signed-in user, and a client that acts for the server on their behalf.
 * Upstream's handler finds the same two in its first lines, by these steps;
 * they are repeated here for the part that is this fork's. Returns the
 * response to give where there is none.
 */
async function callerOf(req: Request): Promise<{ userId: string; client: Client } | Response> {
  const auth = req.headers.get("Authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
  if (!token) return json({ error: "Unauthorized" }, 401);
  const userId = await verifiedUserIdFromJwt(token);
  if (!userId) return json({ error: "Unauthorized" }, 401);
  const serviceRoleKey = Deno.env.get("INSFORGE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) return json({ error: "server misconfigured" }, 500);
  const incomingApiKey =
    req.headers.get("apikey") ?? req.headers.get("Apikey") ?? req.headers.get("x-api-key") ?? undefined;
  const anonKey =
    Deno.env.get("INSFORGE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? incomingApiKey ?? undefined;
  const client = createClient({
    baseUrl: Deno.env.get("INSFORGE_BASE_URL")!,
    edgeFunctionToken: serviceRoleKey,
    anonKey,
    ...(anonKey ? { headers: { apikey: anonKey } } : {}),
  });
  return { userId, client };
}

/**
 * Whether the signed-in user is on the board, as this instance counts it. A
 * row says on or off; no row — or a row that could not be read — is on, as
 * everybody is on the board until they leave it.
 */
async function onTheBoard(client: Client, userId: string): Promise<boolean> {
  let data: unknown;
  try {
    ({ data } = await client.database
      .from("tokentracker_user_settings")
      .select("leaderboard_public")
      .eq("user_id", userId)
      .maybeSingle());
  } catch { /* not read: on, as a user without a row is */ }
  return data && typeof data === "object" ? Boolean((data as { leaderboard_public?: unknown }).leaderboard_public) : true;
}

function refused(code: Refusal, error: string): Response {
  return json({ error, code }, code === "failed" ? 500 : 400);
}

/** Saves both as given, and answers what is worn after — or why it was not. */
async function saveWorn(client: Client, userId: string, next: { badge_title: string | null; showcase: string[] }): Promise<WornBadges | Response> {
  let data: unknown;
  let error: { code?: unknown; message?: unknown } | undefined;
  let failed = false;
  try {
    ({ data, error } = await client.database.rpc("self_host_badge_profile_save", {
      p_user_id: userId,
      p_badge_title: next.badge_title,
      p_showcase: next.showcase,
    }) as { data?: unknown; error?: { code?: unknown; message?: unknown } });
  } catch (reason) { failed = true; error = reason as { code?: unknown; message?: unknown }; }
  if (!failed && !error && data && typeof data === "object") return wornOf(data);
  const code = String(error?.code ?? "");
  const message = String(error?.message || "");
  // The step that keeps them is not there: the database has no such function.
  if (code === "PGRST202" || code === "42883") {
    return refused("unsupported", "This instance does not keep a title or a showcase");
  }
  // The database's own word for a request that named a badge the user does not hold.
  if (code === "22023") {
    return refused(message.startsWith("badge_title") ? "badge_not_held" : "showcase_not_held", message);
  }
  return refused("failed", "Failed to save the title and the showcase");
}

/**
 * Saves what the request asks to change of what the user wears, with the
 * other kept as it is. The shape of the ask is judged here — an id, or null,
 * for the title and a list of ids for the showcase — and whether each is a
 * badge the user holds is the database's.
 */
async function changeWorn(client: Client, userId: string, asked: { badge_title?: unknown; showcase?: unknown }): Promise<WornBadges | Response> {
  const current = await wornBadges(client, userId);
  if (!current) return refused("unsupported", "This instance does not keep a title or a showcase");
  // The badges are made current first, as a board or a badge view does before
  // it reads them: a badge earned since anybody asked is held all the same.
  // Against what is kept when that cannot be done.
  try {
    await client.database.rpc("self_host_badges_refresh", { p_max_age_s: BADGE_MAX_AGE_SECONDS });
  } catch { /* saved against what is kept */ }
  let badge_title = current.badge_title?.id ?? null;
  if (asked.badge_title !== undefined) {
    const value = asked.badge_title;
    if (value === null || value === "") badge_title = null;
    else if (typeof value === "string" && value.trim()) badge_title = value.trim();
    else return refused("badge_not_held", "A title is a badge its user holds, or none");
  }
  let showcase = current.showcase.map((badge) => badge.id);
  if (asked.showcase !== undefined) {
    if (!Array.isArray(asked.showcase) || asked.showcase.some((id) => typeof id !== "string")) {
      return refused("showcase_not_held", "The showcase is a list of badges its user holds");
    }
    showcase = [...new Set(asked.showcase as string[])];
  }
  return saveWorn(client, userId, { badge_title, showcase });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "GET" && req.method !== "POST") return upstreamHandler(req);

  // A POST is read before it is passed on: whether it asks anything of the
  // part that is this fork's is remembered, and the request itself goes to
  // upstream's handler whole, so that what it keeps is saved as it always
  // was, and one it refuses — a link that is not a GitHub page, a caller not
  // signed in — is refused before anything is worn.
  const asked = req.method === "POST"
    ? ((await req.clone().json().catch(() => ({}))) as { badge_title?: unknown; showcase?: unknown })
    : {};
  const wears = asked.badge_title !== undefined || asked.showcase !== undefined;

  const response = await upstreamHandler(req);
  if (response.status !== 200) return response;
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;

  if (req.method === "GET") {
    const data = (await response.json()) as Record<string, unknown>;
    // Upstream's answer names no hour for a row it did not find. On this
    // instance that user is on the board.
    if (data.updated_at == null) data.enabled = await onTheBoard(caller.client, caller.userId);
    const worn = await wornBadges(caller.client, caller.userId);
    return json(worn ? { ...data, ...worn } : data);
  }

  if (!wears) return response;
  const worn = await changeWorn(caller.client, caller.userId, asked);
  return worn instanceof Response ? worn : json({ ...((await response.json()) as Record<string, unknown>), ...worn });
}
