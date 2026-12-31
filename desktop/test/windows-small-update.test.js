const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { prepare } = require("../TokenTrackerWin/scripts/update-packages.cjs");
const { activeDashboardDir } = require("../src/commands/serve");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-update-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const publish = path.join(root, "publish");
  const put = (name, content) => {
    const file = path.join(publish, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const dashboard = "EmbeddedServer/tokentracker/dashboard";
  for (const name of ["TokenTracker.exe", "TokenTracker.dll", "coreclr.dll", "EmbeddedServer/node.exe",
    "EmbeddedServer/tokentracker/bin/tracker.js", "EmbeddedServer/tokentracker/node_modules/lib/index.js",
    ...["index", "pet", "quota"].map((page) => dashboard + "/dist/" + page + ".html")]) put(name, name);
  function build(source = "host") {
    const lite = fs.mkdtempSync(path.join(root, "lite-"));
    return { ...prepare(publish, lite, source), lite };
  }
  return { build, publish, put, dashboard };
}

test("the small installer and the reusable manifest partition the full payload", (t) => {
  const { build, publish } = fixture(t);
  const { lite } = build();
  const runtime = JSON.parse(fs.readFileSync(path.join(publish, "TokenTracker.runtime.json")));
  assert.deepEqual(Object.keys(runtime).sort(), [
    "EmbeddedServer/node.exe", "EmbeddedServer/tokentracker/node_modules/lib/index.js", "coreclr.dll",
  ]);
  for (const name of fs.readdirSync(publish, { recursive: true })) {
    const full = path.join(publish, name);
    if (fs.statSync(full).isDirectory()) continue;
    const small = path.join(lite, name);
    if (runtime[name.replaceAll("\\", "/")]) assert.equal(fs.existsSync(small), false);
    else assert.deepEqual(fs.readFileSync(small), fs.readFileSync(full));
  }
});

test("UI, CLI, native and dependency changes select the correct download", (t) => {
  const { build, put, dashboard } = fixture(t);
  const base = build();
  put(dashboard + "/dist/index.html", "new dashboard");
  put("TokenTracker.dll", "rebuilt with a new FileVersion");
  assert.equal(build().hostKey, base.hostKey);
  assert.notEqual(build("new native code").hostKey, base.hostKey);
  put("EmbeddedServer/tokentracker/bin/tracker.js", "new CLI");
  const app = build();
  assert.notEqual(app.hostKey, base.hostKey);
  assert.equal(app.runtimeKey, base.runtimeKey);
  put("EmbeddedServer/node.exe", "new runtime");
  const next = build();
  assert.notEqual(next.runtimeKey, app.runtimeKey);
  assert.notEqual(next.hostKey, app.hostKey);
  put("unexpected.dll", "new runtime dependency");
  assert.notEqual(build().runtimeKey, next.runtimeKey);
});

test("a running server uses a complete dashboard for this native build and falls back on a broken pointer", async (t) => {
  const { publish, put, dashboard } = fixture(t);
  const bundled = path.join(publish, dashboard, "dist");
  const active = () => activeDashboardDir(bundled, "2.2.1");
  const id = "a".repeat(32);
  const point = (Directory) => put(dashboard + "/active.json", JSON.stringify({ Base: "2.2.1", Version: "2.4.0", Directory }));
  assert.equal(await active(), bundled);
  point(id);
  assert.equal(await active(), bundled);
  for (const page of ["index", "pet", "quota"]) put(dashboard + "/hot/" + id + "/" + page + ".html", page);
  assert.equal(await active(), path.join(publish, dashboard, "hot", id));
  assert.equal(await activeDashboardDir(bundled, "2.4.1"), bundled);
  put(dashboard + "/active.json", JSON.stringify({ Base: "2.2.1", Version: "2.1.0", Directory: id }));
  assert.equal(await active(), bundled);
  point("../dist");
  assert.equal(await active(), bundled);
  put(dashboard + "/active.json", "{broken");
  assert.equal(await active(), bundled);
});
