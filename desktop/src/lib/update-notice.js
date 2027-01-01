const path = require("node:path");

const { productVersion } = require("./product-version");
const { readJson, writeJson } = require("./fs");
const { isTelemetryDisabled, resolveShell } = require("./telemetry");

const LATEST_URL = "https://api.github.com/repos/LceAn/DuneTally/releases/latest";
const RELEASE_URL = "https://github.com/LceAn/DuneTally/releases/latest";
const STATE_FILE = "dunetally-update-check.json";
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value || ""));
  return match && match.slice(1).map(Number);
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  const i = a.findIndex((n, index) => n !== b[index]);
  return i >= 0 && a[i] > b[i];
}

/**
 * Newer published version for command line users, or null. Desktop apps have
 * their own updater. One anonymous GET a day, silent on every failure.
 */
async function findUpdate({ trackerDir, fetchImpl = fetch, nowMs = Date.now(), env = process.env,
  version = productVersion(), timeoutMs = 3000 } = {}) {
  try {
    if (!trackerDir || resolveShell(env) !== "cli") return null;
    if (env.CI || env.NODE_TEST_CONTEXT !== undefined) return null;
    const config = (await readJson(path.join(trackerDir, "config.json"))) || {};
    if (isTelemetryDisabled({ env, config })) return null;

    const statePath = path.join(trackerDir, STATE_FILE);
    const state = (await readJson(statePath)) || {};
    const age = nowMs - Number(state.checkedAt);
    let latest = state.latest;
    if (!(age >= 0 && age < CHECK_INTERVAL_MS)) {
      const response = await fetchImpl(LATEST_URL, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) {
        const release = await response.json();
        const tag = typeof release?.tag_name === "string" ? release.tag_name : "";
        // Server and desktop builds are versioned independently.
        latest = !release?.draft && !release?.prerelease && /^v\d+\.\d+\.\d+$/.test(tag)
          ? tag.slice(1) : null;
      }
      await writeJson(statePath, { checkedAt: nowMs, latest });
    }
    return isNewer(latest, version) ? latest : null;
  } catch {
    return null;
  }
}

async function printUpdateNotice({ write = (text) => process.stdout.write(text), version = productVersion(), ...options } = {}) {
  const latest = await findUpdate({ version, ...options });
  if (latest) write(`\n  DuneTally ${version} -> ${latest}\n  ${RELEASE_URL}\n\n`);
}

module.exports = { LATEST_URL, STATE_FILE, findUpdate, isNewer, printUpdateNotice, RELEASE_URL };
