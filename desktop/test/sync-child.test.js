"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { runSyncChild } = require("../src/commands/sync-child");

// The server's startup sync runs in a child process, so that the parsers
// inside it hold that process rather than the server's event loop.
//   node --test test/sync-child.test.js

// Stands in for child_process.spawn: each call hands back a child that the
// test ends by hand, and keeps what it was asked for.
function fakeSpawn() {
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter();
    child.stderr = new PassThrough();
    calls.push({ child, command, args, options });
    return child;
  };
  return { calls, spawnImpl };
}

// A sink for the error output the sync's is passed on to.
function sink() {
  const stream = new PassThrough();
  let text = "";
  stream.on("data", (chunk) => { text += chunk; });
  return { stream, text: () => text };
}

test("the sync runs as a process of its own, with the arguments and the environment it is given", async () => {
  const { calls, spawnImpl } = fakeSpawn();
  const env = { PATH: "somewhere", TOKENTRACKER_WSL_MODE: "auto" };
  const run = runSyncChild(["--auto"], { env, spawnImpl, errorOutput: sink().stream });
  assert.equal(calls.length, 1);
  const { child, command, args, options } = calls[0];
  assert.equal(command, process.execPath);
  assert.deepEqual(args, [path.join(__dirname, "..", "bin", "tracker.js"), "sync", "--auto"]);
  assert.equal(options.env, env, "the environment is handed over, not rebuilt");
  assert.equal(options.windowsHide, true);
  assert.deepEqual(options.stdio, ["ignore", "inherit", "pipe"]);

  child.emit("close", 0, null);
  await run;
});

test("a sync that said nothing is reported by how it ended", async () => {
  for (const [code, signal, expected] of [[1, null, "sync exited with 1"], [null, "SIGTERM", "sync exited with signal SIGTERM"]]) {
    const { calls, spawnImpl } = fakeSpawn();
    const run = runSyncChild(["--auto"], { spawnImpl, errorOutput: sink().stream });
    calls[0].child.emit("close", code, signal);
    await assert.rejects(run, { message: expected });
  }
});

test("a failed sync is reported in its own words, and its error output is passed on", async () => {
  const { calls, spawnImpl } = fakeSpawn();
  const output = sink();
  const run = runSyncChild(["--auto"], { spawnImpl, errorOutput: output.stream });
  const said = [
    "Error: EACCES: permission denied, open 'cursors.json'",
    "    at Object.writeFileSync (node:fs:...)","",
  ].join("\n");
  calls[0].child.stderr.write(said.slice(0, 20));
  calls[0].child.stderr.write(said.slice(20));
  calls[0].child.emit("close", 1, null);
  await assert.rejects(run, { message: "EACCES: permission denied, open 'cursors.json'" });
  assert.equal(output.text(), said);
});

test("a sync that ends badly after saying why names that, not the exit", async () => {
  const { calls, spawnImpl } = fakeSpawn();
  const run = runSyncChild(["--auto"], { spawnImpl, errorOutput: sink().stream });
  calls[0].child.stderr.write("skipped: another sync is running\n");
  calls[0].child.emit("close", 2, null);
  await assert.rejects(run, { message: "skipped: another sync is running" });
});

test("a sync that could not be started rejects", async () => {
  const { calls, spawnImpl } = fakeSpawn();
  const run = runSyncChild(["--auto"], { spawnImpl, errorOutput: sink().stream });
  calls[0].child.emit("error", new Error("spawn node ENOENT"));
  await assert.rejects(run, /ENOENT/);
});

test("the real command runs and comes back cleanly where there is nothing to sync", { timeout: 90000 }, async (t) => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "tt-sync-child-"));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, "AppData", "Roaming"),
    LOCALAPPDATA: path.join(home, "AppData", "Local"),
    TOKENTRACKER_NO_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
  };
  for (const dir of [env.APPDATA, env.LOCALAPPDATA]) await fs.mkdir(dir, { recursive: true });
  for (const key of ["TOKENTRACKER_WSL_MODE", "TOKENTRACKER_CLOUD_OWNER_ID", "TOKENTRACKER_CLOUD_DEVICE_ID",
    "TOKENTRACKER_INSFORGE_BASE_URL", "TOKENTRACKER_LOCAL_SYNC_ATTEMPT_ID", "CODEX_HOME", "CLAUDE_CONFIG_DIR", "ZCODE_HOME"]) {
    delete env[key];
  }

  await runSyncChild(["--auto"], { env, errorOutput: sink().stream });

  // It ran as a sync does: the tracker's directory is there afterwards.
  const entries = await fs.readdir(path.join(home, ".tokentracker", "tracker"));
  assert.ok(entries.includes("cursors.json"), `the sync left ${entries.join(", ")}`);
});
