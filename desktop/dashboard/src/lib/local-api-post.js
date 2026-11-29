// POST JSON to a local API route with the local-auth token, fetching the
// token again once if the server no longer accepts the one held. Shared by
// the server settings hook and the official cloud sign-in.
export async function postWithAuthRefresh(path, payload) {
  const { getLocalApiAuthHeaders, clearLocalApiAuthToken } = await import("./local-api-auth");
  let headers = await getLocalApiAuthHeaders();
  const send = () => fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  let res = await send();
  if (res.status === 401) {
    // A restarted CLI (or an instance switch on older builds) invalidates the
    // cached local-auth token. Re-fetch it once instead of failing the call.
    clearLocalApiAuthToken();
    headers = await getLocalApiAuthHeaders();
    res = await send();
  }
  return res;
}
