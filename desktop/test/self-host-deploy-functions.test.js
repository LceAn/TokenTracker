const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { deployFunctions, upsertSecrets, parseEnvFile } = require("../../server/self-host/deploy-functions.cjs");

const ADMIN_KEY = "ik_" + "a".repeat(40);
// A write window as InsForge's limiter keeps one by default: fifteen writes in five minutes.
const WINDOW = { max: 15, ms: 5 * 60 * 1000 };
const slugAt = index => "tokentracker-" + String(index + 1).padStart(2, "0");
const codeAt = index => "module.exports = async () => new Response('" + (index + 1) + "')";

// The part of InsForge's management API the deploy script talks to, with the
// same routes, status codes and answer shapes as InsForge v2.3.3.
//   rateLimitedWrites  how many writes to refuse, each after `retryAfter` seconds in `retryHeader`
//   window             when set, a window instead: so many writes in so much of a clock that
//                      `advance` moves and that each write moves by `tick`, an answer past them
//                      saying how long the window has to run
async function instance(t, { refuseKey = false, storedCode = code => code, deploymentStatus = "success", rateLimitedWrites = 0,
  retryAfter = 2, retryHeader = "Retry-After", count = 2, existing = 0, window = null, tick = 0 } = {}) {
  let limited = rateLimitedWrites;
  let clock = 0; let opened = 0; let writes = 0;
  const functions = new Map();
  for (let index = 0; index < existing; index++) functions.set(slugAt(index), { slug: slugAt(index), name: slugAt(index), status: "active", code: codeAt(index) });
  const secrets = new Map([["ANON_KEY", { isReserved: true, isActive: true }], ["JWT_PUBLIC_KEY", { isReserved: true, isActive: true }]]);
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const url = new URL(req.url, "http://x");
    calls.push({ method: req.method, path: url.pathname, headers: req.headers, body });
    res.setHeader("Content-Type", "application/json");
    const send = (status, value) => { res.writeHead(status); res.end(JSON.stringify(value)); };
    if (req.headers.authorization !== "Bearer " + ADMIN_KEY || refuseKey) return send(401, { message: "Invalid API key" });
    // InsForge counts every write, the refused ones too; the refused do not open a window.
    const pastLimit = () => {
      clock += tick;
      if (window) {
        writes += 1;
        if (clock - opened >= window.ms) { opened = clock; writes = 1; }
        if (writes <= window.max) return false;
        if (retryHeader) res.setHeader(retryHeader, String(Math.ceil((opened + window.ms - clock) / 1000)));
        return true;
      }
      if (limited <= 0) return false;
      limited -= 1;
      if (retryAfter !== null && retryHeader) res.setHeader(retryHeader, String(retryAfter));
      return true;
    };
    if (req.method === "GET" && url.pathname === "/api/functions") {
      return send(200, { functions: [...functions.values()].map(({ code, ...rest }) => rest), runtime: { status: "running" } });
    }
    if (url.pathname.startsWith("/api/functions/")) {
      const slug = url.pathname.slice("/api/functions/".length);
      if (req.method === "GET") return functions.has(slug) ? send(200, { success: true, data: functions.get(slug) }) : send(404, { message: "Function not found" });
      if (req.method === "PUT") {
        if (pastLimit()) return send(429, { message: "Too many functions write requests. Please wait a few minutes and try again." });
        if (!functions.has(slug)) return send(404, { message: "Function not found" });
        functions.set(slug, { ...functions.get(slug), code: storedCode(body.code) });
        return send(200, { success: true, function: { slug }, deployment: { status: deploymentStatus } });
      }
    }
    if (req.method === "POST" && url.pathname === "/api/functions") {
      // InsForge allows 15 function writes per five minutes and answers the rest this way.
      if (pastLimit()) return send(429, { message: "Too many functions write requests. Please wait a few minutes and try again." });
      if (!body.name || !body.code) return send(400, { message: "Name is required" });
      functions.set(body.slug, { slug: body.slug, name: body.name, status: "active", code: storedCode(body.code) });
      return send(201, { success: true, function: { slug: body.slug }, deployment: { status: deploymentStatus } });
    }
    if (req.method === "GET" && url.pathname === "/api/secrets") return send(200, { secrets: [...secrets].map(([key, flags]) => ({ key, ...flags })) });
    if (req.method === "POST" && url.pathname === "/api/secrets") {
      if (secrets.get(body.key)?.isActive) return send(409, { message: "Secret already exists: " + body.key });
      secrets.set(body.key, { isReserved: false, isActive: true, value: body.value });
      return send(200, { success: true, message: "ok", id: "id-" + body.key });
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/secrets/")) {
      const key = url.pathname.slice("/api/secrets/".length);
      if (!secrets.has(key)) return send(404, { message: "Secret not found" });
      if (secrets.get(key).isReserved) return send(403, { message: "Cannot update reserved secret: " + key });
      secrets.set(key, { ...secrets.get(key), value: body.value });
      return send(200, { success: true, message: "ok" });
    }
    return send(404, { message: "Cannot " + req.method + " " + url.pathname });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "tokentracker-deploy-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, "functions.json"), JSON.stringify({ schemaVersion: 1, mode: "self_hosted", functions:
    Array.from({ length: count }, (_, index) => ({ slug: slugAt(index), file: slugAt(index) + ".js", public: index === 0 })) }));
  for (let index = 0; index < count; index++) await fs.writeFile(path.join(directory, slugAt(index) + ".js"), codeAt(index));
  return { api: "http://127.0.0.1:" + server.address().port, directory, calls, functions, secrets, admin: ADMIN_KEY, advance: ms => { clock += ms; } };
}

test("deploy-functions creates every function, then updates them on the next run", async t => {
  const target = await instance(t);
  const lines = [];
  const created = await deployFunctions({ api: target.api + "/", key: target.admin, directory: target.directory, log: line => lines.push(line) });
  assert.deepEqual(created.map(result => result.action), ["created", "created"]);
  assert.equal(target.functions.get("tokentracker-01").code, "module.exports = async () => new Response('1')");
  assert.equal(target.functions.get("tokentracker-02").status, "active");

  const updated = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory });
  assert.deepEqual(updated.map(result => result.action), ["updated", "updated"]);
  assert.equal(target.functions.size, 2, "a second run must not create duplicates");
  // The code travels in a JSON body, never on a command line or in the log.
  const uploads = target.calls.filter(call => call.method === "POST" && call.path === "/api/functions");
  assert.equal(uploads[0].headers["content-type"], "application/json");
  assert.equal(uploads[0].body.slug, "tokentracker-01");
  assert.equal(uploads[0].body.name, "tokentracker-01");
  assert.ok(!lines.join("\n").includes(target.admin));
});

test("deploy-functions waits as long as a rate-limited write asks for, then tries again", async t => {
  const target = await instance(t, { rateLimitedWrites: 1 });
  const waits = [];
  const lines = [];
  const results = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory, log: line => lines.push(line), sleep: async ms => waits.push(ms) });
  assert.deepEqual(results.map(result => result.action), ["created", "created"]);
  assert.deepEqual(waits, [2000], "one wait of the two seconds the instance asked for");
  assert.ok(lines.some(line => /tokentracker-01: rate limited, waiting 2 s/.test(line)));
  assert.equal(target.functions.size, 2);
});

test("deploy-functions reads the wait from RateLimit-Reset when the answer has no Retry-After", async t => {
  const target = await instance(t, { rateLimitedWrites: 1, retryAfter: 90, retryHeader: "RateLimit-Reset" });
  const waits = [];
  const results = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory, sleep: async ms => waits.push(ms) });
  assert.deepEqual(results.map(result => result.action), ["created", "created"]);
  assert.deepEqual(waits, [90000]);
});

test("deploy-functions keeps waiting for half a minute at a time when a refused write does not say for how long", async t => {
  const target = await instance(t, { rateLimitedWrites: 2, retryAfter: null });
  const waits = [];
  const lines = [];
  const results = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory, log: line => lines.push(line), sleep: async ms => waits.push(ms) });
  assert.deepEqual(results.map(result => result.action), ["created", "created"]);
  assert.deepEqual(waits, [30000, 30000]);
  assert.ok(lines.some(line => /rate limited, waiting 30 s/.test(line)));
});

test("deploy-functions gives up when the instance keeps refusing writes", async t => {
  const target = await instance(t, { rateLimitedWrites: Infinity, retryAfter: 100 });
  const waits = [];
  await assert.rejects(
    deployFunctions({ api: target.api, key: target.admin, directory: target.directory, sleep: async ms => waits.push(ms) }),
    /Deploying tokentracker-01 failed \(HTTP 429\)/,
  );
  // A window lasts five minutes: three waits of 100 seconds are one, and there is no fourth.
  assert.deepEqual(waits, [100000, 100000, 100000], "five minutes of waiting, then the error is reported");
});

test("deploy-functions waits for the next write window, so twenty-two functions reach a fresh instance", async t => {
  const target = await instance(t, { count: 22, window: WINDOW, tick: 1000 });
  const waits = []; const lines = [];
  const results = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory, log: line => lines.push(line),
    sleep: async ms => { waits.push(ms); target.advance(ms); } });
  assert.deepEqual(results.map(result => result.action), Array.from({ length: 22 }, () => "created"));
  // Fifteen writes open the window, a second apart; the sixteenth is refused
  // at the sixteenth second with what is left of the window, and seven follow the wait.
  assert.deepEqual(waits, [WINDOW.ms - 16 * 1000]);
  assert.ok(lines.some(line => /tokentracker-16: rate limited, waiting 284 s/.test(line)));
  assert.equal(target.functions.size, 22);
  assert.equal(target.calls.filter(call => call.method === "GET" && call.path === "/api/functions/tokentracker-22").length, 1,
    "the last function is read back after it was written, not before");
});

test("deploy-functions waits for the next write window when it updates an instance that had the fifteen functions", async t => {
  const target = await instance(t, { count: 22, existing: 15, window: WINDOW });
  const waits = [];
  const results = await deployFunctions({ api: target.api, key: target.admin, directory: target.directory, sleep: async ms => { waits.push(ms); target.advance(ms); } });
  assert.deepEqual(results.map(result => result.action), [...Array.from({ length: 15 }, () => "updated"), ...Array.from({ length: 7 }, () => "created")]);
  assert.deepEqual(waits, [WINDOW.ms]);
  assert.equal(target.functions.size, 22);
});

test("deploy-functions stops when the instance does not hold the code it was given", async t => {
  const target = await instance(t, { storedCode: () => "something else" });
  await assert.rejects(deployFunctions({ api: target.api, key: target.admin, directory: target.directory }), /differs from tokentracker-01\.js/);
});

test("deploy-functions stops when the instance reports a failed deployment", async t => {
  const target = await instance(t, { deploymentStatus: "failed" });
  await assert.rejects(deployFunctions({ api: target.api, key: target.admin, directory: target.directory }), /Deploying tokentracker-01 failed/);
});

test("deploy-functions refuses a directory that is not a self-host build", async t => {
  const target = await instance(t);
  await fs.writeFile(path.join(target.directory, "functions.json"), JSON.stringify({ mode: "hosted", functions: [] }));
  await assert.rejects(deployFunctions({ api: target.api, key: target.admin, directory: target.directory }), /Not a self-host build directory/);
  assert.equal(target.calls.length, 0, "nothing is sent before the manifest has been checked");
});

test("deploy-functions reports an admin key the instance refuses, without sending anything else", async t => {
  const target = await instance(t, { refuseKey: true });
  await assert.rejects(deployFunctions({ api: target.api, key: target.admin, directory: target.directory }), /Listing functions failed \(HTTP 401\)/);
  await assert.rejects(upsertSecrets({ api: target.api, key: target.admin, secrets: { TOKENTRACKER_DASHBOARD_URL: "https://x.example" } }), /Listing secrets failed \(HTTP 401\)/);
  assert.ok(target.calls.every(call => call.method === "GET"));
});

test("upsertSecrets creates and updates what the operator owns and leaves the platform's keys alone", async t => {
  const target = await instance(t);
  await upsertSecrets({ api: target.api, key: target.admin, secrets: parseEnvFile("# a comment\nTOKENTRACKER_DASHBOARD_URL=\"https://dashboard.example.com\"\nINSFORGE_BASE_URL=https://api.example.com\n") });
  assert.deepEqual(target.calls.filter(call => call.method === "POST").map(call => [call.path, call.body.key, call.body.value]),
    [["/api/secrets", "TOKENTRACKER_DASHBOARD_URL", "https://dashboard.example.com"], ["/api/secrets", "INSFORGE_BASE_URL", "https://api.example.com"]]);
  assert.equal(target.calls[0].headers.authorization, "Bearer " + ADMIN_KEY);

  const results = await upsertSecrets({ api: target.api, key: target.admin, secrets: { TOKENTRACKER_DASHBOARD_URL: "https://new.example.com", ANON_KEY: "must-not-be-written", JWT_PUBLIC_KEY: "nor-this" } });
  assert.deepEqual(results, [{ key: "TOKENTRACKER_DASHBOARD_URL", action: "updated" }, { key: "ANON_KEY", action: "kept" }, { key: "JWT_PUBLIC_KEY", action: "kept" }]);
  assert.equal(target.secrets.get("TOKENTRACKER_DASHBOARD_URL").value, "https://new.example.com");
  assert.equal(target.secrets.get("ANON_KEY").value, undefined, "a reserved secret is never written");
});

test("upsertSecrets refuses names and values the platform would reject or misread", async t => {
  const target = await instance(t);
  await assert.rejects(upsertSecrets({ api: target.api, key: target.admin, secrets: { "lower-case": "x" } }), /uppercase letters, digits and underscores/);
  await assert.rejects(upsertSecrets({ api: target.api, key: target.admin, secrets: { EMPTY: "" } }), /EMPTY has an empty value/);
  assert.equal(target.calls.filter(call => call.method !== "GET").length, 0);
  assert.deepEqual(parseEnvFile("A=1\n\n# c\n  B = 'two'  \nC=a=b\n"), { A: "1", B: "two", C: "a=b" });
  assert.throws(() => parseEnvFile("NO_EQUALS_SIGN"), /Not a KEY=value line/);
});

test("deployment validates every entry before transmitting anything", async t=>{
  const target=await instance(t);
  const file=path.join(target.directory,"functions.json");
  const original=JSON.parse(await fs.readFile(file,"utf8"));
  const last=original.functions.at(-1);
  for (const entry of [{...last,file:"../other.js"},{...last,file:"unrelated.js"},original.functions[0]]) {
    await fs.writeFile(file,JSON.stringify({...original, functions:[...original.functions,entry]}));
    await assert.rejects(deployFunctions({ api: target.api, key: target.admin, directory: target.directory }), /Invalid or duplicate/);
  }
  await fs.writeFile(file,JSON.stringify(original));
  await assert.rejects(deployFunctions({api:"http://api.example.test",key:target.admin,directory:target.directory}),/HTTPS/);
  await assert.rejects(upsertSecrets({api:target.api,key:target.admin,secrets:{FIRST:"ok",ACCESS_API_KEY:"private"}}),/dedicated/);
  assert.equal(target.calls.length,0);
});
test("the deployment client refuses redirects and never repeats a service error body", async t=>{
  const target=await instance(t);
  for (const status of [302,500]) {
    let redirects;
    const fetchImpl=async (_,options)=>{ redirects=options.redirect; return new Response("private-response",{status}); };
    await assert.rejects(deployFunctions({api:target.api,key:target.admin,directory:target.directory,fetchImpl}),err=>{
      assert.doesNotMatch(err.message,/private-response/);
      return true;
    });
    assert.equal(redirects,"error");
  }
});
