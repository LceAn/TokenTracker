import { postWithAuthRefresh } from "./local-api-post";

const PATH = "/functions/tokentracker-official-signin";

/**
 * Sign in to the official cloud through the local server, for the Account
 * page's binding. The password goes to the local server and from there to the
 * official cloud and nowhere else; what comes back is the short-lived access
 * token the official cloud issues, and the account it is for:
 * { token, user: { id, email } }.
 *
 * Rejects with an Error whose message is the server's reason code, such as
 * official_signin_rejected, official_rate_limited, official_unreachable or
 * already_on_official.
 */
export async function signInToOfficial({ email, password }) {
  const res = await postWithAuthRefresh(PATH, { email, password });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok !== true) {
    throw new Error((data && typeof data.error === "string" && data.error) || `HTTP ${res.status}`);
  }
  return data;
}
