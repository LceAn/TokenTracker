"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { serverRelease } = require("../../server/self-host/release.cjs");
const { parseChangelog, releaseBody } = require("../scripts/ops/changelog.cjs");
const { productVersion } = require("../src/lib/product-version.js");
const { DEFAULT_GITHUB_REPO } = require("../src/lib/github-star.js");

const read = name => fs.readFileSync(path.resolve(__dirname, "../..", name), "utf8").replace(/\r\n/g, "\n");

test("the desktop version and update channel come from DuneTally", () => {
  assert.equal(productVersion(), read("desktop/FORK_VERSION").trim());
  assert.match(productVersion(), /^\d+\.\d+\.\d+$/);
  assert.equal(DEFAULT_GITHUB_REPO, "LceAn/DuneTally");
  const cli = JSON.parse(read("desktop/package.json"));
  assert.equal(cli.bin.dunetally, cli.bin.tokentracker);
  assert.ok(cli.files.includes("FORK_VERSION"));
  for (const file of [
    "desktop/TokenTrackerWin/scripts/bundle-node.ps1",
    "desktop/TokenTrackerBar/scripts/bundle-node.sh",
    "desktop/TokenTrackerLinux/scripts/bundle-node-linux.sh",
  ]) assert.match(read(file), /FORK_VERSION/);
});

test("the Windows upgrade keeps the installation identity and offers a 2.x alias", () => {
  const setup = read("desktop/TokenTrackerWin/installer/TokenTracker.iss");
  assert.match(setup, /AppId=\{\{8F2A6C71-4E9D-4B7A-9C3E-1D5F0A2B6E84\}/);
  assert.match(setup, /#define MyAppExeName "DuneTally\.exe"/);
  assert.match(setup, /HasLegacyHost/);
  const build = read("desktop/TokenTrackerWin/scripts/build-fork-release.ps1");
  for (const name of ["DuneTally-Setup.exe", "DuneTally-win-x64.zip", "TokenTracker-Setup.exe"]) {
    assert.ok(build.includes(name));
  }
  assert.match(read("desktop/TokenTrackerBar/project.yml"), /PRODUCT_NAME: DuneTally/);
  assert.equal(JSON.parse(read("desktop/TokenTrackerLinux/src-tauri/tauri.conf.json")).productName, "DuneTally");
});

test("Linux packages replace the previous owner of the shared launcher and locate the renamed runtime", () => {
  const root = "desktop/TokenTrackerLinux/src-tauri/";
  const { productName, bundle } = JSON.parse(read(root + "tauri.conf.json"));
  const legacy = "token-tracker";
  assert.ok(bundle.linux.deb.conflicts.includes(legacy));
  assert.ok(bundle.linux.deb.replaces.includes(legacy));
  assert.ok(bundle.linux.rpm.obsoletes.includes(legacy));
  const rust = read(root + "src/paths.rs");
  assert.equal(rust.match(/const PRODUCT_DIR_NAME: &str = "([^"]+)";/)[1], productName);
  assert.match(read(root + "linux/tokentracker.desktop.hbs"), /MimeType=x-scheme-handler\/tokentracker;/);
});

test("3.0 notes name the shipped assets without promising a coupled server download", () => {
  const notes = parseChangelog(read("CHANGELOG.md"));
  const body = releaseBody(notes.find(entry => entry.version === "3.0.0"));
  for (const name of ["DuneTally-Setup.exe", "DuneTally.dmg", "DuneTally-linux-x86_64.AppImage", "DuneTally Server"]) {
    assert.ok(body.includes(name));
  }
  assert.doesNotMatch(body, /TokenTracker-server-3\.0\.0\.zip/);
  assert.match(body, /github\.com\/xiufengsun\/TokenTracker/);
});

test("the independent server release validates its version and actual calendar day", t => {
  const release = serverRelease();
  assert.equal(release.version, read("server/VERSION").trim());
  assert.equal(release.date, read("server/RELEASE_DATE").trim());
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "dunetally-release-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (file, value) => fs.writeFileSync(path.join(dir, file), value);
  put("RELEASE_DATE", "2028-02-29");
  for (const version of ["2027.01.01.2", "../foo", "v3.0.0", "3.0.00", "3.0"]) {
    put("VERSION", version);
    assert.throws(() => serverRelease(dir), /VERSION/);
  }
  put("VERSION", "3.1.0");
  assert.deepEqual(serverRelease(dir), { version: "3.1.0", date: "2028-02-29" });
  put("RELEASE_DATE", "2027-02-29");
  assert.throws(() => serverRelease(dir), /RELEASE_DATE/);
});

test("the operator guide, packaged login tool and public site use the same product", () => {
  const guide = read("server/SIGNIN.md");
  const help = read("server/self-host/configure-signin.cjs");
  const pack = read("server/self-host/package-signin.cjs");
  for (const flag of ["--init", "--api"]) {
    assert.ok(guide.includes("dunetally-signin " + flag));
    assert.ok(help.includes("dunetally-signin " + flag));
  }
  assert.ok(pack.includes('"dunetally-signin":"configure-signin.cjs"'));
  assert.ok(pack.includes('"tt-signin":"configure-signin.cjs"'));
  assert.doesNotMatch(read("desktop/dashboard/vite.config.js"), /npx tokentracker-cli/);
  assert.ok(read("desktop/src/lib/wrapped-html.js").includes("DuneTally Wrapped"));
  assert.ok(read("desktop/src/lib/wrapped/film.js").includes("dunetally wrapped --html"));
  assert.equal(read("desktop/dashboard/public/brand-on-dark.svg"),
    read("desktop/dashboard/public/brand-tray.svg").replace("#201610", "#ffffff"));
});
