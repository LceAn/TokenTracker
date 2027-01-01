// Shared by the two standalone administration tools. Do not follow a
// redirect with an administrator token, provider secret or function body.
const fs = require("node:fs/promises");

function checkedOrigin(input, name = "API", allowPath = false) {
  let target;
  try { target = new URL(input); } catch { throw Error(name + " must be an HTTPS origin"); }
  const local = ["127.0.0.1", "[::1]", "localhost"].includes(target.hostname);
  if ((target.protocol !== "https:" && !(target.protocol === "http:" && local)) ||
      target.username || target.password || target.hostname.includes("*") ||
      (!allowPath && (target.pathname !== "/" || target.search || target.hash)) ||
      /[\\\s]/.test(input)) {
    throw Error(name + " must be an HTTPS origin (local HTTP is allowed on loopback)");
  }
  return target.origin;
}

async function privateFile(file) {
  const handle = await fs.open(file, "r");
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > 128 * 1024) throw Error("Expected a small credential file");
    if (process.platform !== "win32" && (stats.mode & 0o077)) {
      throw Error("Restrict the credential file to its owner (chmod 600)");
    }
    return await handle.readFile("utf8");
  } finally { await handle.close(); }
}

function management(api, key, fetchImpl = fetch) {
  const origin = checkedOrigin(api);
  if (typeof key !== "string" || !key.trim() || /[\r\n]/.test(key)) throw Error("Missing or invalid admin key");
  return async (method, route, body) => {
    if (!route.startsWith("/") || route.startsWith("//")) throw Error("Invalid management route");
    const headers = { Authorization: "Bearer " + key, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response, raw;
    try {
      response = await fetchImpl(origin + "/api" + route, {
        method, headers, redirect:"error", signal:AbortSignal.timeout(60000),
        body:body === undefined ? undefined : JSON.stringify(body),
      });
      raw = await response.text();
    } catch {
      throw Error("Management request failed. Check the API origin, certificate, network and timeout.");
    }
    if (response.status >= 300 && response.status < 400) throw Error("Management redirect refused");
    let json = null;
    try { json = JSON.parse(raw); } catch { /* Callers check status and shape. */ }
    const seconds = name => {
      const n = Number(response.headers?.get(name));
      return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null;
    };
    // Do not include raw responses. Error pages sometimes include submitted data.
    return { status:response.status, json, retryAfter:seconds("retry-after") || seconds("ratelimit-reset") };
  };
}
module.exports = { checkedOrigin, privateFile, management };
