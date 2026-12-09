// The limits panel does not wait for a cold provider round when it showed
// limits before: the last payload that was answered is kept on disk, answered
// at once, and the fresh one is fetched behind it.
const fs = require("node:fs");
const path = require("node:path");

const SNAPSHOT_FILE = "usage-limits-snapshot.json";

// How long a request waits for the providers before it answers with the saved
// payload instead. The warm in-memory cache answers well inside this.
const SNAPSHOT_FIRST_WAIT_MS = 150;

// A saved payload older than this is not shown: better a short wait than week-old numbers.
const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Everything the dashboard sends that changes which rows a payload carries.
// A payload saved under one selection is never answered under another.
function snapshotSelectionKey({ devinEnabled, hiddenProviders, allowCustomCredits } = {}) {
  return JSON.stringify({
    devin: devinEnabled === true,
    hidden: [...new Set(hiddenProviders || [])].sort(),
    customCredits: allowCustomCredits === true,
  });
}

function snapshotPath(trackerDir) {
  return path.join(trackerDir, SNAPSHOT_FILE);
}

// The dashboard, the native quota widget and a CLI may each ask with their own
// selection. Each keeps its own saved payload; the least recently saved ones
// beyond this are dropped, so the file stays small.
const MAX_SAVED_SELECTIONS = 4;

// Saves are read-modify-write on one file: they take turns.
let saving = Promise.resolve();

// A round in which nothing could be read (every row an error or unconfigured)
// is not worth keeping: it would push a good payload off the disk.
function hasConfiguredProvider(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return false;
  return Object.keys(snapshot).some((key) => (
    key !== "fetched_at"
    && snapshot[key]
    && typeof snapshot[key] === "object"
    && snapshot[key].configured === true
  ));
}

function readSavedFile(trackerDir) {
  try {
    const saved = JSON.parse(fs.readFileSync(snapshotPath(trackerDir), "utf8"));
    return saved && saved.version === 1 && saved.payloads && typeof saved.payloads === "object" ? saved : { version: 1, payloads: {} };
  } catch (_error) {
    return { version: 1, payloads: {} };
  }
}

function saveUsageLimitsSnapshot({ trackerDir, key, data, savedAtMs = Date.now() }) {
  if (!trackerDir || !key || !hasConfiguredProvider(data)) return Promise.resolve(false);
  const write = saving.then(async () => {
    const file = snapshotPath(trackerDir);
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      const saved = readSavedFile(trackerDir);
      saved.payloads[key] = { saved_at: new Date(savedAtMs).toISOString(), data };
      const oldest = Object.keys(saved.payloads)
        .sort((a, b) => Date.parse(saved.payloads[a].saved_at) - Date.parse(saved.payloads[b].saved_at));
      for (const stale of oldest.slice(0, Math.max(0, oldest.length - MAX_SAVED_SELECTIONS))) delete saved.payloads[stale];
      await fs.promises.mkdir(trackerDir, { recursive: true });
      await fs.promises.writeFile(tmp, `${JSON.stringify(saved)}\n`, { mode: 0o600 });
      await fs.promises.rename(tmp, file);
      return true;
    } catch (_error) {
      try {
        await fs.promises.unlink(tmp);
      } catch (_e) {
        /* nothing was written */
      }
      return false;
    }
  });
  // A failed write must not hold up the next one.
  saving = write.catch(() => {});
  return write;
}

// The saved payload for exactly this selection, or null when there is none
// worth showing.
function readUsageLimitsSnapshot({ trackerDir, key, nowMs = Date.now(), maxAgeMs = SNAPSHOT_MAX_AGE_MS }) {
  if (!trackerDir || !key) return null;
  const entry = readSavedFile(trackerDir).payloads[key];
  if (!entry || !hasConfiguredProvider(entry.data)) return null;
  const savedAtMs = Date.parse(entry.saved_at);
  if (!Number.isFinite(savedAtMs) || nowMs - savedAtMs > maxAgeMs) return null;
  return entry.data;
}

/**
 * Answers with what `fetchFresh` (a promise for the providers' round)
 * returns, unless that takes longer than `waitMs` and a saved payload exists:
 * then the saved one is answered with `revalidating: true` while the fresh
 * one keeps coming. `onFresh(payload)` sees it when it does (or
 * `onFresh(null, error)` when it fails), so it can be saved for next time.
 * A failure after a saved payload was answered is not left unhandled.
 */
const NOT_ANSWERED = Symbol("providers have not answered");

async function snapshotFirst({
  fetchFresh,
  readSaved,
  waitMs = SNAPSHOT_FIRST_WAIT_MS,
  onFresh = () => {},
}) {
  let timer;
  const wait = new Promise((resolve) => {
    timer = setTimeout(() => resolve(NOT_ANSWERED), waitMs);
    if (typeof timer.unref === "function") timer.unref();
  });
  const fresh = Promise.resolve().then(fetchFresh).then(
    (data) => {
      onFresh(data);
      return data;
    },
    (error) => {
      onFresh(null, error);
      throw error;
    },
  );
  fresh.catch(() => {
    /* whoever answers with a saved payload is no longer waiting for it */
  });
  const first = await Promise.race([fresh, wait]);
  clearTimeout(timer);
  if (first !== NOT_ANSWERED) return { data: first, revalidating: false };
  const saved = readSaved();
  if (!saved) return { data: await fresh, revalidating: false };
  return { data: { ...saved, revalidating: true }, revalidating: true };
}

module.exports = {
  SNAPSHOT_FILE,
  SNAPSHOT_FIRST_WAIT_MS,
  SNAPSHOT_MAX_AGE_MS,
  snapshotSelectionKey,
  hasConfiguredProvider,
  saveUsageLimitsSnapshot,
  readUsageLimitsSnapshot,
  snapshotFirst,
};
