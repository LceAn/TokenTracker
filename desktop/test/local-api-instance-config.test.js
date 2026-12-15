"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");
const { test, beforeEach, afterEach } = require("node:test");

let tmpHome;
let prevHome;
let prevUserProfile;

beforeEach(() => {
  tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "tt-instance-config-home-"));
  prevHome = process.env.HOME;
  prevUserProfile = process.env.USERPROFILE;
  process.env.HOME = tmpHome;
  process.env.USERPROFILE = tmpHome;
});

afterEach(() => {
  if (prevHome === undefined) delete process.env.HOME;
  else process.env.HOME = prevHome;
  if (prevUserProfile === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = prevUserProfile;
  try {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

function freshHandler(queuePath) {
  delete require.cache[require.resolve("../src/lib/local-api")];
  const { createLocalApiHandler } = require("../src/lib/local-api");
  return createLocalApiHandler({ queuePath });
}

function makeReq({ method = "GET", urlObj, headers = {}, body } = {}) {
  const base = Readable.from(body != null ? [Buffer.from(body)] : []);
  base.method = method;
  base.url = urlObj.pathname + urlObj.search;
  base.headers = { host: "localhost", ...headers };
  return base;
}

function makeRes() {
  const chunks = [];
  const headers = {};
  return {
    statusCode: 200,
    _headers: headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    writeHead(status, hdrs) {
      this.statusCode = status;
      if (hdrs) for (const [k, v] of Object.entries(hdrs)) headers[k.toLowerCase()] = v;
    },
    end(body) {
      if (body) chunks.push(body);
    },
    body() {
      return chunks.join("");
    },
    json() {
      return JSON.parse(chunks.join(""));
    },
  };
}

async function call(handler, opts) {
  const urlObj = new URL(`http://localhost${opts.endpoint}`);
  const req = makeReq({ ...opts, urlObj });
  const res = makeRes();
  const handled = await handler(req, res, urlObj);
  assert.ok(handled, `endpoint must be handled: ${opts.endpoint}`);
  return res;
}

async function authToken(handler) {
  const authRes = await call(handler, { endpoint: "/api/local-auth" });
  return authRes.json().token;
}

function configPath() {
  return path.join(tmpHome, ".tokentracker", "tracker", "config.json");
}

function setupQueue() {
  const queuePath = path.join(tmpHome, ".tokentracker", "tracker", "queue.jsonl");
  fs.mkdirSync(path.dirname(queuePath), { recursive: true });
  fs.writeFileSync(queuePath, "");
  fs.writeFileSync(configPath(), JSON.stringify({ machineId: "machine-abcdef12", telemetry: true }));
  return queuePath;
}

const SELF_HOSTED_URL = "https://insforge.self.example.com";
const ANON_KEY = `anon_${"a".repeat(40)}`;

test("GET instance-config reports the official cloud by default", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const res = await call(handler, { endpoint: "/functions/tokentracker-instance-config" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.custom, false);
  assert.equal(body.baseUrl, body.officialUrl);
  assert.equal(body.configurationError, null);
  assert.ok(body.anonKeySet === true || body.anonKeySet === false);
});

test("POST instance-config requires local auth", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const denied = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY }),
  });
  assert.equal(denied.statusCode, 401);
});

test("POST instance-config rejects bad URLs and missing or unsafe keys", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const post = (payload) =>
    call(handler, {
      method: "POST",
      endpoint: "/functions/tokentracker-instance-config",
      headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
      body: JSON.stringify(payload),
    });

  const badUrl = await post({ baseUrl: "ftp://example.com", anonKey: ANON_KEY });
  assert.equal(badUrl.statusCode, 400);
  assert.equal(badUrl.json().error, "invalid_instance_url");

  const credentialsInUrl = await post({ baseUrl: "https://user:pass@example.com", anonKey: ANON_KEY });
  assert.equal(credentialsInUrl.statusCode, 400);
  assert.equal(credentialsInUrl.json().error, "invalid_instance_url");

  const missingKey = await post({ baseUrl: SELF_HOSTED_URL });
  assert.equal(missingKey.statusCode, 400);
  assert.equal(missingKey.json().error, "instance_anon_key_required");

  const officialKey = await post({
    baseUrl: SELF_HOSTED_URL,
    anonKey: require("../src/lib/runtime-config").DEFAULT_ANON_KEY,
  });
  assert.equal(officialKey.statusCode, 400);
  assert.equal(officialKey.json().error, "invalid_instance_anon_key");

  const adminKey = await post({ baseUrl: SELF_HOSTED_URL, anonKey: "ik_full_access_key" });
  assert.equal(adminKey.statusCode, 400);
  assert.equal(adminKey.json().error, "invalid_instance_anon_key");
});

test("POST instance-config persists a self-hosted instance and GET reflects it", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);

  const saved = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY }),
  });
  assert.equal(saved.statusCode, 200);
  const body = saved.json();
  assert.equal(body.ok, true);
  assert.equal(body.custom, true);
  assert.equal(body.baseUrl, SELF_HOSTED_URL);
  assert.equal(body.dashboardUrl, SELF_HOSTED_URL);

  const persisted = JSON.parse(fs.readFileSync(configPath(), "utf-8"));
  assert.equal(persisted.baseUrl, SELF_HOSTED_URL);
  assert.equal(persisted.anonKey, ANON_KEY);
  assert.equal(persisted.machineId, "machine-abcdef12");

  const after = await call(handler, { endpoint: "/functions/tokentracker-instance-config" });
  assert.equal(after.json().custom, true);
  assert.equal(after.json().baseUrl, SELF_HOSTED_URL);
});

test("POST instance-config accepts plain-http loopback deployments", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const saved = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: "http://127.0.0.1:8787", anonKey: ANON_KEY }),
  });
  assert.equal(saved.statusCode, 200);
  assert.equal(saved.json().baseUrl, "http://127.0.0.1:8787");
});

test("POST instance-config restores the official cloud by persisting the official selection", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const post = (payload) =>
    call(handler, {
      method: "POST",
      endpoint: "/functions/tokentracker-instance-config",
      headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
      body: JSON.stringify(payload),
    });

  await post({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY });

  const restored = await post({
    baseUrl: "https://srctyff5.us-east.insforge.app",
  });
  assert.equal(restored.statusCode, 200);
  assert.equal(restored.json().ok, true);
  assert.equal(restored.json().custom, false);

  // The official selection is persisted explicitly (not merely un-set), so a
  // custom TOKENTRACKER_INSFORGE_BASE_URL in the environment cannot quietly
  // become active again after the UI reports a successful restore.
  const persisted = JSON.parse(fs.readFileSync(configPath(), "utf-8"));
  assert.equal(persisted.baseUrl, "https://srctyff5.us-east.insforge.app");
  assert.equal(typeof persisted.anonKey, "string");
  assert.ok(persisted.anonKey.length > 0);
  assert.equal("dashboardUrl" in persisted, false);
});

test("restoring the official cloud overrides a custom environment base URL", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  process.env.TOKENTRACKER_INSFORGE_BASE_URL = SELF_HOSTED_URL;
  try {
    const restored = await call(handler, {
      method: "POST",
      endpoint: "/functions/tokentracker-instance-config",
      headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
      body: JSON.stringify({ baseUrl: "https://srctyff5.us-east.insforge.app" }),
    });
    assert.equal(restored.statusCode, 200);
    assert.equal(restored.json().custom, false);
    assert.equal(restored.json().baseUrl, "https://srctyff5.us-east.insforge.app");
  } finally {
    delete process.env.TOKENTRACKER_INSFORGE_BASE_URL;
  }
});

test("the Cloudflare endpoint is official and switching never carries the old device identity", async () => {
  const queue = setupQueue();
  const handler = freshHandler(queue);
  const token = await authToken(handler);
  const { CLOUDFLARE_API_URL } = require("../src/lib/runtime-config");
  fs.writeFileSync(configPath(), JSON.stringify({
    baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY, machineId: "machine-abcdef12",
    deviceTokenBaseUrl: SELF_HOSTED_URL, deviceToken: "fixture-only", user_id: "fixture",
  }));
  const res = await call(handler, {
    method: "POST", endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: CLOUDFLARE_API_URL }),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().custom, false);
  assert.equal(res.json().officialUrl, CLOUDFLARE_API_URL);
  const persisted = JSON.parse(fs.readFileSync(configPath(), "utf8"));
  assert.equal(persisted.baseUrl, CLOUDFLARE_API_URL);
  assert.equal(persisted.machineId, "machine-abcdef12");
  assert.equal(persisted.deviceToken, undefined);
  assert.equal(persisted.user_id, undefined);
});

test("a server switch never replaces malformed config with a partial configuration", async () => {
  const queue = setupQueue();
  const handler = freshHandler(queue);
  const token = await authToken(handler);
  const damaged = '{"machineId":"fixture",';
  fs.writeFileSync(configPath(), damaged);
  const res = await call(handler, {
    method: "POST", endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY }),
  });
  assert.ok(res.statusCode >= 400);
  assert.equal(fs.readFileSync(configPath(), "utf8"), damaged);
});

test("instance settings remain repairable after saving if runtime cleanup is interrupted", async t => {
  const queue = setupQueue();
  const handler = freshHandler(queue);
  const token = await authToken(handler);
  const endpoint = "/functions/tokentracker-instance-config";
  const post = (baseUrl) => call(handler, {
    method: "POST", endpoint,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl, anonKey: ANON_KEY }),
  });
  const write = fs.writeFileSync;
  const denied = t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (path.basename(String(file)) === "runtime-instance.json") {
      throw Object.assign(new Error("fixture: interrupted marker write"), { code: "EACCES" });
    }
    return write(file, ...args);
  });
  const interrupted = await post(SELF_HOSTED_URL);
  assert.equal(interrupted.statusCode, 503);
  assert.equal(interrupted.json().error, "instance_cleanup_failed");
  assert.equal(interrupted.json().baseUrl, SELF_HOSTED_URL);
  assert.ok(!JSON.stringify(interrupted.json()).includes(ANON_KEY));
  assert.ok(await authToken(handler));
  const current = await call(handler, { endpoint });
  assert.equal(current.statusCode, 200);
  assert.equal(current.json().configurationError, "instance_cleanup_failed");
  assert.equal(current.json().baseUrl, SELF_HOSTED_URL);
  denied.mock.restore();
  const retry = await post(SELF_HOSTED_URL);
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.json().configurationError, null);
});

test("the instance URL must be a string", async () => {
  const handler = freshHandler(setupQueue());
  const token = await authToken(handler);
  const result = await call(handler, {
    method: "POST", endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: [SELF_HOSTED_URL], anonKey: ANON_KEY }),
  });
  assert.equal(result.statusCode, 400);
  assert.equal(result.json().error, "invalid_instance_url");
});


test("POST instance-test requires auth and a valid URL", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);

  const denied = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-test",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ baseUrl: SELF_HOSTED_URL }),
  });
  assert.equal(denied.statusCode, 401);

  const token = await authToken(handler);
  const bad = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-test",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ baseUrl: "not-a-url" }),
  });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().error, "invalid_instance_url");
});

test("POST instance-test reports reachability without insisting on a 2xx", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);

  // Probe outcomes are stubbed: CI must not depend on the public cloud being
  // reachable. A 404 still proves the address is routable (the official
  // cloud's root answers 404), and a rejected fetch models DNS failure.
  const realFetch = global.fetch;
  t.after(() => { global.fetch = realFetch; });
  global.fetch = async (target) => {
    if (String(target) === "https://srctyff5.us-east.insforge.app") {
      return { ok: false, status: 404 };
    }
    throw new Error("getaddrinfo ENOTFOUND instance.unreachable.invalid");
  };

  const probe = (baseUrl) =>
    call(handler, {
      method: "POST",
      endpoint: "/functions/tokentracker-instance-test",
      headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
      body: JSON.stringify({ baseUrl }),
    });

  const reachable = await probe("https://srctyff5.us-east.insforge.app");
  assert.equal(reachable.statusCode, 200);
  const body = reachable.json();
  assert.equal(body.ok, true);
  assert.equal(body.reachable, true);
  assert.equal(body.status, 404);

    const unreachable = await probe("https://instance.unreachable.invalid");
    assert.equal(unreachable.statusCode, 200);
    const down = unreachable.json();
    assert.equal(down.ok, true);
    assert.equal(down.reachable, false);
    assert.equal(typeof down.error, "string");
  });

test("the official cloud counts as official on both of its addresses", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const { DEFAULT_BASE_URL, CLOUDFLARE_API_URL } = require("../src/lib/runtime-config");
  // Sessions on the original address migrate to the Cloudflare one, so that
  // is the address the runtime reports while a user is on the official cloud.
  // It used to be reported as "custom", which labelled the official cloud as
  // a self-hosted server in Settings.
  process.env.TOKENTRACKER_SESSION_MIGRATION = "1";
  try {
    const res = await call(handler, { endpoint: "/functions/tokentracker-instance-config" });
    const body = res.json();
    assert.equal(body.baseUrl, CLOUDFLARE_API_URL);
    assert.equal(body.official, true);
    assert.equal(body.custom, false);
    // The official address offered to the page is the one in use (upstream
    // v1.5.56), so choosing the official cloud again changes nothing.
    assert.equal(body.officialUrl, CLOUDFLARE_API_URL);
    assert.equal(body.preset, null);
  } finally {
    delete process.env.TOKENTRACKER_SESSION_MIGRATION;
  }
});

test("choosing the fork's hosted instance writes its address, key and dashboard, and keeps the key out of GETs", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const { HOSTED_INSTANCES } = require("../src/lib/hosted-instances");
  const hosted = HOSTED_INSTANCES[0];

  // Whatever the page sends next to the preset's name is ignored.
  const saved = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ preset: hosted.id, baseUrl: "https://ignored.example.com", anonKey: "not-a-key" }),
  });
  assert.equal(saved.statusCode, 200);
  const body = saved.json();
  assert.equal(body.ok, true);
  assert.equal(body.preset, hosted.id);
  assert.equal(body.custom, true);
  assert.equal(body.official, false);
  assert.equal(body.baseUrl, hosted.baseUrl);
  assert.equal(body.dashboardUrl, hosted.dashboardUrl);

  const persisted = JSON.parse(fs.readFileSync(configPath(), "utf-8"));
  assert.equal(persisted.baseUrl, hosted.baseUrl);
  assert.equal(persisted.anonKey, hosted.anonKey);
  assert.equal(persisted.dashboardUrl, hosted.dashboardUrl);
  assert.equal(persisted.machineId, "machine-abcdef12");

  const read = await call(handler, { endpoint: "/functions/tokentracker-instance-config" });
  assert.ok(!read.body().includes(hosted.anonKey), "the key is never handed back to the page");
  const after = read.json();
  assert.equal(after.preset, hosted.id);
  assert.deepEqual(after.presets, [
    { id: hosted.id, baseUrl: hosted.baseUrl, dashboardUrl: hosted.dashboardUrl },
  ]);
});

test("a custom instance may serve its dashboard on another host", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const post = (payload) =>
    call(handler, {
      method: "POST",
      endpoint: "/functions/tokentracker-instance-config",
      headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
      body: JSON.stringify(payload),
    });

  const separate = await post({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY, dashboardUrl: "https://dash.self.example.com/" });
  assert.equal(separate.statusCode, 200);
  assert.equal(separate.json().dashboardUrl, "https://dash.self.example.com");
  assert.equal(JSON.parse(fs.readFileSync(configPath(), "utf-8")).dashboardUrl, "https://dash.self.example.com");

  const insecure = await post({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY, dashboardUrl: "http://dash.self.example.com" });
  assert.equal(insecure.statusCode, 400);
  assert.equal(insecure.json().error, "invalid_dashboard_url");

  // Left out, the dashboard is assumed to live where the API does, as before.
  const same = await post({ baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY });
  assert.equal(same.statusCode, 200);
  assert.equal(same.json().dashboardUrl, SELF_HOSTED_URL);
});

test("an unknown preset is refused and nothing is written", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const res = await call(handler, {
    method: "POST",
    endpoint: "/functions/tokentracker-instance-config",
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify({ preset: "nobody" }),
  });
  assert.equal(res.statusCode, 400);
  assert.equal(res.json().error, "unknown_instance_preset");
  assert.equal(JSON.parse(fs.readFileSync(configPath(), "utf-8")).baseUrl, undefined);
});

// --- account on the instance being switched to ---

const SIGNUP = "/functions/tokentracker-instance-signup";

// Stands in for the instance being switched to. `reply` decides the answer.
function stubTarget(t, reply) {
  const realFetch = global.fetch;
  const calls = [];
  t.after(() => { global.fetch = realFetch; });
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return reply(url, init);
  };
  return calls;
}

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const SESSION_TOKEN = "eyJ-signup-session-token";

async function signup(handler, token, payload) {
  return call(handler, {
    method: "POST",
    endpoint: SIGNUP,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify(payload),
  });
}

const FIELDS = { email: "a@example.com", password: "password-123" };
const SELF_HOSTED = { baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY };

test("POST instance-signup requires local auth and refuses other methods", async () => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const denied = await call(handler, {
    method: "POST",
    endpoint: SIGNUP,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...SELF_HOSTED, ...FIELDS }),
  });
  assert.equal(denied.statusCode, 401);

  const token = await authToken(handler);
  const wrongMethod = await call(handler, { endpoint: SIGNUP, headers: { "x-tokentracker-local-auth": token } });
  assert.equal(wrongMethod.statusCode, 405);
});

test("POST instance-signup validates the target like a save and never signs up on the official cloud", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const calls = stubTarget(t, () => { throw new Error("the instance must not be contacted"); });
  const { DEFAULT_ANON_KEY, DEFAULT_BASE_URL, CLOUDFLARE_API_URL } = require("../src/lib/runtime-config");

  const refused = [
    [{ preset: "nobody" }, "unknown_instance_preset"],
    [{ baseUrl: "ftp://example.com", anonKey: ANON_KEY }, "invalid_instance_url"],
    [{ baseUrl: SELF_HOSTED_URL }, "instance_anon_key_required"],
    [{ baseUrl: SELF_HOSTED_URL, anonKey: "ik_full_access_key" }, "invalid_instance_anon_key"],
    [{ baseUrl: SELF_HOSTED_URL, anonKey: DEFAULT_ANON_KEY }, "invalid_instance_anon_key"],
    // The official cloud, on either of its addresses and with or without a key.
    [{ baseUrl: DEFAULT_BASE_URL }, "unsupported_signup_target"],
    [{ baseUrl: `${DEFAULT_BASE_URL}/`, anonKey: DEFAULT_ANON_KEY }, "unsupported_signup_target"],
    [{ baseUrl: CLOUDFLARE_API_URL, anonKey: ANON_KEY }, "unsupported_signup_target"],
  ];
  for (const [target, error] of refused) {
    const res = await signup(handler, token, { ...target, ...FIELDS });
    assert.equal(res.statusCode, 400, JSON.stringify(target));
    assert.equal(res.json().error, error, JSON.stringify(target));
  }
  assert.equal(calls.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(configPath(), "utf8")).baseUrl, undefined);
});

test("POST instance-signup checks the fields before it contacts the instance", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const calls = stubTarget(t, () => jsonResponse(200, { user: { id: "u" } }));

  const badEmail = await signup(handler, token, { ...SELF_HOSTED, email: "not-an-email", password: "password-123" });
  assert.equal(badEmail.statusCode, 400);
  assert.equal(badEmail.json().error, "invalid_signup_email");

  const shortPassword = await signup(handler, token, { ...SELF_HOSTED, email: "a@example.com", password: "abc123" });
  assert.equal(shortPassword.statusCode, 400);
  assert.equal(shortPassword.json().error, "invalid_signup_password");

  const oversized = await signup(handler, token, { ...SELF_HOSTED, email: "a@example.com", password: "p".repeat(300) });
  assert.equal(oversized.statusCode, 400);
  assert.equal(oversized.json().error, "invalid_signup_password");

  const malformed = await call(handler, {
    method: "POST", endpoint: SIGNUP,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token }, body: "{not json",
  });
  assert.equal(malformed.statusCode, 400);

  assert.equal(calls.length, 0);
});

test("POST instance-signup opens the account on a hosted instance by name and returns no session", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const { HOSTED_INSTANCES } = require("../src/lib/hosted-instances");
  const hosted = HOSTED_INSTANCES[0];
  const calls = stubTarget(t, () => jsonResponse(200, {
    user: { id: "new-user", email: "a@example.com" },
    accessToken: SESSION_TOKEN,
    refreshToken: "refresh-token",
    csrfToken: "csrf-token",
    requireEmailVerification: false,
  }));

  const res = await signup(handler, token, {
    preset: hosted.id, email: " a@example.com ", password: "password-123", name: " Ada ",
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true, verification: false });
  // The session the instance issued is not the client's to hand around: the
  // user signs in through the ordinary dialog after the switch.
  assert.ok(!res.body().includes(SESSION_TOKEN));
  assert.ok(!res.body().includes("password-123"));
  assert.ok(!res.body().includes(hosted.anonKey));

  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url, `${hosted.baseUrl}/api/auth/users`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Authorization, `Bearer ${hosted.anonKey}`);
  assert.equal(init.headers["Content-Type"], "application/json");
  assert.equal(init.redirect, "manual");
  assert.ok(init.signal, "the request to the instance carries a timeout");
  assert.deepEqual(JSON.parse(init.body), { email: "a@example.com", password: "password-123", name: "Ada" });
});

test("POST instance-signup calls a self-hosted instance with the key the page is about to save", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  const calls = stubTarget(t, () => jsonResponse(200, { user: { id: "new-user" }, requireEmailVerification: true }));

  const res = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true, verification: true });
  assert.equal(calls[0].url, `${SELF_HOSTED_URL}/api/auth/users`);
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${ANON_KEY}`);
  // No name given: the field is left out rather than sent empty.
  assert.deepEqual(JSON.parse(calls[0].init.body), FIELDS);

  // A name is cut to the length the instance's profile keeps.
  await signup(handler, token, { ...SELF_HOSTED, ...FIELDS, name: "n".repeat(150) });
  assert.equal(JSON.parse(calls[1].init.body).name.length, 100);
});

test("POST instance-signup tells an address already in use from other refusals", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  let next = jsonResponse(409, { error: "AUTH_EMAIL_EXISTS", message: "User already exists", statusCode: 409 });
  stubTarget(t, () => next);

  const taken = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(taken.statusCode, 409);
  assert.deepEqual(taken.json(), { ok: false, error: "email_taken" });

  // The instance's own words say which rule the request broke.
  next = jsonResponse(400, { error: "INVALID_INPUT", message: "Password must contain at least 6 characters long", statusCode: 400 });
  const rejected = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(rejected.statusCode, 400);
  assert.deepEqual(rejected.json(), { ok: false, error: "signup_rejected", message: "Password must contain at least 6 characters long" });

  next = jsonResponse(403, { error: "AUTH_SIGNUP_DISABLED", message: "Signup is disabled", statusCode: 403 });
  const disabled = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.deepEqual(disabled.json(), { ok: false, error: "signup_rejected", message: "Signup is disabled" });

  // A success status without an account is not a signup.
  next = jsonResponse(200, { message: "ok" });
  const odd = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(odd.statusCode, 400);
  assert.deepEqual(odd.json(), { ok: false, error: "signup_rejected" });

  next = jsonResponse(429, { message: "Too many requests" });
  const limited = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(limited.statusCode, 429);
  assert.deepEqual(limited.json(), { ok: false, error: "signup_rate_limited" });

  next = jsonResponse(503, { message: "upstream unavailable" });
  const failing = await signup(handler, token, { ...SELF_HOSTED, ...FIELDS });
  assert.equal(failing.statusCode, 502);
  assert.deepEqual(failing.json(), { ok: false, error: "signup_rejected", message: "upstream unavailable" });
});

test("POST instance-signup reports an instance that cannot be reached", async (t) => {
  const queuePath = setupQueue();
  const handler = freshHandler(queuePath);
  const token = await authToken(handler);
  stubTarget(t, () => { throw new Error("getaddrinfo ENOTFOUND instance.unreachable.invalid"); });

  const res = await signup(handler, token, { baseUrl: "https://instance.unreachable.invalid", anonKey: ANON_KEY, ...FIELDS });
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.json(), { ok: false, error: "instance_unreachable" });
  // The config is untouched: a failed signup is not a switch.
  assert.equal(JSON.parse(fs.readFileSync(configPath(), "utf8")).baseUrl, undefined);
});

// --- sign-in to the official cloud, for the Account page's binding ---

const OFFICIAL_SIGNIN = "/functions/tokentracker-official-signin";
const OFFICIAL_SESSIONS = "https://api.tokentracker.cc/api/auth/sessions";
const OFFICIAL_ACCESS_TOKEN = "eyJ-official-access-token";
const OFFICIAL_PASSWORD = "a-password-1";

// A handler whose client sits on a self-hosted instance. On the official
// cloud itself there is no other account to bind.
function handlerOnSelfHosted(queuePath) {
  fs.writeFileSync(configPath(), JSON.stringify({
    machineId: "machine-abcdef12", telemetry: true, baseUrl: SELF_HOSTED_URL, anonKey: ANON_KEY,
  }));
  return freshHandler(queuePath);
}

// Stands in for the official cloud. `answer` decides what it replies.
function stubOfficial(t) {
  const realFetch = global.fetch;
  const calls = [];
  let next = () => { throw new Error("the official cloud must not be called"); };
  t.after(() => { global.fetch = realFetch; });
  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return next(url, init);
  };
  return {
    calls,
    answer: (reply) => { next = reply; },
  };
}

async function officialSignin(handler, token, payload) {
  return call(handler, {
    method: "POST",
    endpoint: OFFICIAL_SIGNIN,
    headers: { "content-type": "application/json", "x-tokentracker-local-auth": token },
    body: JSON.stringify(payload),
  });
}

test("POST official-signin requires local auth and refuses other methods", async () => {
  const queuePath = setupQueue();
  const handler = handlerOnSelfHosted(queuePath);
  const denied = await call(handler, {
    method: "POST",
    endpoint: OFFICIAL_SIGNIN,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "ada@example.com", password: OFFICIAL_PASSWORD }),
  });
  assert.equal(denied.statusCode, 401);

  const token = await authToken(handler);
  const wrongMethod = await call(handler, { endpoint: OFFICIAL_SIGNIN, headers: { "x-tokentracker-local-auth": token } });
  assert.equal(wrongMethod.statusCode, 405);
});

test("POST official-signin checks the fields before it calls the official cloud", async (t) => {
  const queuePath = setupQueue();
  const handler = handlerOnSelfHosted(queuePath);
  const token = await authToken(handler);
  const official = stubOfficial(t);

  const refused = [
    [{ email: "not-an-email", password: OFFICIAL_PASSWORD }, "invalid_official_email"],
    [{ email: "ada@example.com", password: "" }, "invalid_official_password"],
    [{ email: "ada@example.com" }, "invalid_official_password"],
    [{ email: "ada@example.com", password: "p".repeat(1025) }, "invalid_official_password"],
  ];
  for (const [payload, error] of refused) {
    const res = await officialSignin(handler, token, payload);
    assert.equal(res.statusCode, 400, JSON.stringify(payload));
    assert.equal(res.json().error, error, JSON.stringify(payload));
  }
  assert.equal(official.calls.length, 0);
});

test("POST official-signin signs in at the official cloud's own address and hands back only its access token", async (t) => {
  const queuePath = setupQueue();
  const handler = handlerOnSelfHosted(queuePath);
  const token = await authToken(handler);
  const official = stubOfficial(t);
  official.answer(() => jsonResponse(200, {
    user: { id: "official-ada", email: "ada@example.com", emailVerified: true, profile: { name: "Ada" } },
    accessToken: OFFICIAL_ACCESS_TOKEN,
    csrfToken: "csrf-token-for-browsers",
  }));

  const res = await officialSignin(handler, token, { email: " ada@example.com ", password: OFFICIAL_PASSWORD });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true, token: OFFICIAL_ACCESS_TOKEN, user: { id: "official-ada", email: "ada@example.com" } });
  // The password went to the official cloud and is in nothing that comes back.
  assert.ok(!res.body().includes(OFFICIAL_PASSWORD));
  assert.ok(!res.body().includes("csrf-token-for-browsers"));

  assert.equal(official.calls.length, 1);
  const { url, init } = official.calls[0];
  assert.equal(url, OFFICIAL_SESSIONS);
  assert.equal(init.method, "POST");
  assert.deepEqual(JSON.parse(init.body), { email: "ada@example.com", password: OFFICIAL_PASSWORD });
  // Fixed address, no redirects, nothing else sent along.
  assert.equal(init.redirect, "manual");
  assert.deepEqual(init.headers, { "Content-Type": "application/json", Accept: "application/json" });
  assert.ok(init.signal, "the request carries a timeout");
});

test("POST official-signin tells a refused sign-in from a busy or failing official cloud", async (t) => {
  const queuePath = setupQueue();
  const handler = handlerOnSelfHosted(queuePath);
  const token = await authToken(handler);
  const official = stubOfficial(t);
  const payload = { email: "ada@example.com", password: "wrong-password" };
  const send = async () => {
    const res = await officialSignin(handler, token, payload);
    return [res.statusCode, res.json()];
  };

  official.answer(() => jsonResponse(401, { error: "Invalid credentials" }));
  assert.deepEqual(await send(), [401, { ok: false, error: "official_signin_rejected" }]);

  official.answer(() => jsonResponse(429, { error: "Too many attempts" }));
  assert.deepEqual(await send(), [429, { ok: false, error: "official_rate_limited" }]);

  official.answer(() => jsonResponse(503, { error: "Authentication not configured" }));
  assert.deepEqual(await send(), [502, { ok: false, error: "official_unavailable" }]);

  // A success status without a token is not a sign-in.
  official.answer(() => jsonResponse(200, { user: { id: "official-ada" } }));
  assert.deepEqual(await send(), [502, { ok: false, error: "official_unavailable" }]);

  official.answer(() => { throw new Error("connect ETIMEDOUT"); });
  assert.deepEqual(await send(), [502, { ok: false, error: "official_unreachable" }]);
  assert.equal(official.calls.length, 5);
});

test("POST official-signin has nothing to do while the client is on the official cloud", async (t) => {
  const queuePath = setupQueue();
  const official = stubOfficial(t);
  const { CLOUDFLARE_API_URL } = require("../src/lib/runtime-config");
  const payload = { email: "ada@example.com", password: OFFICIAL_PASSWORD };

  // Its original address by default, and the one sessions migrate to.
  for (const migrate of [undefined, "1"]) {
    if (migrate) process.env.TOKENTRACKER_SESSION_MIGRATION = migrate;
    try {
      const handler = freshHandler(queuePath);
      const token = await authToken(handler);
      const res = await officialSignin(handler, token, payload);
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().error, "already_on_official");
    } finally {
      delete process.env.TOKENTRACKER_SESSION_MIGRATION;
    }
  }
  assert.equal(official.calls.length, 0);
  assert.equal(CLOUDFLARE_API_URL, "https://api.tokentracker.cc");
});
