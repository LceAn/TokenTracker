// Build the two compatibility keys from the files that will actually ship.
// Any unknown file is a runtime dependency. A new dependency therefore forces
// a full update instead of silently going missing from the smaller installer.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const dashboard = "EmbeddedServer/tokentracker/dashboard/";
const runtimeManifest = "TokenTracker.runtime.json";
const hostManifest = "TokenTracker.host.json";
const productVersion = "EmbeddedServer/tokentracker/FORK_VERSION";
const npmLock = "EmbeddedServer/tokentracker/node_modules/.package-lock.json";

function partition(name) {
  if (name.startsWith(dashboard + "dist/")) return "dashboard";
  // npm writes the CLI version here even if every installed dependency is identical.
  // Ship this one file with the CLI and verify it in the host manifest.
  if (name === npmLock || name === productVersion) return "app";
  if (/^DuneTally\.(exe|dll|pdb|deps\.json|runtimeconfig\.json)$/.test(name)
    || name.startsWith("assets/")
    || /^EmbeddedServer\/tokentracker\/(bin\/|src\/|package(-lock)?\.json$)/.test(name)) return "app";
  return "runtime";
}

function prepare(publish, lite, nativeInputs, previousRuntime) {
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
  for (const name of ["EmbeddedServer/node.exe", "DuneTally.dll", "DuneTally.exe",
    "EmbeddedServer/tokentracker/bin/tracker.js", ...["index", "pet", "quota"].map((p) => dashboard + "dist/" + p + ".html")]) {
    if (!fs.existsSync(path.join(publish, name))) throw new Error("Missing " + name);
  }

  const runtimeJson = JSON.stringify(runtime);
  const runtimeKey = hash(runtimeJson);
  // Older installers included npm's hidden lock in their runtime manifest.
  // Target that exact installed manifest only if all reused files still match.
  // The new manifest in the payload always describes the new installation.
  let updateRuntimeKey = runtimeKey;
  if (previousRuntime) {
    const previous = JSON.parse(previousRuntime);
    if (app[npmLock] && /^[a-f0-9]{64}$/.test(previous[npmLock])) delete previous[npmLock];
    if (!isDeepStrictEqual(previous, runtime)) {
      throw new Error("Previous runtime differs from the files reused by this update");
    }
    updateRuntimeKey = hash(previousRuntime);
  }
  // Recompiling with the next fork version changes the PE resources and PDB
  // even for a UI-only release. Use the tracked host inputs for compatibility,
  // but still check the installed binary bytes against that build's own list.
  // The CLI version is part of the installed host like its executable version.
  // A dashboard-only update leaves them together at the installed version.
  const stableApp = Object.entries(app).filter(([name]) => name !== productVersion && !/^DuneTally\.(exe|dll|pdb)$/.test(name));
  const hostKey = hash(JSON.stringify([1, runtimeKey, nativeInputs, stableApp]));
  fs.writeFileSync(path.join(publish, runtimeManifest), runtimeJson);
  fs.writeFileSync(path.join(publish, hostManifest), JSON.stringify({ Key: hostKey, RuntimeKey: runtimeKey, Files: app }));
  // A native install always resets the active dashboard to its bundled copy.
  fs.writeFileSync(path.join(publish, dashboard + "active.json"), "{}");
  for (const name of [runtimeManifest, hostManifest, dashboard + "active.json"]) copy(name);
  return { runtimeKey, hostKey, updateRuntimeKey };
}

if (require.main === module) {
  const [, , publish, lite, previousManifest] = process.argv;
  const nativeInputs = execFileSync("git", ["ls-files", "-s", "-z", "--", "."], { cwd: path.join(__dirname, "..") });
  const previous = previousManifest ? fs.readFileSync(previousManifest) : undefined;
  console.log(JSON.stringify(prepare(publish, lite, hash(nativeInputs), previous)));
}

module.exports = { prepare, partition };
