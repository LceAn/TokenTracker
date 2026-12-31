// Build the two compatibility keys from the files that will actually ship.
// Any unknown file is a runtime dependency. A new dependency therefore forces
// a full update instead of silently going missing from the smaller installer.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const dashboard = "EmbeddedServer/tokentracker/dashboard/";
const runtimeManifest = "TokenTracker.runtime.json";
const hostManifest = "TokenTracker.host.json";

function partition(name) {
  if (name.startsWith(dashboard + "dist/")) return "dashboard";
  if (/^TokenTracker\.(exe|dll|pdb|deps\.json|runtimeconfig\.json)$/.test(name)
    || name.startsWith("assets/")
    || /^EmbeddedServer\/tokentracker\/(bin\/|src\/|package(-lock)?\.json$)/.test(name)) return "app";
  return "runtime";
}

function prepare(publish, lite, nativeInputs) {
  if (fs.readdirSync(lite).length) throw new Error("Expected an empty update directory");
  const runtime = {};
  const app = {};
  const copy = (name) => {
    const dest = path.join(lite, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(publish, name), dest);
  };
  const names = fs.readdirSync(publish, { recursive: true }).map((name) => name.replaceAll("\\", "/")).sort();
  for (const name of names) {
    const file = path.join(publish, name);
    if (fs.statSync(file).isDirectory()) continue;
    if ([runtimeManifest, hostManifest, dashboard + "active.json"].includes(name)) continue;
    const kind = partition(name);
    if (kind !== "runtime") copy(name);
    if (kind === "dashboard") continue;
    (kind === "app" ? app : runtime)[name] = hash(fs.readFileSync(file));
  }
  for (const name of ["EmbeddedServer/node.exe", "TokenTracker.dll", "TokenTracker.exe",
    "EmbeddedServer/tokentracker/bin/tracker.js", ...["index", "pet", "quota"].map((p) => dashboard + "dist/" + p + ".html")]) {
    if (!fs.existsSync(path.join(publish, name))) throw new Error("Missing " + name);
  }

  const runtimeJson = JSON.stringify(runtime);
  const runtimeKey = hash(runtimeJson);
  // Recompiling with the next fork version changes the PE resources and PDB
  // even for a UI-only release. Use the tracked host inputs for compatibility,
  // but still check the installed binary bytes against that build's own list.
  const stableApp = Object.entries(app).filter(([name]) => !/^TokenTracker\.(exe|dll|pdb)$/.test(name));
  const hostKey = hash(JSON.stringify([1, runtimeKey, nativeInputs, stableApp]));
  fs.writeFileSync(path.join(publish, runtimeManifest), runtimeJson);
  fs.writeFileSync(path.join(publish, hostManifest), JSON.stringify({ Key: hostKey, RuntimeKey: runtimeKey, Files: app }));
  // A native install always resets the active dashboard to its bundled copy.
  fs.writeFileSync(path.join(publish, dashboard + "active.json"), "{}");
  for (const name of [runtimeManifest, hostManifest, dashboard + "active.json"]) copy(name);
  return { runtimeKey, hostKey };
}

if (require.main === module) {
  const [, , publish, lite] = process.argv;
  const nativeInputs = execFileSync("git", ["ls-files", "-s", "-z", "--", "."], { cwd: path.join(__dirname, "..") });
  console.log(JSON.stringify(prepare(publish, lite, hash(nativeInputs))));
}

module.exports = { prepare, partition };
