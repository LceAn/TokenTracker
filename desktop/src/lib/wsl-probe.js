const fssync = require("node:fs");
const path = require("node:path");

const DEFAULT_EXEC_OPTS = { timeout: 15000, windowsHide: true, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] };

let _cachedDistros = null;
let _cachedDistrosError = null;
const _cachedWslUsers = new Map();
const _cachedWslUserErrors = new Map();
let _prewarm = null;

function resetWslProbeCache() {
  _cachedDistros = null;
  _cachedDistrosError = null;
  _cachedWslUsers.clear();
  _cachedWslUserErrors.clear();
  _prewarm = null;
  _trackerDir = null;
  _policy = null;
  _cachedStates.clear();
  _skippedUsers.clear();
  _probedAtMs = 0;
  _probeError = null;
  _refresh = null;
  _prewarmRefresh = null;
  _lastRefreshAtMs = 0;
  _savedJson = null;
}

const WSL_MODES = new Set([
  "wsl-first",
  "native-first",
  "wsl-only",
  "native-only",
  "both",
]);

// ---------------------------------------------------------------------------
// The saved probe.
//
// Finding a tool's folder inside WSL takes two kinds of wsl.exe call: the
// distro list, then the user of each distro. The second boots a stopped
// distro first (9.5 s was measured on a cold docker-desktop). So the answer
// is kept in a file next to the queue and read back on start, and wsl.exe
// runs again only when that answer is older than the setting says
// (settings → 数据) or when the user asks for it. A distro that was stopped
// while its user was still unknown is left alone rather than woken: it is
// asked once it is running.
// ---------------------------------------------------------------------------

// How often the distro list is confirmed again, in hours. 0 is at every
// server start, -1 never unless the user asks.
const WSL_PROBE_INTERVAL_HOURS = [-1, 0, 6, 24, 168];
const DEFAULT_WSL_PROBE_INTERVAL_HOURS = 24;
const SAVED_PROBE_FILE = "wsl-probe.json";

// A distro left alone is looked at again no sooner than this, to notice that
// it has started.
const WSL_RECHECK_MIN_GAP_MS = 5 * 60 * 1000;

// Where the saved probe and config.json live; null until a command says so,
// and then everything below the legacy probe is off: nothing is read from or
// written to disk.
let _trackerDir = null;
// { enabled, probeIntervalHours } as last read from config.json or saved.
let _policy = null;
const _cachedStates = new Map(); // distro name -> "running" | "stopped" | null
const _skippedUsers = new Set(); // distros left alone because they were stopped
let _probedAtMs = 0; // when the distro list was last confirmed
let _probeError = null;
let _refresh = null; // the refresh under way
let _prewarmRefresh = null; // the one the server start began, which a reader does not wait for
let _lastRefreshAtMs = 0;

function defaultRunWsl(args, { utf16 = false } = {}) {
  const { execFileSync } = require("node:child_process");
  const buf = execFileSync("wsl.exe", args, DEFAULT_EXEC_OPTS);
  return utf16 ? buf.toString("utf16le") : buf.toString("utf8");
}

function cleanWslOutput(raw) {
  return raw.replace(/\0/g, "").replace(/\uFEFF/g, "").trim();
}

// `wsl.exe -l -v` prints, per distro, an optional default marker, the name,
// its state and its version. The state is matched by its two known words
// only; anything else stays "unknown", which every reader treats as it did
// before the state was read at all.
function parseWslList(raw) {
  if (typeof raw !== "string") return { distros: [], states: new Map() };
  const distros = [];
  const states = new Map();
  for (const line of raw.split(/\r?\n/)) {
    const clean = cleanWslOutput(line);
    if (!clean) continue;
    const cells = clean.split(/\s+/);
    let isDefault = false;
    let idx = 0;
    if (cells[0] === "*") {
      isDefault = true;
      idx = 1;
    }
    const name = cells[idx];
    if (!name || name === "NAME") continue;
    const version = parseInt(cells[cells.length - 1], 10);
    distros.push({ name, version: Number.isFinite(version) ? version : null, isDefault });
    const state = cells[cells.length - 2];
    states.set(name, /^running$/i.test(state) ? "running" : /^stopped$/i.test(state) ? "stopped" : null);
  }
  return { distros, states };
}

function parseWslListVerbose(raw) {
  return parseWslList(raw).distros;
}

function sortDefaultFirst(distros) {
  return distros.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
}

function normalizeWslProbePolicy(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    enabled: source.enabled !== false,
    probeIntervalHours: WSL_PROBE_INTERVAL_HOURS.includes(source.probeIntervalHours)
      ? source.probeIntervalHours
      : DEFAULT_WSL_PROBE_INTERVAL_HOURS,
  };
}

// Strict check for the settings request: an unknown value is refused, not
// replaced by the default.
function parseWslProbePolicyPayload(raw) {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "wsl policy must be an object" };
  }
  if (raw.enabled != null && typeof raw.enabled !== "boolean") {
    return { ok: false, error: "enabled must be true or false" };
  }
  if (raw.probeIntervalHours != null && !WSL_PROBE_INTERVAL_HOURS.includes(raw.probeIntervalHours)) {
    return { ok: false, error: "probeIntervalHours must be one of -1, 0, 6, 24, 168" };
  }
  return { ok: true, value: normalizeWslProbePolicy(raw) };
}

function readWslProbePolicy(trackerDir) {
  let saved = null;
  try {
    saved = JSON.parse(fssync.readFileSync(path.join(trackerDir, "config.json"), "utf8"));
  } catch (_error) {
    /* no config yet: the defaults */
  }
  return normalizeWslProbePolicy(saved && typeof saved === "object" ? saved.wsl : null);
}

// Tells the probe where its file lives (the tracker data dir), and reads the
// policy kept there. Called by the commands that read tool folders; a process
// that never calls it probes exactly as it did before this existed.
function configureWslProbe({ trackerDir = _trackerDir, policy } = {}) {
  if (typeof trackerDir !== "string" || !trackerDir) return;
  if (trackerDir !== _trackerDir) {
    resetWslProbeCache();
    _trackerDir = trackerDir;
    _policy = readWslProbePolicy(trackerDir);
  }
  if (policy) _policy = normalizeWslProbePolicy(policy);
}

function setWslProbePolicy(policy) {
  _policy = normalizeWslProbePolicy(policy);
}

// The distro list is confirmed again once the saved answer is this old.
function isWslProbeDue(policy, nowMs, atStart = false) {
  const hours = normalizeWslProbePolicy(policy).probeIntervalHours;
  if (hours < 0) return false;
  if (hours === 0) return atStart === true;
  return nowMs - _probedAtMs >= hours * 3_600_000;
}

function savedProbePath(trackerDir) {
  return path.join(trackerDir, SAVED_PROBE_FILE);
}

// { version: 1, probed_at, error, distros: [{ name, version, isDefault,
// state, user }] }, or null when there is nothing usable.
function readSavedProbe(trackerDir) {
  let saved;
  try {
    saved = JSON.parse(fssync.readFileSync(savedProbePath(trackerDir), "utf8"));
  } catch (_error) {
    return null;
  }
  if (!saved || saved.version !== 1 || !Array.isArray(saved.distros)) return null;
  const probedAtMs = Date.parse(saved.probed_at);
  if (!Number.isFinite(probedAtMs)) return null;
  const distros = [];
  const states = new Map();
  const users = new Map();
  for (const distro of saved.distros) {
    if (!distro || typeof distro.name !== "string" || !distro.name) continue;
    distros.push({
      name: distro.name,
      version: Number.isInteger(distro.version) ? distro.version : null,
      isDefault: distro.isDefault === true,
    });
    states.set(distro.name, distro.state === "running" || distro.state === "stopped" ? distro.state : null);
    if (typeof distro.user === "string" && distro.user) users.set(distro.name, distro.user);
  }
  return {
    probedAtMs,
    error: typeof saved.error === "string" && saved.error ? saved.error : null,
    distros,
    states,
    users,
  };
}

function savedProbeSnapshot(probedAtMs = _probedAtMs) {
  return {
    version: 1,
    probed_at: new Date(probedAtMs).toISOString(),
    error: _probeError,
    distros: (_cachedDistros || []).map((distro) => ({
      name: distro.name,
      version: distro.version,
      isDefault: distro.isDefault,
      state: _cachedStates.get(distro.name) || null,
      user: _cachedWslUsers.get(distro.name) || "",
    })),
  };
}

// Atomic write that never throws: the saved probe is a shortcut, and losing
// it only costs a probe. A user another process learned in the meantime is
// kept: this process may simply not have seen it yet.
function writeSavedProbe(trackerDir, snapshot) {
  try {
    const file = savedProbePath(trackerDir);
    const onDisk = readSavedProbe(trackerDir);
    if (onDisk) {
      for (const distro of snapshot.distros) {
        if (!distro.user && onDisk.users.has(distro.name)) distro.user = onDisk.users.get(distro.name);
      }
    }
    fssync.mkdirSync(trackerDir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fssync.writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`, { mode: 0o600 });
    fssync.renameSync(tmp, file);
    return true;
  } catch (_error) {
    return false;
  }
}

// What is on disk, as last read or written: an unchanged answer is not
// written again.
let _savedJson = null;

function persistSavedProbe(probedAtMs = _probedAtMs || Date.now()) {
  if (_trackerDir == null) return false;
  const snapshot = savedProbeSnapshot(probedAtMs);
  const json = JSON.stringify(snapshot);
  if (json === _savedJson) return true;
  const saved = writeSavedProbe(_trackerDir, snapshot);
  if (saved) _savedJson = JSON.stringify(snapshot);
  return saved;
}

function applyProbe({ distros, states, users, probedAtMs, error }) {
  _cachedDistros = sortDefaultFirst(distros);
  // A list that could not be read last time is retried by strict readers.
  _cachedDistrosError = error ? Object.assign(new Error(error), { code: "EWSLSAVED" }) : null;
  _probedAtMs = probedAtMs;
  _probeError = error || null;
  _cachedStates.clear();
  _skippedUsers.clear();
  for (const distro of _cachedDistros) {
    const state = states.get(distro.name) || null;
    _cachedStates.set(distro.name, state);
    const user = users.get(distro.name) || "";
    if (user) {
      _cachedWslUsers.set(distro.name, user);
      _cachedWslUserErrors.delete(distro.name);
    } else if (state === "stopped") {
      _skippedUsers.add(distro.name);
    }
  }
  _savedJson = JSON.stringify(savedProbeSnapshot());
}

// The saved answer becomes this process's answer when it has none of its own.
function hydrateSavedProbe(trackerDir = _trackerDir) {
  if (trackerDir == null || _cachedDistros != null) return false;
  const saved = readSavedProbe(trackerDir);
  if (!saved) return false;
  applyProbe(saved);
  return true;
}

// A reader in the server that answered from the saved file asks for a new one
// in the background when it is due — or when a distro was left alone and may
// have started since. Only the server does this: it is the process that stays.
function scheduleSavedProbeRefresh(nowMs = Date.now()) {
  if (_trackerDir == null || _prewarm == null || _refresh) return;
  if (nowMs - _lastRefreshAtMs < WSL_RECHECK_MIN_GAP_MS) return;
  const policy = _policy || readWslProbePolicy(_trackerDir);
  if (!isWslProbeDue(policy, nowMs) && _skippedUsers.size === 0) return;
  void refreshWslProbe({ manual: false, background: true, nowMs }).catch(() => {});
}

function probeWslDistros(deps = {}) {
  const strict = deps.strict === true;
  const hasDeps = Object.keys(deps).some((key) => key !== "strict");
  // Legacy callers retain their fail-safe cache. Strict observers may reuse
  // successful empty results, but must retry a failure cached by any caller.
  if (!hasDeps && _cachedDistros == null) hydrateSavedProbe();
  if (!hasDeps && _cachedDistros && (!strict || !_cachedDistrosError)) {
    scheduleSavedProbeRefresh();
    return _cachedDistros;
  }
  const runWsl = deps.runWsl || defaultRunWsl;
  let raw;
  try {
    raw = runWsl(["-l", "-v"], { utf16: true });
  } catch (error) {
    let confirmedEmpty = false;
    if (
      strict && Number.isInteger(error?.status) && error.status !== 0 &&
      error.signal == null && (error.code == null || error.code === error.status)
    ) {
      // Some WSL builds exit nonzero for an empty verbose list. Confirm that
      // case with a successful empty quiet list, not localized diagnostic text.
      // Transport/permission/signal failures must never reach this fallback.
      try {
        const quiet = runWsl(["-l", "-q"], { utf16: true });
        confirmedEmpty = typeof quiet === "string" && cleanWslOutput(quiet) === "";
      } catch (_quietError) { }
    }
    if (!hasDeps) {
      _cachedDistros = [];
      _cachedDistrosError = confirmedEmpty ? null : error;
      // A list with no distros, or a wsl.exe that is not there at all, is kept
      // as it is: no reader looks again before the interval is up. A list that
      // merely failed is not kept — the next reader asks again.
      if (_trackerDir != null && (confirmedEmpty || error?.code === "ENOENT")) {
        _cachedStates.clear();
        _skippedUsers.clear();
        _probedAtMs = Date.now();
        _probeError = confirmedEmpty ? null : error?.message || String(error);
        persistSavedProbe();
      }
    }
    // ENOENT confirms wsl.exe is not installed. A failed invocation of an
    // existing executable is not evidence of an empty distro list.
    if (strict && error?.code !== "ENOENT" && !confirmedEmpty) throw error;
    return [];
  }
  const { distros, states } = parseWslList(raw);
  const sorted = sortDefaultFirst(distros);
  if (!hasDeps) {
    _cachedDistros = sorted;
    _cachedDistrosError = null;
    // Read here for the first time, with a file to keep it in: a stopped
    // distro whose user nobody knows is left alone, the same as in a refresh.
    if (_trackerDir != null) {
      _probedAtMs = Date.now();
      _probeError = null;
      _cachedStates.clear();
      _skippedUsers.clear();
      for (const distro of sorted) {
        _cachedStates.set(distro.name, states.get(distro.name) || null);
        if (states.get(distro.name) === "stopped" && !_cachedWslUsers.has(distro.name)) _skippedUsers.add(distro.name);
      }
      persistSavedProbe();
    }
  }
  return sorted;
}

// What the settings page shows: whether WSL is looked in at all, when the
// list was last confirmed, and each distro with its state and user.
function getWslProbeState({ trackerDir = _trackerDir, env = process.env, platform = process.platform } = {}) {
  if (platform !== "win32") {
    return {
      supported: false, enabled: false, mode: null, intervalHours: DEFAULT_WSL_PROBE_INTERVAL_HOURS,
      probedAt: null, due: false, refreshing: false, error: null, distros: [],
    };
  }
  if (trackerDir != null) {
    configureWslProbe({ trackerDir });
    hydrateSavedProbe(trackerDir);
  }
  const policy = _policy || normalizeWslProbePolicy(null);
  const mode = normalizeWslMode(env.TOKENTRACKER_WSL_MODE);
  return {
    supported: true,
    enabled: shouldProbeWsl(env),
    // Set when an environment variable, not the setting, decides.
    mode: WSL_MODES.has(mode) ? mode : null,
    intervalHours: policy.probeIntervalHours,
    probedAt: _probedAtMs ? new Date(_probedAtMs).toISOString() : null,
    due: isWslProbeDue(policy, Date.now()),
    refreshing: _refresh != null,
    error: _probeError,
    distros: (_cachedDistros || []).map((distro) => ({
      name: distro.name,
      version: distro.version,
      isDefault: distro.isDefault,
      state: _cachedStates.get(distro.name) || null,
      user: _cachedWslUsers.get(distro.name) || "",
      skipped: _skippedUsers.has(distro.name),
    })),
  };
}

async function refreshOnce({ manual, stamp, budgetMs, background, execFile, nowMs }) {
  const exec = execFile || require("node:child_process").execFile;
  const deadline = budgetMs > 0 ? Date.now() + budgetMs : 0;
  const run = (args, encoding) => new Promise((resolve, reject) => {
    const remaining = deadline ? deadline - Date.now() : DEFAULT_EXEC_OPTS.timeout;
    const timeout = Math.max(1, Math.min(DEFAULT_EXEC_OPTS.timeout, remaining));
    const child = exec("wsl.exe", args, { ...DEFAULT_EXEC_OPTS, timeout, encoding }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
    // Nobody waits on a background refresh: a sync that triggered one must
    // not be kept alive by it.
    if (background && child && typeof child.unref === "function") child.unref();
  });
  let error = null;
  try {
    const { distros, states } = parseWslList(await run(["-l", "-v"], "utf16le"));
    const sorted = sortDefaultFirst(distros);
    _cachedDistros = sorted;
    _cachedDistrosError = null;
    _cachedStates.clear();
    for (const distro of sorted) _cachedStates.set(distro.name, states.get(distro.name) || null);

    const skipped = new Set();
    let asking = true;
    for (const distro of sorted) {
      const state = _cachedStates.get(distro.name);
      const known = _cachedWslUsers.get(distro.name) || "";
      // Asked for: every distro when the user asks; otherwise one whose user
      // nobody knows, unless it is stopped, and one that is running once the
      // answer is due.
      const ask = asking && (manual || (!known ? state !== "stopped" : state === "running" && stamp));
      if (ask) {
        try {
          const user = cleanWslOutput(await run(["-d", distro.name, "-e", "whoami"], "utf8"));
          if (!user) throw Object.assign(new Error("WSL identity probe returned no user"), { code: "EWSLIDENTITY" });
          _cachedWslUsers.set(distro.name, user);
          _cachedWslUserErrors.delete(distro.name);
          continue;
        } catch (cause) {
          // A distro that did not answer keeps what was known of it, and the
          // rest are left as they are: waiting out a timeout per distro is
          // not worth it.
          error = cause;
          _cachedWslUserErrors.set(distro.name, cause);
          asking = false;
        }
      }
      if (!known && state === "stopped") skipped.add(distro.name);
    }
    _skippedUsers.clear();
    for (const name of skipped) _skippedUsers.add(name);
    _probeError = error ? error?.message || String(error) : null;
  } catch (cause) {
    // The list could not be read: what was known stays known and nothing is
    // saved over it, so the next reader asks again — except for a wsl.exe
    // that is not there at all, which is kept as it is.
    error = cause;
    if (_cachedDistros == null) {
      _cachedDistros = [];
      _cachedDistrosError = cause;
    }
    _probeError = cause?.message || String(cause);
    if (cause?.code !== "ENOENT") return;
  }
  if (stamp) _probedAtMs = nowMs;
  persistSavedProbe();
}

/**
 * Confirms the distro list and the users, then saves the answer. `manual`
 * asks every distro, stopped ones included (boots them), and is what the
 * settings button calls. Otherwise a distro is only ever asked for while it
 * is running or of unknown state. Never rejects; resolves to what is known
 * (the same shape as getWslProbeState).
 */
async function refreshWslProbe({
  manual = false,
  atStart = false,
  background = false,
  budgetMs = 0,
  trackerDir = _trackerDir,
  execFile,
  env = process.env,
  platform = process.platform,
  nowMs = Date.now(),
} = {}) {
  const state = () => getWslProbeState({ trackerDir, env, platform });
  if (platform !== "win32" || trackerDir == null || !shouldProbeWsl(env)) return state();
  configureWslProbe({ trackerDir });
  hydrateSavedProbe();
  const due = isWslProbeDue(_policy, nowMs, atStart);
  if (!manual && !due && _skippedUsers.size === 0) return state();
  // A second request waits for the refresh under way; one the user asked for
  // then runs its own, so every distro is really asked again.
  if (_refresh) {
    await _refresh.catch(() => {});
    if (!manual) return state();
  }
  _lastRefreshAtMs = nowMs;
  const refresh = refreshOnce({ manual, stamp: manual || due, budgetMs, background, execFile, nowMs });
  _refresh = refresh;
  if (atStart) _prewarmRefresh = refresh;
  try {
    await refresh;
  } catch (_error) {
    /* the saved answer and the caches keep whatever they held */
  } finally {
    if (_refresh === refresh) _refresh = null;
    if (_prewarmRefresh === refresh) _prewarmRefresh = null;
  }
  return state();
}

function normalizeWslMode(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("_", "-");
}

function getWslMode(env = process.env) {
  const raw = normalizeWslMode(env.TOKENTRACKER_WSL_MODE);
  return WSL_MODES.has(raw) ? raw : "wsl-first";
}

function isInvalidWslMode(env = process.env) {
  const value = env.TOKENTRACKER_WSL_MODE;
  if (value == null || String(value).trim() === "") return false;
  return !WSL_MODES.has(normalizeWslMode(value));
}

function shouldProbeWsl(env = process.env) {
  const raw = normalizeWslMode(env.TOKENTRACKER_WSL_MODE);
  // An explicit mode wins; otherwise the saved setting decides.
  if (WSL_MODES.has(raw)) return raw !== "native-only";
  return !_policy || _policy.enabled !== false;
}

function shouldProbeNative(env = process.env) {
  return getWslMode(env) !== "wsl-only";
}

function pickWin32Path({
  wslValue,
  nativeValue,
  env = process.env,
  platform = process.platform,
}) {
  if (platform !== "win32") return null;

  const mode = getWslMode(env);

  if (mode === "both") return wslValue ?? nativeValue ?? null;
  if (mode === "wsl-only") return wslValue ?? null;
  if (mode === "native-only") return nativeValue ?? null;
  if (mode === "native-first") return nativeValue ?? wslValue ?? null;

  return wslValue ?? nativeValue ?? null;
}

function resolveAllWin32Paths({
  nativeValue,
  wslValue,
  env = process.env,
  platform = process.platform,
}) {
  if (platform !== "win32") return { native: null, wsl: null };

  const mode = getWslMode(env);

  if (mode === "both") {
    return { native: nativeValue ?? null, wsl: wslValue ?? null };
  }

  const single = pickWin32Path({ wslValue, nativeValue, env, platform });
  return { native: single, wsl: null };
}

function lookupWslUser(distroName, runWsl, useCache, strict = false) {
  if (useCache && _cachedWslUsers.has(distroName) && (!strict || !_cachedWslUserErrors.has(distroName))) {
    return _cachedWslUsers.get(distroName);
  }
  let user = "";
  let error = null;
  try {
    user = String(runWsl(["-d", distroName, "-e", "whoami"], { utf16: false }) || "").trim();
    if (!user) error = Object.assign(new Error("WSL identity probe returned no user"), { code: "EWSLIDENTITY" });
  } catch (cause) { error = cause; }
  if (useCache) {
    _cachedWslUsers.set(distroName, user);
    if (error) _cachedWslUserErrors.set(distroName, error);
    else _cachedWslUserErrors.delete(distroName);
    if (!error) _skippedUsers.delete(distroName);
    // Learned here rather than by a refresh: keep it for the next start.
    persistSavedProbe();
  }
  if (strict && error) throw error;
  return user;
}

// Fill the caches ahead of the first caller. `wsl.exe -e` on a stopped
// distro boots it first (9.5 s was measured on a cold docker-desktop), and
// discoverWslHome() runs it synchronously, so a server that only probes when a
// request needs a WSL root freezes its event loop for that long. The local
// server starts this once it is listening. A synchronous probe that gets there
// first wins, nothing is cached for a step that fails (so that probe retries
// it), and the returned promise never rejects. Resolves to what was cached.
// With a tracker dir the saved probe is read first and wsl.exe runs only when
// the answer is due (see the top of this file).
function prewarmWslProbeCache(deps = {}) {
  const platform = deps.platform || process.platform;
  const env = deps.env || process.env;
  if (deps.trackerDir) configureWslProbe({ trackerDir: deps.trackerDir });
  if (platform !== "win32" || !shouldProbeWsl(env)) return Promise.resolve({ distros: 0, users: [] });
  if (_trackerDir != null) {
    if (!_prewarm) {
      // platform and env go along: judged here, they would be judged again by
      // refreshWslProbe from this process, and a test that names Windows while
      // running on Linux or macOS would be told there is nothing to probe.
      _prewarm = refreshWslProbe({
        atStart: true, background: true, trackerDir: _trackerDir, platform, env, nowMs: deps.nowMs, execFile: deps.execFile,
      }).then((state) => ({ distros: state.distros.length, users: [] }));
    }
    return _prewarm;
  }
  if (!_prewarm) _prewarm = prewarmWslProbeCacheAsync(deps).catch(() => ({ distros: 0, users: [] }));
  return _prewarm;
}

async function prewarmWslProbeCacheAsync(deps) {
  const execFile = deps.execFile || require("node:child_process").execFile;
  const run = (args, encoding) => new Promise((resolve, reject) => {
    execFile("wsl.exe", args, { ...DEFAULT_EXEC_OPTS, encoding }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
  const users = [];
  if (_cachedDistros == null) {
    let distros;
    try {
      distros = parseWslListVerbose(await run(["-l", "-v"], "utf16le"));
    } catch (_error) {
      return { distros: 0, users: [] };
    }
    _cachedDistros = sortDefaultFirst(distros);
    _cachedDistrosError = null;
  }
  for (const { name } of _cachedDistros) {
    if (_cachedWslUsers.has(name)) continue;
    try {
      const user = cleanWslOutput(await run(["-d", name, "-e", "whoami"], "utf8"));
      if (!user) continue;
      _cachedWslUsers.set(name, user);
      _cachedWslUserErrors.delete(name);
      users.push(name);
    } catch (_error) {
      // Stop here rather than wait out a timeout per distro: the rest stay
      // uncached and are probed synchronously, exactly as without a prewarm.
      break;
    }
  }
  return { distros: _cachedDistros.length, users };
}

function discoverWslHome(providerDir, deps = {}) {
  if (!shouldProbeWsl(deps.env)) return null;

  const runWsl = deps.runWsl || defaultRunWsl;
  const existsSync = deps.existsSync || fssync.existsSync;
  const strict = deps.strict === true;
  const distros = deps.runWsl
    ? probeWslDistros({ runWsl: deps.runWsl, strict })
    : probeWslDistros(strict ? { strict } : undefined);
  const useCache = !deps.runWsl;
  for (const distro of distros) {
    // Not woken for this: a distro that was stopped while its user was still
    // unknown, and one whose user the refresh the server began is asking for.
    if (!deps.runWsl && (_skippedUsers.has(distro.name) || (_prewarmRefresh && !_cachedWslUsers.has(distro.name)))) continue;
    const user = lookupWslUser(distro.name, runWsl, useCache, strict);
    if (!user) continue;
    const roots = distro.version === 1
      ? ["\\\\wsl.localhost\\", "\\\\wsl$\\"]
      : ["\\\\wsl$\\", "\\\\wsl.localhost\\"];
    for (const root of roots) {
      const candidate = `${root}${distro.name}\\home\\${user}\\${providerDir}`;
      try {
        if (existsSync(candidate)) return candidate;
      } catch (_e) { }
    }
  }
  return null;
}

function isUncPath(p) {
  return typeof p === "string" && (p.startsWith("\\\\") || p.startsWith("//"));
}

const WSL_UNC_ROOT_RE = /^[\\/]{2}(wsl\$|wsl\.localhost)[\\/]([^\\/]+)[\\/]/i;
const WINDOWS_DRIVE_PREFIX_RE = /^\/[A-Za-z]:[\\/]/;

// `\\wsl$\Ubuntu-24.04\home\u\...` -> `\\wsl$\Ubuntu-24.04\`. Returns null for
// native and non-WSL UNC paths.
function wslUncRoot(p) {
  if (typeof p !== "string") return null;
  const match = WSL_UNC_ROOT_RE.exec(p);
  return match ? `\\\\${match[1]}\\${match[2]}\\` : null;
}

// A WSL session records its cwd as a POSIX path (`/home/u/dev/app`) while the
// transcript itself is read over the distro's UNC bridge. Probing that raw
// POSIX path from Windows resolves it against the current drive
// (`C:\home\u\dev\app`), which never exists — so project attribution finds no
// `.git`, and every WSL session ends up with a null projectKey (#374).
// Re-anchor the cwd onto the UNC prefix the transcript came from.
//
// The prefix is taken from the transcript path rather than re-probed, which
// also picks whichever of `\\wsl$` / `\\wsl.localhost` actually resolves on
// this machine — they are not interchangeable everywhere. Anything that isn't
// a POSIX cwd from a WSL-hosted file is returned untouched.
function mapWslCwdToUnc(cwd, transcriptPath) {
  if (typeof cwd !== "string" || !cwd.startsWith("/")) return cwd;
  // `new URL("file:///C:/dev/app").pathname` is "/C:/dev/app" — a leading
  // slash, but a Windows path rather than a POSIX one. Qoder feeds exactly
  // that shape in via `project_uri`; re-anchoring it would invent
  // `\\wsl$\Distro\C:\dev\app`.
  if (WINDOWS_DRIVE_PREFIX_RE.test(cwd)) return cwd;
  const root = wslUncRoot(transcriptPath);
  if (!root) return cwd;
  return root + cwd.slice(1).replaceAll("/", "\\");
}

function snapshotSqliteDb(dbPath) {
  const tmpRoot = fssync.mkdtempSync(
    path.join(require("node:os").tmpdir(), "tokentracker-wsl-snap-"),
  );
  const target = path.join(tmpRoot, path.basename(dbPath));
  let walCopyFailed = false;
  try {
    fssync.copyFileSync(dbPath, target);
    for (const suffix of ["-wal", "-shm", "-journal"]) {
      const src = dbPath + suffix;
      try {
        fssync.copyFileSync(src, target + suffix);
      } catch (copyErr) {
        if (suffix === "-wal" && copyErr?.code !== "ENOENT" && copyErr?.code !== "ENOTDIR") {
          walCopyFailed = true;
        }
      }
    }
  } catch (err) {
    try { fssync.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_e) { }
    throw err;
  }
  return {
    path: target,
    walCopyFailed,
    cleanup() {
      try { fssync.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_e) { }
    },
  };
}

module.exports = {
  SAVED_PROBE_FILE,
  WSL_PROBE_INTERVAL_HOURS,
  DEFAULT_WSL_PROBE_INTERVAL_HOURS,
  WSL_RECHECK_MIN_GAP_MS,
  defaultRunWsl,
  parseWslList,
  parseWslListVerbose,
  probeWslDistros,
  resetWslProbeCache,
  discoverWslHome,
  prewarmWslProbeCache,
  configureWslProbe,
  setWslProbePolicy,
  normalizeWslProbePolicy,
  parseWslProbePolicyPayload,
  readWslProbePolicy,
  isWslProbeDue,
  readSavedProbe,
  getWslProbeState,
  refreshWslProbe,
  isUncPath,
  wslUncRoot,
  mapWslCwdToUnc,
  snapshotSqliteDb,
  getWslMode,
  isInvalidWslMode,
  shouldProbeWsl,
  shouldProbeNative,
  pickWin32Path,
  resolveAllWin32Paths,
  normalizeWslMode,
};
