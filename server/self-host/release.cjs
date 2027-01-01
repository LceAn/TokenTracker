// Desktop and Server both start at 3.0.0. Future releases are independent.
// Database installation steps and the tt-pack/v1 format have their own lifecycle.
const fs = require("node:fs");
const path = require("node:path");
const semver = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

function serverRelease(dir = path.resolve(__dirname, "..")) {
  const file = name => fs.readFileSync(path.join(dir, name), "utf8").trim();
  const version = file("VERSION");
  if (!semver.test(version)) throw Error("Invalid server/VERSION");
  const date = file("RELEASE_DATE");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) throw Error("Invalid server/RELEASE_DATE");
  return { version, date };
}
module.exports = { serverRelease, semver };
