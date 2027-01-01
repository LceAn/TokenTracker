const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

// A command's module is loaded when that command runs. The dashboard's server
// starts several hundred modules as it is; the installer's and the status
// command's code need not be among them.
const root = path.resolve(__dirname, "..");

function commandModulesLoadedBy(script) {
  const result = spawnSync(process.execPath, ["-e", script], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("loading the CLI entry loads no command module", () => {
  const loaded = commandModulesLoadedBy(`
    require("./src/cli");
    const dir = path.join(process.cwd(), "src", "commands") + path.sep;
    process.stdout.write(JSON.stringify(Object.keys(require.cache).filter((id) => id.startsWith(dir)).map((id) => path.basename(id))));
  `);
  assert.deepEqual(loaded, []);
});

test("the serve command loads only its own module among the commands", () => {
  const loaded = commandModulesLoadedBy(`
    require("./src/cli");
    require("./src/commands/serve");
    const dir = path.join(process.cwd(), "src", "commands") + path.sep;
    process.stdout.write(JSON.stringify(Object.keys(require.cache).filter((id) => id.startsWith(dir)).map((id) => path.basename(id))));
  `);
  assert.deepEqual(loaded, ["serve.js"]);
});

test("a name that is not a command is refused, including names every object has", async () => {
  const { run } = require("../src/cli");
  await assert.rejects(run(["no-such-command"]), /Unknown command: no-such-command/);
  await assert.rejects(run(["constructor"]), /Unknown command: constructor/);
  await assert.rejects(run(["toString"]), /Unknown command: toString/);
});

test("--version and --help answer without loading a command either", async () => {
  const { run } = require("../src/cli");
  const version = require("node:fs").readFileSync(path.join(root, "FORK_VERSION"), "utf8").trim();
  const out = [];
  const write = process.stdout.write;
  process.stdout.write = (chunk) => {
    out.push(String(chunk));
    return true;
  };
  try {
    await run(["-v"]);
    await run(["--help"]);
  } finally {
    process.stdout.write = write;
  }
  assert.equal(out[0].trim(), `v${version}`);
  assert.match(out[1], /dunetally/);
  const dir = path.join(root, "src", "commands") + path.sep;
  assert.deepEqual(Object.keys(require.cache).filter((id) => id.startsWith(dir)), []);
});
