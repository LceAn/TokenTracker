const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { configureSignin, providerValues, APP_REDIRECT } = require("../../server/self-host/configure-signin.cjs");

const ADMIN_KEY = "ik_" + "a".repeat(40);
const PAGE = "https://dashboard.example.com";
const AUTHORIZERS = {
  github: "https://github.com/login/oauth/authorize",
  google: "https://accounts.google.com/o/oauth2/v2/auth",
  microsoft: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
};
const same = (a, b) => String(a).replace(/\/+$/, "") === String(b).replace(/\/+$/, "");

// The part of InsForge's management API the script talks to, with the same
// routes, status codes and answer shapes as InsForge v2.3.5: bare answers on
// the auth routes, and an error as {error, message, statusCode}.
//   selfBase   the address the instance puts in a sign-in: its API_BASE_URL,
//              which is the address it is reached by unless set otherwise
//   echoBody   an answer that repeats what was sent, as a server log might
//   refuseKey  answer every management route with 401
async function instance(t, { selfBase = "", echoBody = false, refuseKey = false } = {}) {
  const configs = new Map();
  const redirects = { allowedRedirectUrls: [] };
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const url = new URL(req.url, "http://x");
    calls.push({ method: req.method, path: url.pathname, query: url.searchParams, body });
    res.setHeader("Content-Type", "application/json");
    const send = (status, value) => { res.writeHead(status); res.end(JSON.stringify(value)); };
    const fail = (status, error, message) => send(status, { error, message, statusCode: status });
    const base = selfBase || "http://127.0.0.1:" + server.address().port;
    const route = url.pathname.slice("/api/auth".length);
    if (route === "/public-config") return send(200, { oAuthProviders: [...configs.keys()] });
    if (req.headers.authorization !== "Bearer " + ADMIN_KEY || refuseKey) return fail(401, "UNAUTHORIZED", "Invalid API key");
    const config = provider => {
      const { clientSecret, ...rest } = configs.get(provider);
      return rest;
    };
    if (req.method === "GET" && route === "/oauth/configs") {
      return send(200, { data: [...configs.keys()].map(config), count: configs.size });
    }
    if (req.method === "POST" && route === "/oauth/configs") {
      if (echoBody) return fail(500, "INTERNAL_ERROR", "What came in: " + JSON.stringify(body));
      if (configs.has(body.provider)) return fail(409, "AUTH_OAUTH_CONFIG_ALREADY_EXISTS", "OAuth configuration for " + body.provider + " already exists");
      if (!(body.provider in AUTHORIZERS)) return fail(400, "INVALID_INPUT", "provider: Invalid option");
      configs.set(body.provider, { id: "id-" + body.provider, ...body, scopes: [], createdAt: "now", updatedAt: "now" });
      return send(200, config(body.provider));
    }
    const update = /^\/oauth\/([a-z]+)\/config$/.exec(route);
    if (req.method === "PUT" && update) {
      if (echoBody) return fail(500, "INTERNAL_ERROR", "What came in: " + JSON.stringify(body));
      if (!configs.has(update[1])) return fail(404, "AUTH_OAUTH_CONFIG_NOT_FOUND", "OAuth configuration not found");
      configs.set(update[1], { ...configs.get(update[1]), ...body, updatedAt: "now" });
      return send(200, config(update[1]));
    }
    if (route === "/config") {
      if (req.method === "GET") return send(200, { id: "config", disableSignup: false, ...redirects });
      if (req.method === "PUT") {
        if (echoBody) return fail(500, "INTERNAL_ERROR", "What came in: " + JSON.stringify(body));
        Object.assign(redirects, body);
        return send(200, { id: "config", disableSignup: false, ...redirects });
      }
    }
    const start = /^\/oauth\/([a-z]+)$/.exec(route);
    if (req.method === "GET" && start) {
      const provider = start[1];
      if (!configs.has(provider)) return fail(500, "AUTH_OAUTH_CONFIG_ERROR", provider + " OAuth is not properly configured. Please check your oauth configurations.");
      const redirectUri = url.searchParams.get("redirect_uri");
      if (!/^[\w-]{43,128}$/.test(url.searchParams.get("code_challenge") || "")) return fail(400, "INVALID_INPUT", "code_challenge: Code challenge must be base64url encoded");
      const list = redirects.allowedRedirectUrls;
      if (list.length && !list.some(entry => same(entry, redirectUri))) {
        return fail(400, "INVALID_INPUT", redirectUri + " is not in the allowed redirect URLs");
      }
      return send(200, { authUrl: AUTHORIZERS[provider] + "?client_id=" + configs.get(provider).clientId + "&redirect_uri=" + encodeURIComponent(base + "/api/auth/oauth/" + provider + "/callback") + "&state=s" });
    }
    return fail(404, "NOT_FOUND", "Cannot " + req.method + " " + url.pathname);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { api: "http://127.0.0.1:" + server.address().port, admin: ADMIN_KEY, configs, redirects, calls };
}

const GITHUB = { GITHUB_CLIENT_ID: "github-id", GITHUB_CLIENT_SECRET: "github-secret" };
const GOOGLE = { GOOGLE_CLIENT_ID: "google-id", GOOGLE_CLIENT_SECRET: "google-secret" };
const MICROSOFT = { MICROSOFT_CLIENT_ID: "microsoft-id", MICROSOFT_CLIENT_SECRET: "microsoft-secret" };
const CHALLENGE = "c".repeat(43);

const run = (target, options) => {
  const lines = [];
  const outcome = configureSignin({ api: target.api, key: target.admin, challenge: CHALLENGE, log: line => lines.push(line), ...options });
  return outcome.then(value => ({ value, lines }), error => { error.lines = lines; throw error; });
};

test("configure-signin adds the providers given, and updates them on the next run", async t => {
  const target = await instance(t);
  const first = await run(target, { providers: { ...GITHUB, ...GOOGLE } });
  assert.deepEqual(first.value.results, [{ provider: "github", action: "created" }, { provider: "google", action: "created" }]);
  assert.equal(target.configs.get("github").clientId, "github-id");
  assert.equal(target.configs.get("github").clientSecret, "github-secret");
  assert.equal(target.configs.get("github").useSharedKey, false, "an instance of one's own uses its own application, not the platform's shared keys");
  assert.equal(target.configs.has("microsoft"), false);
  assert.deepEqual(first.value.pageOffers, ["github", "google"]);
  assert.ok(first.lines.includes("microsoft: no application given, left as it is"));

  const sentBefore = target.calls.length;
  const second = await run(target, { providers: { ...GITHUB, ...MICROSOFT } });
  assert.deepEqual(second.value.results, [{ provider: "github", action: "updated" }, { provider: "microsoft", action: "created" }]);
  assert.equal(target.configs.size, 3, "a second run must not try to add what is there, which the instance refuses");
  assert.ok(target.configs.has("google"), "a provider the file no longer names is left on the instance");
  // Each client's own key goes to its own provider.
  assert.deepEqual(target.calls.slice(sentBefore).filter(call => call.method !== "GET").map(call => [call.body.provider || call.path.split("/")[4], call.body.clientSecret]),
    [["github", "github-secret"], ["microsoft", "microsoft-secret"]]);
  assert.equal(target.configs.get("microsoft").clientSecret, "microsoft-secret");
  assert.equal(target.configs.get("google").clientSecret, "google-secret");
});

test("configure-signin changes nothing when a provider has only one of its two values", async t => {
  const target = await instance(t);
  await assert.rejects(run(target, { providers: { GITHUB_CLIENT_ID: "github-id", ...GOOGLE } }),
    /GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET go together, and github has only one of them: nothing was changed/);
  await assert.rejects(run(target, { providers: { GOOGLE_CLIENT_SECRET: " " } }), /google has only one of them/);
  assert.ok(target.calls.every(call => call.method === "GET"), "the file is read before anything is sent");
  assert.equal(target.configs.size, 0);
});

test("configure-signin keeps the client secrets and the admin key out of what it says", async t => {
  const target = await instance(t, { echoBody: true });
  await assert.rejects(run(target, { providers: GITHUB }), error => {
    // Even a partial error response could expose credentials.
    assert.match(error.message, /Adding github failed \(HTTP 500\)/);
    assert.doesNotMatch(error.message,/What came in|clientSecret|github-id/);
    assert.ok(!error.message.includes("github-secret"), "the secret is repeated by the instance, and still not said");
    return true;
  });
  const refused = await instance(t, { refuseKey: true });
  await assert.rejects(run(refused, { providers: { ...GITHUB, ...GOOGLE, ...MICROSOFT }, dashboardUrl: PAGE }), /Listing the sign-in providers failed \(HTTP 401\)/);
  assert.ok(refused.calls.every(call => call.method === "GET"), "an admin key the instance refuses is found out before anything is written");

  const target2 = await instance(t);
  const { lines } = await run(target2, { providers: { ...GITHUB, ...GOOGLE, ...MICROSOFT }, dashboardUrl: PAGE });
  const said = lines.join("\n");
  for (const secret of [ADMIN_KEY, "github-secret", "google-secret", "microsoft-secret"]) assert.ok(!said.includes(secret), secret + " is printed");
});

test("configure-signin restricts the addresses a sign-in may return to, and keeps the ones that are there", async t => {
  const target = await instance(t);
  const first = await run(target, { providers: GITHUB, dashboardUrl: PAGE + "/some/path?x=1#y" });
  assert.equal(first.value.redirects.changed, true);
  assert.equal(first.value.redirects.wasOpen, true);
  assert.deepEqual(first.value.redirects.now, [PAGE, APP_REDIRECT, PAGE + "/reset-password", PAGE + "/login"], "the web page returns to its origin, whatever address it was reached by");
  assert.ok(first.lines.some(line => /web and desktop returns: verified/.test(line)));

  target.redirects.allowedRedirectUrls = ["https://other.example.com/login", "https://dashboard.example.com/"];
  const second = await run(target, { dashboardUrl: PAGE });
  assert.deepEqual(second.value.redirects.now, ["https://other.example.com/login", "https://dashboard.example.com/", APP_REDIRECT, PAGE + "/reset-password", PAGE + "/login"]);
  const third = await run(target, { dashboardUrl: PAGE });
  assert.equal(third.value.redirects.changed, false, "both are allowed already: nothing is written");

  // What matters: the page and the app can start a sign-in, and nothing else can return where they do.
  assert.ok(first.value.checks.every(check => check.ok), "both addresses are accepted once they are in the list");
  const foreign = await new Promise((resolve, reject) => {
    http.get(target.api + "/api/auth/oauth/github?redirect_uri=" + encodeURIComponent("https://evil.example/") + "&code_challenge=" + CHALLENGE,
      { headers: { Authorization: "Bearer " + ADMIN_KEY } }, res => { let raw = ""; res.on("data", chunk => { raw += chunk; }); res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(raw) })); }).on("error", reject);
  });
  assert.equal(foreign.status, 400);
  assert.match(foreign.body.message, /is not in the allowed redirect URLs/);
});

test("configure-signin leaves the addresses alone when no web dashboard is named", async t => {
  const target = await instance(t);
  const { value } = await run(target, { providers: GITHUB });
  assert.equal(value.redirects, null);
  assert.deepEqual(value.checks.map(check => [check.provider, check.where, check.ok]), [["github", "desktop app", true]]);
  assert.equal(target.calls.filter(call => call.path === "/api/auth/config").length, 0);
});

test("configure-signin says when the instance sends providers another callback than the one it is reached by", async t => {
  const target = await instance(t, { selfBase: "https://api.internal.example" });
  const { value, lines } = await run(target, { providers: GITHUB });
  assert.equal(value.checks[0].callback, "https://api.internal.example/api/auth/oauth/github/callback");
  assert.ok(lines.some(line => /callback differs/.test(line)));
  assert.equal(value.checks[0].ok,false);
});

test("configure-signin only reports when there is nothing to change, and fails when a sign-in does not start", async t => {
  const target = await instance(t);
  target.configs.set("github", { id: "id-github", provider: "github", clientId: "github-id", clientSecret: "github-secret", useSharedKey: false });
  target.redirects.allowedRedirectUrls = ["https://other.example.com/"];
  const { value, lines } = await run(target, {});
  assert.deepEqual(value.results, []);
  assert.equal(value.redirects, null);
  assert.deepEqual(value.checks.map(check => [check.where, check.ok, check.status]), [["desktop app", false, 400]]);
  assert.ok(lines.some(line => /tokentracker:\/\/auth\/callback is not among the addresses it may return to/.test(line)));
  assert.ok(target.calls.every(call => call.method === "GET"), "a report writes nothing");
});

test("providerValues reads the six names InsForge uses out of its .env, and passes over every other line", () => {
  const text = [
    "\uFEFF# InsForge settings",
    "API_BASE_URL=https://api.example.com",
    "ROOT_ADMIN_PASSWORD=not-read",
    "GOOGLE_CLIENT_ID=",
    "GOOGLE_CLIENT_SECRET=",
    "  GITHUB_CLIENT_ID = \"github-id\"  ",
    "export GITHUB_CLIENT_SECRET='gh-secret=with=equals'",
    "MICROSOFT_CLIENT_ID=microsoft-id",
    "MICROSOFT_CLIENT_SECRET=microsoft-secret",
    "-----BEGIN PUBLIC KEY-----",
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQ8A",
    "a line without an equals sign",
    "",
  ].join("\r\n");
  assert.deepEqual(providerValues(text), {
    GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
    GITHUB_CLIENT_ID: "github-id", GITHUB_CLIENT_SECRET: "gh-secret=with=equals",
    MICROSOFT_CLIENT_ID: "microsoft-id", MICROSOFT_CLIENT_SECRET: "microsoft-secret",
  });
  assert.deepEqual(providerValues(""), {});
});

test("offline plans, read-only checks and password policy changes do not register an application", async t => {
  const target=await instance(t);
  const plan=await run(target,{providers:MICROSOFT, dashboardUrl:PAGE, plan:true});
  assert.equal(target.calls.length,0);
  assert.ok(plan.lines.some(l=>l.includes("/microsoft/callback")));
  const check=await run(target,{dashboardUrl:PAGE,minimum:15,checkOnly:true});
  assert.equal(check.value.redirects.ready,false);
  assert.ok(target.calls.every(call=>call.method==="GET"));
  const apply=await run(target,{dashboardUrl:PAGE,minimum:15});
  assert.equal(apply.value.redirects.minimum,15);
  assert.equal(target.configs.size,0);
  const repeat=await run(target,{dashboardUrl:PAGE,minimum:12});
  assert.equal(repeat.value.redirects.changed,false);
  assert.equal(repeat.value.redirects.minimum,15);
  assert.equal(target.calls.filter(c=>c.method==="PUT").length,1);
});
test("provider configuration checks the management origin and refuses arbitrary redirect destinations", async t => {
  const target=await instance(t);
  for (const api of ["http://dashboard.example.com","https://user@dashboard.example.com","https://api.example.com/path"]) {
    await assert.rejects(run(target,{api,dashboardUrl:PAGE,providers:GITHUB}),/HTTPS/);
  }
  assert.equal(target.calls.length,0);
  target.redirects.allowedRedirectUrls=["*"];
  await assert.rejects(run(target,{dashboardUrl:PAGE,providers:GITHUB}),/wildcard/);
  assert.ok(target.calls.every(c=>c.method==="GET"));
  assert.throws(()=>providerValues("GOOGLE_CLIENT_ID=one\nGOOGLE_CLIENT_ID=two"),/Duplicate/);
});
