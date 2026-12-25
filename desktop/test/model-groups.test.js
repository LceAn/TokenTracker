"use strict";

// Models the user merges into one row: the store (model-groups.js) and the
// local route that reads and writes it (/functions/tokentracker-model-groups).
// What the dashboard does with the groups is tested in the dashboard's own
// suite (dashboard/src/lib/model-grouping.test.ts and the UsageOverview test).

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");
const { test } = require("node:test");

const modelGroups = require("../src/lib/model-groups");

test("normalizeGroups trims, folds the case duplicates and refuses a group of one", () => {
  const ok = modelGroups.normalizeGroups([
    { name: " claude-sonnet-4 ", members: ["anthropic/claude-sonnet-4", "Claude-Sonnet-4", "", 7] },
  ]);
  assert.equal(ok.ok, false, "an empty or non-string member refuses the group");
  assert.equal(ok.code, "member");

  const good = modelGroups.normalizeGroups([
    { name: " claude-sonnet-4 ", members: ["anthropic/claude-sonnet-4", "CLAUDE-SONNET-4", "claude-sonnet-4-20250514"] },
    { name: "gpt-5.6", members: ["openai/gpt-5.6"] },
  ]);
  assert.equal(good.ok, true);
  assert.deepEqual(good.groups, [
    { name: "claude-sonnet-4", members: ["anthropic/claude-sonnet-4", "claude-sonnet-4-20250514"] },
    { name: "gpt-5.6", members: ["openai/gpt-5.6"] },
  ]);

  // The same name in two groups, or a spelling that is one group's name and
  // another's member, is refused: the row's name would be a guess.
  const twice = modelGroups.normalizeGroups([
    { name: "a", members: ["x"] },
    { name: "b", members: ["A"] },
  ]);
  assert.equal(twice.ok, false);
  assert.equal(twice.code, "duplicate_model");
  assert.equal(twice.index, 1);

  // Within one group, the same spelling twice (or the name again) is one entry.
  const one = modelGroups.normalizeGroups([{ name: "m", members: ["M", "other", "OTHER"] }]);
  assert.deepEqual(one.groups, [{ name: "m", members: ["other"] }]);
  assert.equal(modelGroups.normalizeGroups([{ name: "m", members: [] }]).code, "member");
  assert.equal(modelGroups.normalizeGroups([{ name: "", members: ["x"] }]).code, "name");
  assert.equal(modelGroups.normalizeGroups("nope").code, "not_a_list");
  assert.equal(modelGroups.normalizeGroups(Array.from({ length: 201 }, (_, i) => ({ name: `m${i}`, members: ["x"] }))).code, "too_many_groups");
});

test("a file that does not hold up is ignored whole, never an error", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-model-groups-"));
  try {
    const file = path.join(dir, modelGroups.FILE_NAME);
    let read = modelGroups.readModelGroupsFile(file);
    assert.deepEqual(read, { stamp: "absent", groups: [], error: null, index: null });

    fs.writeFileSync(file, "{not json");
    read = modelGroups.readModelGroupsFile(file);
    assert.equal(read.error, "invalid_json");
    assert.deepEqual(read.groups, []);

    fs.writeFileSync(file, JSON.stringify({ version: 2, groups: [{ name: "a", members: ["b"] }] }));
    assert.equal(modelGroups.readModelGroupsFile(file).error, "unsupported_version");

    fs.writeFileSync(file, JSON.stringify({ version: 1, groups: [{ name: "a", members: ["b"] }, { name: "c", members: ["A"] }] }));
    read = modelGroups.readModelGroupsFile(file);
    assert.equal(read.error, "duplicate_model");
    assert.equal(read.index, 1);

    // A good file, written through serialize, keeps fields it does not know.
    const text = modelGroups.serializeModelGroupsFile({ note: "mine" }, [{ name: "a", members: ["b"] }]);
    fs.writeFileSync(file, text);
    read = modelGroups.readModelGroupsFile(file);
    assert.equal(read.error, null);
    assert.deepEqual(read.groups, [{ name: "a", members: ["b"] }]);
    assert.equal(JSON.parse(text).note, "mine");
    assert.equal(JSON.parse(text).version, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function makeReq({ method = "GET", urlObj, headers = {}, body } = {}) {
  const base = Readable.from(body != null ? [Buffer.from(body)] : []);
  base.method = method;
  base.url = urlObj.pathname + urlObj.search;
  base.headers = { host: "localhost", ...headers };
  return base;
}

function makeRes() {
  const chunks = [];
  return {
    statusCode: 200,
    setHeader() {},
    writeHead(status) { this.statusCode = status; },
    end(body) { if (body) chunks.push(body); },
    json() { return JSON.parse(chunks.join("")); },
  };
}

const ENDPOINT = "/functions/tokentracker-model-groups";

test("the route lists groups without auth, refuses a write without it, and POST replaces the list", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-model-groups-api-"));
  const queuePath = path.join(dir, "queue.jsonl");
  fs.writeFileSync(queuePath, "");
  try {
    delete require.cache[require.resolve("../src/lib/local-api")];
    const { createLocalApiHandler } = require("../src/lib/local-api");
    const handler = createLocalApiHandler({ queuePath, trackerDataDir: dir });
    const call = async ({ method = "GET", headers = {}, body } = {}) => {
      const url = new URL(`http://localhost${ENDPOINT}`);
      const res = makeRes();
      const handled = await handler(makeReq({ method, urlObj: url, headers, body }), res, url);
      assert.ok(handled);
      return res;
    };
    const auth = await call({ method: "GET" });
    assert.equal(auth.statusCode, 200);
    assert.deepEqual(auth.json(), { ok: true, groups: [], error: null, errorIndex: null });
    // The local auth token comes from the route that issues it.
    const tokenRes = makeRes();
    const authUrl = new URL("http://localhost/api/local-auth");
    await handler(makeReq({ urlObj: authUrl }), tokenRes, authUrl);
    const token = tokenRes.json().token;
    const file = path.join(dir, modelGroups.FILE_NAME);

    const headers = { "content-type": "application/json", "x-tokentracker-local-auth": token };
    const body = { groups: [{ name: "claude-sonnet-4", members: ["anthropic/claude-sonnet-4"] }] };

    // No token, a wrong token, another site's page with the right one.
    for (const bad of [{}, { "x-tokentracker-local-auth": "nope" }, { ...headers, origin: "https://evil.example" }]) {
      const denied = await call({ method: "POST", headers: bad, body: JSON.stringify(body) });
      assert.equal(denied.statusCode, 401, JSON.stringify(bad));
    }
    assert.equal(fs.existsSync(file), false, "a refused write leaves no file");

    const saved = await call({ method: "POST", headers, body: JSON.stringify(body) });
    assert.equal(saved.statusCode, 200);
    assert.deepEqual(saved.json().groups, [{ name: "claude-sonnet-4", members: ["anthropic/claude-sonnet-4"] }]);
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).groups.length, 1);

    // A bad list comes back with the code, and the file stays as it was.
    const refused = await call({ method: "POST", headers, body: JSON.stringify({ groups: [{ name: "x", members: [] }] }) });
    assert.equal(refused.statusCode, 400);
    assert.equal(refused.json().ok, false);
    assert.equal(refused.json().error, "member");
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).groups, body.groups);

    const badJson = await call({ method: "POST", headers, body: "{oops" });
    assert.equal(badJson.statusCode, 400);
    assert.equal((await call({ method: "DELETE", headers })).statusCode, 405);

    // GET reads the file from disk each time.
    fs.writeFileSync(file, JSON.stringify({ version: 1, groups: [{ name: "gpt-5.6", members: ["openai/gpt-5.6"] }] }));
    const listed = await call();
    assert.deepEqual(listed.json().groups, [{ name: "gpt-5.6", members: ["openai/gpt-5.6"] }]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
