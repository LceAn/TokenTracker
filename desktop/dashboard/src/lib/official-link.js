import { isValidJwtShape } from "./auth-token";
import { functionUrlFor } from "./function-url";
import { getInsforgeAnonKey, getInsforgeRemoteUrl } from "./insforge-config";

// This instance's record of which official cloud account the signed-in user
// has bound. The page asks with the user's own session; the server keeps only
// the official account's identity, never a token.
const SLUG = "tokentracker-official-link";

async function call(accessToken, method, body) {
  const root = getInsforgeRemoteUrl().replace(/\/$/, "");
  if (!root) throw Object.assign(new Error("instance_not_configured"), { status: 0 });
  if (!isValidJwtShape(accessToken)) throw Object.assign(new Error("sign_in_required"), { status: 401 });
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
  };
  const anonKey = getInsforgeAnonKey();
  if (anonKey) headers.apikey = anonKey;
  const response = await fetch(new URL(functionUrlFor(root, SLUG)).toString(), {
    method,
    headers,
    cache: "no-store",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  // The function answers with an error code when it refuses; anything else
  // that is not a success has only its status to go by.
  if (!response.ok || !data || typeof data.error === "string") {
    const error = new Error((data && typeof data.error === "string" && data.error) || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

/** { linked, official: { id, email, display_name, linked_at } | null } */
export const getOfficialLink = (accessToken) => call(accessToken, "GET");

/**
 * Bind the official cloud account that `token`, a short-lived access token
 * for the official cloud, belongs to. The server checks it there and keeps
 * only what it learns.
 */
export const bindOfficialAccount = (accessToken, token) => call(accessToken, "POST", { token });

export const unbindOfficialAccount = (accessToken) => call(accessToken, "DELETE");
