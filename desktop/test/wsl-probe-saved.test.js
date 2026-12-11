"use strict";

const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { test, beforeEach, afterEach } = require("node:test");

const wsl = require("../src/lib/wsl-probe");

const HOUR = 3_600_000;
const YEAR = 365 * 24 * HOUR;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const win32 = process.platform === "win32";

let trackerDir;
let realExecFileSync;
let realExecFile;
let unexpected = [];
let previousMode = process.env.TOKENTRACKER_WSL_MODE;

beforeEach(() => {
  delete process.env.TOKENTRACKER_WSL_MODE;
  trackerDir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-wsl-saved-"));
  fs.writeFileSync(path.join(trackerDir, "cursors.json"), "{}");
  unexpected = [];
  realExecFileSync = cp.execFileSync;
  realExecFile = cp.execFile;
  // Nothing in this file may reach a real wsl.exe.
  const refuse = (name) => (...args) => {
    unexpected.push(`${name} ${args[1]?.join?.(" ")}`);
    throw Object.assign(new Error("wsl.exe must not run in this test"), { code: "ENOENT" });
  };
  cp.execFileSync = refuse("execFileSync");
  cp.execFile = refuse("execFile");
});

afterEach(() => {
  cp.execFileSync = realExecFileSync;
  cp.execFile = realExecFile;
  wsl.resetWslProbeCache();
  if (previousMode === undefined) delete process.env.TOKENTRACKER_WSL_MODE;
  else process.env.TOKENTRACKER_WSL_MODE = previousMode;
  fs.rmSync(trackerDir, { recursive: true, force: true });
});

// A stand-in for wsl.exe: the distro list with each distro's state, and the
// user each distro answers with. Every call is recorded.
function fakeWsl({ list, users = {}, failUser = null, failList = null } = {}) {
  const distros = list || [["Ubuntu", "running", 2, true], ["Docker", "stopped", 2, false]];
  const calls = [];
  const execFile = (file, args, options, callback) => {
    calls.push(args.join(" "));
    setImmediate(() => {
      if (args[0] === "-l") {
        if (failList) return callback(Object.assign(new Error(failList === "ENOENT" ? "wsl is not installed" : "wsl took too long"), { code: failList }));
        const lines = ["  NAME              STATE           VERSION"];
        for (const [name, state, version, isDefault] of distros) {
          lines.push(`  ${isDefault ? "*" : " "} ${name.padEnd(16)} ${state.padEnd(15)} ${version}`);
        }
        return callback(null, `${lines.join("\r\n")}\r\n`);
      }
      const name = args[1];
      if (name === failUser) return callback(new Error("distro did not start"));
      callback(null, `${users[name] || ""}\n`);
    });
  };
  return { execFile, calls };
}

function distro(name, state, user, extra = {}) {
  return { name, version: 2, isDefault: false, state, user, ...extra };
}

function saveProbe({ probedAtMs = Date.now(), distros, error = null }) {
  fs.writeFileSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE), JSON.stringify({
    version: 1, probed_at: new Date(probedAtMs).toISOString(), error, distros,
  }));
}

const readProbe = () => wsl.readSavedProbe(trackerDir);
const state = (extra = {}) => wsl.getWslProbeState({ trackerDir, platform: "win32", env: {}, ...extra });
const summary = (value) => value.distros.map((d) => [d.name, d.user, d.skipped]);
const refresh = (fake, extra = {}) => wsl.refreshWslProbe({
  trackerDir, platform: "win32", env: {}, execFile: fake.execFile, ...extra,
});
// Waits for a refresh that a reader started in the background.
async function settled() {
  for (let i = 0; i < 200 && state().refreshing; i += 1) await sleep(10);
  assert.equal(state().refreshing, false, "the background refresh did not finish");
}

// --- reading the list ---

test("parseWslList reads each distro's state next to the shape every reader knows", () => {
  const raw = "  NAME            STATE           VERSION\n" +
    "* Ubuntu          Running         2\n" +
    "  Debian-22.04    Stopped         1\n" +
    "  Odious         Angehalten      2\n";
  const { distros, states } = wsl.parseWslList(raw);
  assert.deepEqual(wsl.parseWslListVerbose(raw), distros);
  assert.deepEqual(distros.map((d) => d.name), ["Ubuntu", "Debian-22.04", "Odious"]);
  assert.deepEqual([...states], [["Ubuntu", "running"], ["Debian-22.04", "stopped"], ["Odious", null]]);
  assert.deepEqual(wsl.parseWslList(undefined), { distros: [], states: new Map() });
});

// --- the saved answer ---

test("a fresh saved answer serves every reader with no call to wsl.exe", () => {
  saveProbe({ distros: [distro("Ubuntu", "stopped", "alice", { isDefault: true })] });
  wsl.configureWslProbe({ trackerDir });

  assert.deepEqual(wsl.probeWslDistros(), [{ name: "Ubuntu", version: 2, isDefault: true }]);
  const home = ["\\\\wsl$\\Ubuntu\\home\\alice\\.app", "\\\\wsl.localhost\\Ubuntu\\home\\alice\\.app"];
  const seen = [];
  assert.equal(wsl.discoverWslHome(".app", { existsSync: (candidate) => (seen.push(candidate), candidate === home[1]) }), home[1]);
  assert.deepEqual(seen, home);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(summary(state()), [["Ubuntu", "alice", false]]);
  assert.equal(state().due, false);
});

test("a broken or foreign saved file is no answer at all", () => {
  const file = path.join(trackerDir, wsl.SAVED_PROBE_FILE);
  for (const content of ["", "{not json", '{"version":2,"probed_at":"x","distros":[]}', '{"version":1,"probed_at":"yesterday","distros":{}}']) {
    fs.writeFileSync(file, content);
    assert.equal(readProbe(), null, content);
  }
});

test("the first probe on a machine leaves a stopped distro alone and keeps what it found", async () => {
  const fake = fakeWsl({ users: { Ubuntu: "alice", Docker: "root" } });

  const prewarmed = await wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: fake.execFile });

  assert.deepEqual(prewarmed, { distros: 2, users: [] });
  // Only the running distro is asked for its user: the stopped one is not woken for a name.
  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami"]);
  assert.deepEqual(summary(state()), [["Ubuntu", "alice", false], ["Docker", "", true]]);
  // Reading a root does not wake it either.
  const seen = [];
  wsl.discoverWslHome(".app", { existsSync: (candidate) => (seen.push(candidate), false) });
  assert.deepEqual(seen, ["\\\\wsl$\\Ubuntu\\home\\alice\\.app", "\\\\wsl.localhost\\Ubuntu\\home\\alice\\.app"]);
  assert.deepEqual(unexpected, []);
  // And the answer is on disk for the next start.
  assert.deepEqual(readProbe().users, new Map([["Ubuntu", "alice"]]));
  assert.equal(readProbe().states.get("Docker"), "stopped");
  assert.equal(wsl.readSavedProbe(path.join(trackerDir, "nowhere")), null);
});

test("a server start runs nothing while the answer is fresh, and confirms it once it is a day old", async () => {
  const now = Date.now();
  const distros = [distro("Ubuntu", "running", "alice", { isDefault: true }), distro("Docker", "stopped", "root")];
  saveProbe({ probedAtMs: now - 60_000, distros });
  const fresh = fakeWsl({ users: { Ubuntu: "bob" } });

  await wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: fresh.execFile, nowMs: now });

  assert.deepEqual(fresh.calls, [], "a fresh answer is not confirmed again");
  assert.deepEqual(summary(state()), [["Ubuntu", "alice", false], ["Docker", "root", false]]);

  wsl.resetWslProbeCache();
  saveProbe({ probedAtMs: now - 25 * HOUR, distros });
  const due = fakeWsl({ users: { Ubuntu: "bob" } });

  await wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: due.execFile, nowMs: now });

  // The running distro is asked again; the stopped one keeps the name it had.
  assert.deepEqual(due.calls, ["-l -v", "-d Ubuntu -e whoami"]);
  assert.deepEqual(summary(state()), [["Ubuntu", "bob", false], ["Docker", "root", false]]);
  assert.equal(state().probedAt, new Date(now).toISOString());
  assert.deepEqual(readProbe().users, new Map([["Ubuntu", "bob"], ["Docker", "root"]]));
});

test("the refresh button asks every distro, stopped ones included, and takes the new user", async () => {
  const now = Date.now();
  saveProbe({
    probedAtMs: now - 60_000,
    distros: [distro("Ubuntu", "running", "alice", { isDefault: true }), distro("Docker", "stopped", "")],
  });
  const fake = fakeWsl({ users: { Ubuntu: "bob", Docker: "root" } });

  const refreshed = await refresh(fake, { manual: true, nowMs: now });

  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami", "-d Docker -e whoami"]);
  assert.deepEqual(summary(refreshed), [["Ubuntu", "bob", false], ["Docker", "root", false]]);
  assert.equal(refreshed.probedAt, new Date(now).toISOString());
  const seen = [];
  wsl.discoverWslHome(".app", { existsSync: (candidate) => (seen.push(candidate), false) });
  assert.deepEqual(seen, ["\\\\wsl$\\Ubuntu\\home\\bob\\.app", "\\\\wsl.localhost\\Ubuntu\\home\\bob\\.app", "\\\\wsl$\\Docker\\home\\root\\.app", "\\\\wsl.localhost\\Docker\\home\\root\\.app"]);
});

test("a distro left alone is asked once it is running, without moving the time of the last check", async () => {
  const now = Date.now();
  saveProbe({ probedAtMs: now - 60_000, distros: [distro("Ubuntu", "stopped", "")] });
  const fake = fakeWsl({ list: [["Ubuntu", "running", 2, false]], users: { Ubuntu: "alice" } });

  const rechecked = await refresh(fake, { nowMs: now });

  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami"]);
  assert.deepEqual(summary(rechecked), [["Ubuntu", "alice", false]]);
  assert.equal(rechecked.probedAt, new Date(now - 60_000).toISOString(), "not due: the interval is not restarted");
  assert.deepEqual(readProbe().users, new Map([["Ubuntu", "alice"]]));
  // Still stopped: nothing is asked, and it stays left alone.
  wsl.resetWslProbeCache();
  saveProbe({ probedAtMs: now - 60_000, distros: [distro("Ubuntu", "stopped", "")] });
  const idle = fakeWsl({ list: [["Ubuntu", "stopped", 2, false]], users: { Ubuntu: "alice" } });
  assert.deepEqual(summary(await refresh(idle, { nowMs: now + wsl.WSL_RECHECK_MIN_GAP_MS + 1 })), [["Ubuntu", "", true]]);
  assert.deepEqual(idle.calls, ["-l -v"]);
});

// The refresh a reader starts goes in with this process's own platform, which
// is what the server runs under, so there is something to watch on Windows only.
test("a reader that finds the answer due gets it at once and a new one behind it", { skip: !win32 }, async () => {
  const now = Date.now();
  saveProbe({ probedAtMs: now - 25 * HOUR, distros: [distro("Ubuntu", "running", "alice", { isDefault: true })] });
  const fake = fakeWsl({ list: [["Ubuntu", "running", 2, true]], users: { Ubuntu: "bob" } });
  // The server started while the answer was still fresh; a day later a reader
  // in it finds it due. The refresh a reader starts uses the real entry point.
  await wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: fake.execFile, nowMs: now - 24 * HOUR });
  cp.execFile = fake.execFile;

  assert.deepEqual(wsl.probeWslDistros(), [{ name: "Ubuntu", version: 2, isDefault: true }]);
  assert.equal(state().distros[0].user, "alice", "the saved answer, before the new one arrives");
  await settled();

  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami"]);
  assert.deepEqual(summary(state()), [["Ubuntu", "bob", false]]);
  assert.ok(Date.parse(state().probedAt) >= now, "stamped with the time of this check");
  // Not again until the interval has passed, nor soon because of the recheck.
  cp.execFile = () => { unexpected.push("execFile again"); throw new Error("must not run"); };
  wsl.probeWslDistros();
  await sleep(30);
  assert.deepEqual(unexpected, []);
  // What this process confirmed is what it keeps answering with.
  assert.deepEqual(summary(state()), [["Ubuntu", "bob", false]]);
});

test("a distro whose user the server start is asking for is not probed a second time by a reader", async () => {
  // Last time Ubuntu did not answer, so its user is still unknown.
  saveProbe({ probedAtMs: Date.now() - 25 * HOUR, distros: [distro("Ubuntu", "running", "", { isDefault: true })] });
  const fake = fakeWsl({ list: [["Ubuntu", "running", 2, true]], users: { Ubuntu: "bob" } });
  const pending = wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: fake.execFile }); // the server start
  const seen = [];
  assert.equal(wsl.discoverWslHome(".app", { existsSync: (candidate) => (seen.push(candidate), false) }), null);
  assert.deepEqual(seen, []);
  await pending;
  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami"]);
  assert.deepEqual(unexpected, [], "the reader did not start a probe of its own");
  assert.deepEqual(summary(state()), [["Ubuntu", "bob", false]]);
});

test("a distro that did not answer keeps what was known of it", async () => {
  const now = Date.now();
  saveProbe({
    probedAtMs: now - 25 * HOUR,
    distros: [distro("Ubuntu", "running", "alice", { isDefault: true }), distro("Docker", "running", "root")],
  });
  const fake = fakeWsl({ list: [["Ubuntu", "running", 2, true], ["Docker", "running", 2, false]], users: { Ubuntu: "bob" }, failUser: "Docker" });

  const after = await refresh(fake, { nowMs: now });

  // The rest are not waited out after a distro fails.
  assert.deepEqual(fake.calls, ["-l -v", "-d Ubuntu -e whoami", "-d Docker -e whoami"]);
  assert.deepEqual(summary(after), [["Ubuntu", "bob", false], ["Docker", "root", false]]);
  assert.equal(after.error, "distro did not start");
  assert.equal(readProbe().users.get("Docker"), "root");
});

// A wsl.exe that is not there is a state of the machine and is kept as the
// answer for the interval; a list that merely failed is not, so that the next
// reader asks again.
test("when wsl.exe is not there, what was known stays known and that is kept", async () => {
  const now = Date.now();
  const distros = [distro("Ubuntu", "running", "alice", { isDefault: true })];
  saveProbe({ probedAtMs: now - 25 * HOUR, distros });
  const failing = fakeWsl({ failList: "ENOENT" });

  const after = await refresh(failing, { nowMs: now });

  assert.deepEqual(failing.calls, ["-l -v"]);
  assert.deepEqual(summary(after), [["Ubuntu", "alice", false]]);
  assert.equal(after.error, "wsl is not installed");
  assert.equal(readProbe().error, "wsl is not installed");

  fs.rmSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE));
  wsl.resetWslProbeCache();
  const nothing = await refresh(failing, { nowMs: now });
  assert.deepEqual(summary(nothing), []);
  assert.equal(nothing.error, "wsl is not installed");
  assert.deepEqual(readProbe().distros, []);
  assert.equal(readProbe().probedAtMs, now);
});

test("when the list merely fails, nothing is saved over the answer and the next reader asks again", async () => {
  const now = Date.now();
  const distros = [distro("Ubuntu", "running", "alice", { isDefault: true })];
  saveProbe({ probedAtMs: now - 25 * HOUR, distros });
  const slow = fakeWsl({ failList: "ETIMEDOUT" });
  const before = fs.readFileSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE), "utf8");

  const after = await refresh(slow, { nowMs: now });

  assert.deepEqual(summary(after), [["Ubuntu", "alice", false]]);
  assert.equal(after.error, "wsl took too long", "and the settings page says so");
  assert.equal(fs.readFileSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE), "utf8"), before, "the saved answer is not written over");
  assert.equal(state().probedAt, new Date(now - 25 * HOUR).toISOString(), "nor is it counted as checked");

  // Nothing on disk at all: still nothing after a failure that says nothing.
  fs.rmSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE));
  wsl.resetWslProbeCache();
  assert.deepEqual(summary(await refresh(slow, { nowMs: now })), []);
  assert.equal(fs.existsSync(path.join(trackerDir, wsl.SAVED_PROBE_FILE)), false);
  // A reader in this process answers with what the failed refresh left, and
  // does not ask again behind it; a process with nothing saved asks wsl.exe itself.
  unexpected.length = 0;
  assert.deepEqual(wsl.probeWslDistros(), []);
  assert.deepEqual(unexpected, []);
  wsl.resetWslProbeCache();
  wsl.configureWslProbe({ trackerDir });
  assert.deepEqual(wsl.probeWslDistros(), []);
  assert.deepEqual(unexpected, ["execFileSync -l -v"]);
});

test("a user another process learned meanwhile is not written over", async () => {
  const now = Date.now();
  saveProbe({ probedAtMs: now - 60_000, distros: [distro("Ubuntu", "running", "", { isDefault: true })] });
  wsl.configureWslProbe({ trackerDir });
  assert.deepEqual(summary(state()), [["Ubuntu", "", false]]);
  // Another process (a sync) asked Ubuntu and saved its answer.
  saveProbe({ probedAtMs: now - 60_000, distros: [distro("Ubuntu", "running", "carol", { isDefault: true })] });

  // This one asks too and gets nothing back: what it saves keeps Carol's name.
  const silent = fakeWsl({ list: [["Ubuntu", "running", 2, true]], users: {} });
  await refresh(silent, { manual: true, nowMs: now });

  assert.equal(readProbe().users.get("Ubuntu"), "carol");
});

test("an answer that did not change is not written again", async () => {
  const now = Date.now();
  const file = path.join(trackerDir, wsl.SAVED_PROBE_FILE);
  saveProbe({ probedAtMs: now - 60_000, distros: [distro("Ubuntu", "stopped", "", { isDefault: true })] });
  wsl.configureWslProbe({ trackerDir });
  const written = fs.statSync(file).mtimeMs;
  await sleep(30);

  // Looked at again, still stopped: same answer.
  await refresh(fakeWsl({ list: [["Ubuntu", "stopped", 2, true]], users: { Ubuntu: "alice" } }), { nowMs: now + wsl.WSL_RECHECK_MIN_GAP_MS + 1 });

  assert.equal(fs.statSync(file).mtimeMs, written);
});

// --- the setting ---

test("the setting decides whether WSL is looked in at all, unless the environment says so", () => {
  wsl.configureWslProbe({ trackerDir, policy: { enabled: false, probeIntervalHours: 24 } });
  assert.equal(wsl.shouldProbeWsl({}), false);
  assert.equal(wsl.shouldProbeWsl({ TOKENTRACKER_WSL_MODE: "wsl-first" }), true, "an explicit mode wins");
  assert.equal(wsl.shouldProbeWsl({ TOKENTRACKER_WSL_MODE: "native-only" }), false);
  assert.equal(wsl.discoverWslHome(".app"), null);
  assert.equal(state().enabled, false);
  assert.equal(state({ env: { TOKENTRACKER_WSL_MODE: "both" } }).mode, "both", "shown as decided by the environment");
});

test("turned off, nothing is probed and the saved answer is kept", async () => {
  saveProbe({ probedAtMs: Date.now() - 25 * HOUR, distros: [distro("Ubuntu", "stopped", "", { isDefault: true })] });
  fs.writeFileSync(path.join(trackerDir, "config.json"), JSON.stringify({ wsl: { enabled: false, probeIntervalHours: 0 } }));
  const fake = fakeWsl();

  await wsl.prewarmWslProbeCache({ trackerDir, platform: "win32", env: {}, execFile: fake.execFile });

  assert.deepEqual(fake.calls, []);
  assert.equal(state().intervalHours, 0);
  assert.equal(state().enabled, false);
});

test("the interval says when the saved answer is confirmed again", () => {
  const now = Date.now();
  saveProbe({ probedAtMs: now - 23 * HOUR, distros: [] });
  assert.equal(state().due, false, "the default is a day");
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: 6 }, now), true);
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: 0 }, now), false, "every start: not in the middle of one");
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: 0 }, now, true), true);
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: -1 }, now + 100 * YEAR), false, "only when asked");
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: "24" }, now), false, "an unknown value is the default");
  assert.equal(wsl.isWslProbeDue({ probeIntervalHours: "24" }, now + HOUR), true);
});

test("the policy is read from config.json and falls back to the defaults", () => {
  assert.deepEqual(wsl.readWslProbePolicy(trackerDir), { enabled: true, probeIntervalHours: 24 });
  fs.writeFileSync(path.join(trackerDir, "config.json"), JSON.stringify({ proxy: { mode: "off" }, wsl: { enabled: false, probeIntervalHours: 168 } }));
  assert.deepEqual(wsl.readWslProbePolicy(trackerDir), { enabled: false, probeIntervalHours: 168 });
  wsl.configureWslProbe({ trackerDir });
  assert.equal(wsl.shouldProbeWsl({}), false, "configureWslProbe read it on the way in");
  wsl.setWslProbePolicy({ enabled: true, probeIntervalHours: 6 });
  assert.equal(wsl.shouldProbeWsl({}), true, "and a saved change applies at once");
  wsl.resetWslProbeCache();
  fs.writeFileSync(path.join(trackerDir, "config.json"), "{not json");
  assert.deepEqual(wsl.readWslProbePolicy(trackerDir), { enabled: true, probeIntervalHours: 24 });
  fs.writeFileSync(path.join(trackerDir, "config.json"), JSON.stringify({ wsl: { enabled: "no", probeIntervalHours: 3 } }));
  assert.deepEqual(wsl.readWslProbePolicy(trackerDir), { enabled: true, probeIntervalHours: 24 });
});

test("a settings request with an unknown value is refused, not replaced", () => {
  assert.deepEqual(wsl.parseWslProbePolicyPayload({ enabled: false }), { ok: true, value: { enabled: false, probeIntervalHours: 24 } });
  assert.deepEqual(wsl.parseWslProbePolicyPayload({ enabled: true, probeIntervalHours: -1 }), { ok: true, value: { enabled: true, probeIntervalHours: -1 } });
  // Not given is the default; anything else that is not one of the intervals is refused.
  assert.deepEqual(wsl.parseWslProbePolicyPayload({ probeIntervalHours: null }), { ok: true, value: { enabled: true, probeIntervalHours: 24 } });
  for (const bad of [null, [], "x", { enabled: "no" }, { probeIntervalHours: 3 }, { probeIntervalHours: "6" }, { probeIntervalHours: 1.5 }]) {
    assert.equal(wsl.parseWslProbePolicyPayload(bad).ok, false, JSON.stringify(bad));
  }
});

test("a process that was never told where its files are probes as before and writes nothing", () => {
  assert.equal(wsl.shouldProbeWsl({}), true);
  // The reader would run wsl.exe here; in this file that is refused and nothing is saved.
  assert.deepEqual(wsl.probeWslDistros(), []);
  assert.deepEqual(unexpected, ["execFileSync -l -v"]);
  assert.deepEqual(fs.readdirSync(trackerDir), ["cursors.json"]);
  assert.equal(state({ trackerDir: undefined }).distros.length, 0);
});

test("a sync process answers from the saved file and never starts a refresh of its own", async () => {
  const now = Date.now();
  saveProbe({ probedAtMs: now - 25 * HOUR, distros: [distro("Ubuntu", "stopped", "", { isDefault: true })] });
  wsl.configureWslProbe({ trackerDir }); // as cmdSync does

  assert.deepEqual(wsl.probeWslDistros(), [{ name: "Ubuntu", version: 2, isDefault: true }]);
  await sleep(30);
  assert.deepEqual(unexpected, []);
  assert.equal(wsl.readSavedProbe(trackerDir).probedAtMs, now - 25 * HOUR, "still the old answer, for the server to confirm");
  assert.equal(state().refreshing, false);
});

test("off Windows there is nothing to probe", async () => {
  saveProbe({ distros: [distro("Ubuntu", "running", "alice")] });
  const fake = fakeWsl();
  const elsewhere = { trackerDir, platform: "linux", env: {}, execFile: fake.execFile };
  assert.deepEqual(await wsl.prewarmWslProbeCache(elsewhere), { distros: 0, users: [] });
  assert.equal((await wsl.refreshWslProbe(elsewhere)).supported, false);
  assert.deepEqual(fake.calls, []);
});

// --- the local API ---

function request({ method = "GET", headers = {}, body } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = headers;
  process.nextTick(() => {
    if (body != null) req.emit("data", Buffer.from(body));
    req.emit("end");
  });
  return req;
}

function response() {
  return {
    statusCode: null,
    body: Buffer.alloc(0),
    setHeader() {},
    writeHead(statusCode) {
      this.statusCode = statusCode;
    },
    end(chunk) {
      this.body = chunk ? Buffer.from(chunk) : Buffer.alloc(0);
    },
  };
}

const ENDPOINT = "/functions/tokentracker-wsl-probe";

async function startApi(t, fake) {
  const { createLocalApiHandler } = require("../src/lib/local-api");
  const handler = createLocalApiHandler({ queuePath: path.join(trackerDir, "queue.jsonl"), trackerDataDir: trackerDir });
  const call = async (url, options) => {
    const res = response();
    assert.equal(await handler(request(options), res, new URL(`http://127.0.0.1${url}`)), true);
    return { status: res.statusCode, body: res.body.length ? JSON.parse(res.body.toString("utf8")) : null };
  };
  const auth = await call("/api/local-auth");
  const headers = { "x-tokentracker-local-auth": auth.body.token };
  // The refresh the settings page starts is replaced: no real wsl.exe here.
  const real = { refreshWslProbe: wsl.refreshWslProbe };
  const started = [];
  wsl.refreshWslProbe = async (options) => {
    started.push(options);
    return { ...(await real.refreshWslProbe({ ...options, execFile: fake.execFile })) };
  };
  t.after(() => { wsl.refreshWslProbe = real.refreshWslProbe; });
  return { call, headers, started };
}

test("the settings page reads the saved answer and re-probes or changes the setting with local-auth", { skip: !win32 }, async (t) => {
  saveProbe({ probedAtMs: Date.now() - 60_000, distros: [distro("Ubuntu", "running", "alice", { isDefault: true })] });
  const api = await startApi(t, fakeWsl({ list: [["Ubuntu", "running", 2, true]], users: { Ubuntu: "alice" } }));

  const read = await api.call(ENDPOINT);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body.distros.map((d) => [d.name, d.user, d.skipped]), [["Ubuntu", "alice", false]]);
  assert.equal(read.body.supported, true);
  assert.equal(read.body.intervalHours, 24);

  const anonymous = await api.call(ENDPOINT, { method: "POST", body: JSON.stringify({ action: "refresh" }) });
  assert.equal(anonymous.status, 401);
  assert.deepEqual(api.started, []);

  const refreshed = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify({ action: "refresh" }) });
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.body.ok, true);
  assert.equal(api.started[0].manual, true);
  assert.ok(api.started[0].budgetMs > 0, "the wait is bounded");

  const saved = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify({ action: "configure", probeIntervalHours: -1 }) });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.ok, true);
  assert.equal(saved.body.intervalHours, -1, "only when asked from now on");
  assert.equal(saved.body.refreshing, false, "changing the interval starts no check");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(trackerDir, "config.json"), "utf8")).wsl, { enabled: true, probeIntervalHours: -1 });
  assert.equal(wsl.shouldProbeWsl({}), true, "still looked in");
  assert.equal(api.started.length, 1);

  const off = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify({ action: "configure", enabled: false }) });
  assert.equal(off.body.enabled, false);
  assert.equal(wsl.shouldProbeWsl({}), false);
  assert.equal(api.started.length, 1, "turning it off starts nothing either");

  const on = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify({ action: "configure", enabled: true }) });
  assert.equal(on.body.enabled, true);
  assert.equal(wsl.shouldProbeWsl({}), true);
  await settled();
  assert.equal(api.started.length, 2, "turned back on: the list is read again, behind the answer");
  assert.notEqual(api.started[1].manual, true, "the automatic kind, not the button's");

  for (const [body, message] of [
    [{ action: "configure", probeIntervalHours: 3 }, "probeIntervalHours must be one of -1, 0, 6, 24, 168"],
    [{ action: "configure", enabled: "no" }, "enabled must be true or false"],
    [{ action: "remove" }, "action must be refresh or configure"],
  ]) {
    const refused = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify(body) });
    assert.equal(refused.status, 400, JSON.stringify(body));
    assert.equal(refused.body.error, message);
  }
  const wrongMethod = await api.call(ENDPOINT, { method: "DELETE", headers: api.headers });
  assert.equal(wrongMethod.status, 405);
  assert.deepEqual(unexpected, []);
});

test("somewhere else than Windows the endpoint only says so", { skip: win32 }, async (t) => {
  const api = await startApi(t, fakeWsl());
  const read = await api.call(ENDPOINT);
  assert.equal(read.status, 200);
  assert.equal(read.body.supported, false);
  const refreshed = await api.call(ENDPOINT, { method: "POST", headers: api.headers, body: JSON.stringify({ action: "refresh" }) });
  assert.equal(refreshed.body.supported, false);
});
