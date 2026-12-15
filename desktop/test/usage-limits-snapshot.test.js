const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const snapshot = require("../src/lib/usage-limits-snapshot");

const KEY = snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: [], allowCustomCredits: false });
const PAYLOAD = { fetched_at: "2026-12-09T01:00:00.000Z", claude: { configured: true, plan_label: "Pro" } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function tempTrackerDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-limits-snapshot-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a saved payload belongs to one provider selection", () => {
  assert.equal(snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: ["kimi", "claude"], allowCustomCredits: false }),
    snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: ["claude", "kimi", "kimi"], allowCustomCredits: false }));
  const keys = new Set([
    snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: [], allowCustomCredits: false }),
    snapshot.snapshotSelectionKey({ devinEnabled: true, hiddenProviders: [], allowCustomCredits: false }),
    snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: ["claude"], allowCustomCredits: false }),
    snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: [], allowCustomCredits: true }),
  ]);
  assert.equal(keys.size, 4);
});

test("each provider selection keeps its own saved payload, and only the four most recent survive", async (t) => {
  const trackerDir = tempTrackerDir(t);
  const devinKey = snapshot.snapshotSelectionKey({ devinEnabled: true, hiddenProviders: [], allowCustomCredits: false });
  // Ten minutes ago, then one second later each: all recent, in a known order.
  const firstSavedAtMs = Date.now() - 10 * 60 * 1000;
  // The dashboard asks one way, a native widget another: neither may push the other's payload off the disk.
  await snapshot.saveUsageLimitsSnapshot({ trackerDir, key: KEY, data: PAYLOAD, savedAtMs: firstSavedAtMs });
  await snapshot.saveUsageLimitsSnapshot({ trackerDir, key: devinKey, data: { fetched_at: "2026-12-09T01:00:00.000Z", claude: { configured: true, plan_label: "Max" } }, savedAtMs: firstSavedAtMs + 1_000 });
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }).claude.plan_label, "Pro");
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: devinKey }).claude.plan_label, "Max");

  for (const [index, hidden] of [["claude"], ["codex"], ["kimi"]].entries()) {
    await snapshot.saveUsageLimitsSnapshot({
      trackerDir,
      key: snapshot.snapshotSelectionKey({ devinEnabled: false, hiddenProviders: hidden, allowCustomCredits: false }),
      data: { fetched_at: "2026-12-09T01:00:00.000Z", codex: { configured: true } },
      savedAtMs: firstSavedAtMs + 2_000 + index,
    });
  }
  // Three more were saved after those two: the oldest of the five is gone, the rest remain.
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }), null);
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: devinKey }).claude.plan_label, "Max");
  const kept = JSON.parse(fs.readFileSync(path.join(trackerDir, snapshot.SNAPSHOT_FILE), "utf8")).payloads;
  assert.equal(Object.keys(kept).length, 4);
});

test("a payload is saved, read back as it was, and only for its own selection and while recent", async (t) => {
  const trackerDir = tempTrackerDir(t);
  assert.equal(await snapshot.saveUsageLimitsSnapshot({ trackerDir, key: KEY, data: PAYLOAD, savedAtMs: Date.parse("2026-12-09T01:00:00.000Z") }), true);
  const file = path.join(trackerDir, snapshot.SNAPSHOT_FILE);
  assert.equal(fs.readdirSync(trackerDir).join(), snapshot.SNAPSHOT_FILE, "the temporary file is renamed away");

  const nowMs = Date.parse("2026-12-09T01:02:00.000Z");
  assert.deepEqual(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY, nowMs }), PAYLOAD);
  // Another selection never sees it, however recent.
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: `${KEY}x`, nowMs }), null);
  // Nor anyone after it has grown too old.
  // It was saved at 01:00: that is where its age counts from.
  const savedAtMs = Date.parse("2026-12-09T01:00:00.000Z");
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY, nowMs: savedAtMs + snapshot.SNAPSHOT_MAX_AGE_MS + 1 }), null);
  assert.ok(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY, nowMs: savedAtMs + snapshot.SNAPSHOT_MAX_AGE_MS }), "still there on the last moment before the limit");
});

test("a round in which nothing could be read is not kept, and a good one is not replaced by it", async (t) => {
  const trackerDir = tempTrackerDir(t);
  await snapshot.saveUsageLimitsSnapshot({ trackerDir, key: KEY, data: PAYLOAD });
  const allErrors = { fetched_at: "2026-12-09T02:00:00.000Z", claude: { configured: false, error: "429" }, codex: { configured: false } };
  assert.equal(await snapshot.saveUsageLimitsSnapshot({ trackerDir, key: KEY, data: allErrors }), false);
  assert.deepEqual(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }), PAYLOAD);
  // A file that says it holds a payload but does not is ignored too.
  fs.writeFileSync(path.join(trackerDir, snapshot.SNAPSHOT_FILE), JSON.stringify({ version: 1, key: KEY, saved_at: new Date().toISOString(), data: { fetched_at: "x" } }));
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }), null);
});

test("a missing or unreadable file is simply no saved payload", (t) => {
  const trackerDir = tempTrackerDir(t);
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }), null);
  fs.writeFileSync(path.join(trackerDir, snapshot.SNAPSHOT_FILE), "{not json");
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY }), null);
  assert.equal(snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY, maxAgeMs: 0 }), null);
});

test("a fresh answer that comes quickly is the answer, and the saved one is not even looked at", async () => {
  const seen = [];
  const result = await snapshot.snapshotFirst({
    fetchFresh: async () => PAYLOAD,
    readSaved: () => { seen.push("read"); return { old: true }; },
    onFresh: (payload) => seen.push(payload),
    waitMs: 50,
  });
  assert.deepEqual(result, { data: PAYLOAD, revalidating: false });
  assert.deepEqual(seen, [PAYLOAD]);
});

test("when the providers take longer than a moment, the saved payload is answered and the fresh one still arrives", async () => {
  const seen = [];
  const FRESH = { fetched_at: "2026-12-09T01:05:00.000Z", claude: { configured: true, plan_label: "Max" } };
  let asked = 0;
  const result = await snapshot.snapshotFirst({
    fetchFresh: () => { asked += 1; return sleep(300).then(() => FRESH); },
    readSaved: () => PAYLOAD,
    onFresh: (payload) => seen.push(payload),
    waitMs: 20,
  });
  assert.deepEqual(result, { data: { ...PAYLOAD, revalidating: true }, revalidating: true });
  assert.equal(asked, 1, "the providers are asked once");
  assert.deepEqual(seen, [], "and have not answered yet");
  await sleep(400);
  assert.deepEqual(seen, [FRESH], "their answer still reaches the caller that saves it");
});

test("with nothing saved, the request waits for the providers as it always did", async () => {
  const result = await snapshot.snapshotFirst({
    fetchFresh: () => sleep(120).then(() => PAYLOAD),
    readSaved: () => null,
    waitMs: 20,
  });
  assert.deepEqual(result, { data: PAYLOAD, revalidating: false });
});

test("a failed round is an error when nothing is saved, and not an unhandled one after a saved payload was answered", async () => {
  const failures = [];
  await assert.rejects(
    snapshot.snapshotFirst({ fetchFresh: () => Promise.reject(new Error("providers down")), readSaved: () => null, onFresh: (payload, error) => failures.push(error?.message), waitMs: 20 }),
    /providers down/,
  );
  assert.deepEqual(failures, ["providers down"]);

  const result = await snapshot.snapshotFirst({
    fetchFresh: () => sleep(60).then(() => Promise.reject(new Error("providers down later"))),
    readSaved: () => PAYLOAD,
    waitMs: 20,
  });
  assert.equal(result.revalidating, true);
  // node:test fails a test on an unhandled rejection: give it the chance to happen.
  await sleep(150);
});

// --- the local API, with the providers replaced by a controllable round ---

function createRequest({ method = "GET", headers = {} } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = headers;
  process.nextTick(() => req.emit("end"));
  return req;
}

function createResponse() {
  return {
    statusCode: null,
    body: Buffer.alloc(0),
    writeHead(statusCode) {
      this.statusCode = statusCode;
    },
    end(chunk) {
      this.body = chunk ? Buffer.from(chunk) : Buffer.alloc(0);
    },
  };
}

test("the limits endpoint answers the saved payload while the providers work, and only when the dashboard asks", async (t) => {
  const usageLimits = require("../src/lib/usage-limits");
  const { createLocalApiHandler } = require("../src/lib/local-api");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "tt-limits-snapshot-home-"));
  const trackerDir = path.join(home, ".tokentracker", "tracker");
  fs.mkdirSync(trackerDir, { recursive: true });
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const real = { getUsageLimits: usageLimits.getUsageLimits, resetUsageLimitsCache: usageLimits.resetUsageLimitsCache };
  const calls = [];
  const SLOW = 250;
  const stubRound = (planLabel) => {
    usageLimits.getUsageLimits = async (options) => {
      calls.push(options);
      await sleep(SLOW);
      return { fetched_at: new Date().toISOString(), claude: { configured: true, plan_label: planLabel }, customCredits: { configured: options.allowCustomCredits, plan_label: "gateway" } };
    };
    usageLimits.resetUsageLimitsCache = () => {};
  };
  t.after(() => {
    Object.assign(usageLimits, real);
    if (prevHome === undefined) delete process.env.HOME; else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = prevUserProfile;
    fs.rmSync(home, { recursive: true, force: true });
  });

  const handler = createLocalApiHandler({ queuePath: path.join(home, "queue.jsonl"), trackerDataDir: trackerDir });
  const get = async (query, headers = {}) => {
    const started = Date.now();
    const res = createResponse();
    assert.equal(await handler(createRequest({ headers }), res, new URL(`http://127.0.0.1/functions/tokentracker-usage-limits${query}`)), true);
    return { status: res.statusCode, body: JSON.parse(res.body.toString("utf8")), ms: Date.now() - started };
  };

  const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
  await snapshot.saveUsageLimitsSnapshot({
    trackerDir,
    key: KEY,
    data: { fetched_at: new Date(twoMinutesAgo).toISOString(), claude: { configured: true, plan_label: "Pro" } },
  });
  stubRound("Max");

  // The dashboard's read: answered at once with what was saved, marked as being refreshed.
  const quick = await get("?snapshot=1");
  assert.equal(quick.status, 200);
  assert.equal(quick.body.revalidating, true);
  assert.equal(quick.body.claude.plan_label, "Pro");
  assert.equal(Date.parse(quick.body.fetched_at), twoMinutesAgo, "the payload keeps its own age");
  assert.ok(quick.ms < SLOW, `answered before the providers finished (${quick.ms} ms)`);

  // The round went on behind it and replaced the saved payload. Waited for and
  // not slept through: on a busy machine the round outlasts its own pause.
  const replacedBy = Date.now() + 10_000;
  while (snapshot.readUsageLimitsSnapshot({ trackerDir, key: KEY })?.claude?.plan_label !== "Max") {
    assert.ok(Date.now() < replacedBy, "the round behind the first read replaces the saved payload");
    await sleep(20);
  }

  // The refresh button's read waits for the providers and says nothing about a saved payload.
  calls.length = 0;
  const forced = await get("?refresh=1&snapshot=1");
  assert.equal(forced.status, 200);
  assert.equal(forced.body.revalidating, undefined);
  assert.equal(forced.body.claude.plan_label, "Max");
  assert.ok(forced.ms >= SLOW - 50, `waited for the providers (${forced.ms} ms)`);
  assert.equal(calls[0].forceRefresh, true);

  // A native poller's read waits too, as before.
  const plain = await get("");
  assert.equal(plain.body.revalidating, undefined);
  assert.ok(plain.ms >= SLOW - 50, `waited for the providers (${plain.ms} ms)`);
  assert.equal(calls[1].forceRefresh, false);
});

test("a saved payload is never answered under another provider selection, nor to a reader it was not saved for", async (t) => {
  const usageLimits = require("../src/lib/usage-limits");
  const { createLocalApiHandler } = require("../src/lib/local-api");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "tt-limits-snapshot-home-"));
  const trackerDir = path.join(home, ".tokentracker", "tracker");
  fs.mkdirSync(trackerDir, { recursive: true });
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const real = { getUsageLimits: usageLimits.getUsageLimits, resetUsageLimitsCache: usageLimits.resetUsageLimitsCache };
  const SLOW = 250;
  usageLimits.getUsageLimits = async () => {
    await sleep(SLOW);
    return { fetched_at: new Date().toISOString(), claude: { configured: true, plan_label: "Max" } };
  };
  usageLimits.resetUsageLimitsCache = () => {};
  t.after(() => {
    Object.assign(usageLimits, real);
    if (prevHome === undefined) delete process.env.HOME; else process.env.HOME = prevHome;
    if (prevUserProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = prevUserProfile;
    fs.rmSync(home, { recursive: true, force: true });
  });

  const handler = createLocalApiHandler({ queuePath: path.join(home, "queue.jsonl"), trackerDataDir: trackerDir });
  const authRes = createResponse();
  await handler(createRequest(), authRes, new URL("http://127.0.0.1/api/local-auth"));
  const headers = { "x-tokentracker-local-auth": JSON.parse(authRes.body.toString("utf8")).token };
  const get = async (query, reqHeaders) => {
    const started = Date.now();
    const res = createResponse();
    await handler(createRequest({ headers: reqHeaders }), res, new URL(`http://127.0.0.1/functions/tokentracker-usage-limits${query}`));
    return { body: JSON.parse(res.body.toString("utf8")), ms: Date.now() - started };
  };

  // Saved for a signed-in reader of the custom gateway, with Devin on.
  await snapshot.saveUsageLimitsSnapshot({
    trackerDir,
    key: snapshot.snapshotSelectionKey({ devinEnabled: true, hiddenProviders: [], allowCustomCredits: true }),
    data: { fetched_at: new Date().toISOString(), claude: { configured: true, plan_label: "Pro" }, customCredits: { configured: true } },
  });
  // A request without those is another selection: it waits.
  const other = await get("?snapshot=1");
  assert.equal(other.body.revalidating, undefined);
  assert.ok(other.ms >= SLOW - 50);
  // Signed in but without Devin: another selection again.
  const signedIn = await get("?snapshot=1", headers);
  assert.equal(signedIn.body.revalidating, undefined);
  assert.ok(signedIn.ms >= SLOW - 50);
  // The selection it was saved for is answered at once, and redacted like any payload.
  const own = await get("?devin=1&snapshot=1", headers);
  assert.equal(own.body.revalidating, true);
  assert.equal(own.body.claude.plan_label, "Pro");
  assert.ok(own.ms < SLOW);
});
