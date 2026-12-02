"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { test } = require("node:test");

const { createLocalApiHandler } = require("../src/lib/local-api");
const { __resetCloudAccountCacheForTests } = require("../src/lib/cloud-account");
const { withHome } = require("./helpers/with-home");
const { publicAnonFor, bindPublicInstance } = require("./helpers/public-instance-fixture");

// The auth proxy forwards /api/auth/* with fetch(), which decodes what the
// backend sends; what it writes on loopback is the decoded body, and the
// backend's Content-Encoding and Content-Length no longer describe it. Left
// in place, the dashboard's WebView reads a body it cannot decode. A backend
// behind a CDN compresses with the first codec the caller offered — Cloudflare
// answers zstd to a browser that lists it, which the embedded Node cannot
// decode — and always states the compressed length.
//
// So this drives the real proxy against a real HTTP stand-in that does the
// same. The upstream's fetch is never replaced: the decoding is the point.
//   node --test test/auth-proxy-compression.test.js

const ENCODERS = { gzip: zlib.gzipSync, br: zlib.brotliCompressSync, zstd: zlib.zstdCompressSync };
// A CDN's order of preference among what a browser lists.
const PREFERENCE = ["zstd", "br", "gzip"];
// Every runtime the app ships decodes these two, so a case can insist on them.
const UNIVERSAL = ["gzip", "br"];
const DASHBOARD = "http://127.0.0.1:17680";
const ACCOUNT = { email: "someone@example.test", password: "correct horse" };

function codecFor(acceptEncoding, insisted) {
  if (insisted) return insisted;
  const offered = String(acceptEncoding || "").toLowerCase().split(/\s*,\s*/);
  return PREFERENCE.find((codec) => offered.includes(codec) && typeof ENCODERS[codec] === "function") || "identity";
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

function cookieToken(header) {
  return (/(?:^|;\s*)insforge_refresh_token=([^;\s]*)/.exec(header || "") || [])[1] || "";
}

// A stand-in for the backend's auth API: email and password sign-in, a refresh
// token that rotates each time it is used, and sign-out. Every reply carries
// the encoding it was asked for and the length of its compressed bytes.
function startBackend({ insisted = null } = {}) {
  const users = new Map([[ACCOUNT.email, "u-1"]]);
  const sessions = new Map();
  let serial = 0;
  const seen = [];
  const issue = (userId) => {
    serial += 1;
    const refreshToken = `refresh-${serial}`;
    sessions.set(refreshToken, userId);
    return { accessToken: `access-${serial}`, refreshToken, csrfToken: `csrf-${serial}`, user: { id: userId } };
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://backend.test");
    const body = req.method === "POST" ? JSON.parse((await readBody(req)) || "{}") : {};
    const request = {
      method: req.method, path: url.pathname, search: url.search, body,
      codecs: req.headers["accept-encoding"] || "", cookie: req.headers.cookie || "",
    };
    seen.push(request);
    const reply = (status, payload, setCookie = []) => {
      const encoding = codecFor(req.headers["accept-encoding"], insisted);
      request.encoding = encoding;
      const bytes = encoding === "identity" ? Buffer.from(payload) : ENCODERS[encoding](Buffer.from(payload));
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        ...(encoding === "identity" ? {} : { "content-encoding": encoding }),
        "content-length": String(bytes.length),
        ...(setCookie.length ? { "set-cookie": setCookie } : {}),
      });
      res.end(bytes);
    };

    if (req.method === "GET" && url.pathname === "/api/auth/public-config") {
      return reply(200, JSON.stringify({ oAuthProviders: [], passwordMinLength: 6, requireEmailVerification: false }));
    }
    if (req.method === "POST" && url.pathname === "/api/auth/sessions") {
      const userId = users.get(String(body.email || "").trim());
      if (!userId || body.password !== ACCOUNT.password) {
        return reply(401, JSON.stringify({ error: "AUTH_UNAUTHORIZED", message: "Invalid credentials", statusCode: 401 }));
      }
      const tokens = issue(userId);
      return reply(200, JSON.stringify(tokens), [
        `insforge_refresh_token=${tokens.refreshToken}; Path=/; HttpOnly; SameSite=Lax`,
        `insforge_csrf_token=${tokens.csrfToken}; Path=/; SameSite=Lax`,
      ]);
    }
    if (req.method === "POST" && url.pathname === "/api/auth/refresh") {
      const offered = body.refresh_token || cookieToken(req.headers.cookie);
      const userId = sessions.get(offered);
      if (!userId) return reply(401, JSON.stringify({ error: "AUTH_UNAUTHORIZED", message: "Invalid or expired refresh token" }));
      sessions.delete(offered);
      const tokens = issue(userId);
      return reply(200, JSON.stringify(tokens), [`insforge_refresh_token=${tokens.refreshToken}; Path=/; HttpOnly; SameSite=Lax`]);
    }
    if (req.method === "POST" && url.pathname === "/api/auth/logout") {
      sessions.delete(cookieToken(req.headers.cookie));
      return reply(200, "{}", ["insforge_refresh_token=; Path=/; HttpOnly; Max-Age=0"]);
    }
    return reply(404, JSON.stringify({ error: "NOT_FOUND", message: `Cannot ${req.method} ${url.pathname}` }));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}`, seen });
    });
  });
}

function createRequest({ method = "GET", headers = {}, body } = {}) {
  return {
    method,
    headers,
    async *[Symbol.asyncIterator]() {
      if (body != null) yield Buffer.from(body);
    },
  };
}

function createResponse() {
  return {
    statusCode: null,
    headers: null,
    body: Buffer.alloc(0),
    writeHead(statusCode, headers) {
      this.statusCode = statusCode;
      this.headers = headers;
    },
    end(chunk) {
      this.body = chunk ? Buffer.from(chunk) : Buffer.alloc(0);
    },
  };
}

// What the dashboard's SDK sends: the dashboard's origin, the backend's public
// key, and the codecs the WebView lists.
async function call(handler, anonKey, route, { method = "GET", body, headers = {} } = {}) {
  const res = createResponse();
  const handled = await handler(createRequest({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      origin: DASHBOARD,
      apikey: anonKey,
      "accept-encoding": "gzip, deflate, br, zstd",
      "content-type": "application/json;charset=UTF-8",
      ...headers,
    },
  }), res, new URL(`${DASHBOARD}${route}`));
  assert.equal(handled, true);
  return {
    status: res.statusCode,
    headers: res.headers,
    bytes: res.body.length,
    // Reading it as JSON is the check: the body must be whole and decoded.
    body: res.body.length ? JSON.parse(res.body.toString("utf8")) : null,
  };
}

// What the WebView must get on loopback: the backend's status, the decoded
// JSON, and no header that describes bytes other than these.
function assertDecoded(result, status) {
  assert.equal(result.status, status);
  assert.equal(result.headers["content-encoding"], undefined, "the body on loopback is not encoded");
  assert.ok(result.headers["content-length"] === undefined || Number(result.headers["content-length"]) === result.bytes,
    "content-length must count the bytes actually sent");
  assert.match(result.headers["content-type"], /json/);
}

async function withSetup(run, options = {}) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tokentracker-auth-codec-"));
  const backends = [];
  let restoreHome = () => {};
  try {
    restoreHome = withHome(tmp);
    const tracker = path.join(tmp, ".tokentracker", "tracker");
    const anonKey = publicAnonFor("codec");
    const first = await startBackend(options);
    backends.push(first);
    await bindPublicInstance(tracker, first.url, anonKey);
    // A new handler over the same files is what the next launch finds.
    const start = () => {
      __resetCloudAccountCacheForTests();
      return createLocalApiHandler({ queuePath: path.join(tracker, "queue.jsonl") });
    };
    const relayCookies = async () =>
      JSON.parse(await fs.readFile(path.join(tracker, "relay-cookies.json"), "utf8").catch(() => "{}"));
    const another = async () => {
      const backend = await startBackend(options);
      backends.push(backend);
      return backend;
    };
    await run({ tracker, anonKey, first, start, relayCookies, another });
  } finally {
    __resetCloudAccountCacheForTests();
    for (const backend of backends) await new Promise((resolve) => backend.server.close(resolve));
    restoreHome();
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

test("the backend is offered the proxy's own codecs, never the WebView's list", async () => {
  await withSetup(async ({ anonKey, first, start }) => {
    const result = await call(start(), anonKey, "/api/auth/public-config");
    assertDecoded(result, 200);
    assert.equal(result.body.passwordMinLength, 6);
    const proxied = first.seen[0];
    // The same fetch on its own, for what it lists when nobody hands it a list.
    await fetch(`${first.url}/api/auth/public-config`);
    const direct = first.seen[1];
    assert.equal(proxied.codecs, direct.codecs, "the proxy's request lists what its own fetch lists");
    assert.equal(proxied.encoding, direct.encoding);
    assert.notEqual(proxied.encoding, "identity", "the stand-in compressed both replies");
  });
});

for (const codec of UNIVERSAL) {
  test(`a backend that answers ${codec} with the compressed length is read whole: config, a refusal, a sign-in`, async () => {
    await withSetup(async ({ anonKey, first, start, relayCookies }) => {
      const handler = start();
      const config = await call(handler, anonKey, "/api/auth/public-config");
      assertDecoded(config, 200);
      assert.deepEqual(config.body.oAuthProviders, []);

      // The backend's refusal arrives as it was sent, status and words alike.
      const refused = await call(handler, anonKey, "/api/auth/sessions", {
        method: "POST", body: { email: ACCOUNT.email, password: "wrong" },
      });
      assertDecoded(refused, 401);
      assert.equal(refused.body.message, "Invalid credentials");
      assert.deepEqual(await relayCookies(), {}, "a refusal leaves no session behind");

      const signedIn = await call(handler, anonKey, "/api/auth/sessions", { method: "POST", body: ACCOUNT });
      assertDecoded(signedIn, 200);
      assert.equal(signedIn.body.refreshToken, "refresh-1");
      assert.match((await relayCookies()).insforge_refresh_token, /^insforge_refresh_token=refresh-1(?:;|$)/);
      assert.ok(first.seen.length >= 3);
      for (const request of first.seen) assert.equal(request.encoding, codec);
    }, { insisted: codec });
  });
}

test("a session kept at sign-in is what the next launch signs back in with", async () => {
  await withSetup(async ({ anonKey, first, start, relayCookies }) => {
    const signedIn = await call(start(), anonKey, "/api/auth/sessions", { method: "POST", body: ACCOUNT });
    assert.equal(signedIn.status, 200);

    // After a restart the WebView has no cookie of its own: the persisted
    // refresh token goes through the mobile flow and comes back rotated.
    const before = first.seen.length;
    const handler = start();
    const restored = await call(handler, anonKey, "/api/auth/refresh", { method: "POST", body: {} });
    assertDecoded(restored, 200);
    assert.equal(restored.body.accessToken, "access-2");
    assert.equal(restored.body.refreshToken, "refresh-2");
    const refresh = first.seen.slice(before).find((request) => request.path === "/api/auth/refresh");
    assert.equal(refresh.search, "?client_type=mobile");
    assert.equal(refresh.body.refresh_token, "refresh-1");
    assert.match((await relayCookies()).insforge_refresh_token, /^insforge_refresh_token=refresh-2(?:;|$)/);

    // A wrong password afterwards changes nothing about that session.
    const kept = await relayCookies();
    const refused = await call(handler, anonKey, "/api/auth/sessions", {
      method: "POST", body: { email: ACCOUNT.email, password: "wrong" },
    });
    assert.equal(refused.status, 401);
    assert.deepEqual(await relayCookies(), kept);

    const signedOut = await call(handler, anonKey, "/api/auth/logout", { method: "POST", body: {} });
    assert.equal(signedOut.status, 200);
    assert.deepEqual(await relayCookies(), {}, "signing out ends the kept session");
    const again = await call(start(), anonKey, "/api/auth/refresh", { method: "POST", body: {} });
    assert.equal(again.status, 401);
  });
});

test("the session kept for one backend is never offered to another", async () => {
  await withSetup(async ({ tracker, anonKey, first, start, another, relayCookies }) => {
    const handler = start();
    await call(handler, anonKey, "/api/auth/sessions", { method: "POST", body: ACCOUNT });
    assert.match((await relayCookies()).insforge_refresh_token, /refresh-1/);

    // What the dashboard's switch saves: the new backend and its key. The
    // server notices on the next request and drops what belonged to the old one.
    const second = await another();
    const otherKey = publicAnonFor("other");
    const config = JSON.parse(await fs.readFile(path.join(tracker, "config.json"), "utf8"));
    await fs.writeFile(path.join(tracker, "config.json"), JSON.stringify({ ...config, baseUrl: second.url, anonKey: otherKey }));
    const after = await call(handler, otherKey, "/api/auth/refresh", { method: "POST", body: {} });
    assert.equal(after.status, 401);
    assert.equal(second.seen.length, 1);
    assert.equal(second.seen[0].body.refresh_token, undefined);
    assert.doesNotMatch(second.seen[0].cookie, /insforge_refresh_token/);
    assert.deepEqual(await relayCookies(), {});
  });
});
