// How this installation takes its updates, kept on the machine rather than in
// the account: two people on one computer may well want different answers, and
// a browser has no account to hang it on.
//
// Five choices, each with a default that matches what the app did before this
// page existed: updates on, automatic, every six hours, stable channel, and
// whichever source answers first.

const STORAGE_PREFIX = "tt.update.";
const EVENT = "tt:update-preferences";

export const UPDATE_INTERVALS = [
  { hours: 0, label: "settings.update.interval.startup" },
  { hours: 6, label: "settings.update.interval.6h" },
  { hours: 12, label: "settings.update.interval.12h" },
  { hours: 24, label: "settings.update.interval.24h" },
  { hours: 168, label: "settings.update.interval.week" },
];

export const UPDATE_CHANNELS = ["stable", "beta"];
export const UPDATE_SOURCES = ["auto", "github", "gitee"];

export const UPDATE_DEFAULTS = {
  enabled: true,
  autoUpdate: true,
  intervalHours: 6,
  channel: "stable",
  source: "auto",
  // Whether the "what changed" sheet opens by itself after an update.
  whatsNew: true,
};

const KEYS = {
  enabled: `${STORAGE_PREFIX}enabled`,
  autoUpdate: `${STORAGE_PREFIX}auto`,
  intervalHours: `${STORAGE_PREFIX}interval`,
  channel: `${STORAGE_PREFIX}channel`,
  source: `${STORAGE_PREFIX}source`,
  whatsNew: `${STORAGE_PREFIX}whatsNew`,
};

function readBoolean(storage, key, fallback) {
  try {
    const value = storage.getItem(key);
    if (value === "1") return true;
    if (value === "0") return false;
    return fallback;
  } catch {
    return fallback;
  }
}

export function readUpdatePreferences(storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return { ...UPDATE_DEFAULTS };
  const storedInterval = storage.getItem(KEYS.intervalHours);
  // A missing value is not zero: zero is a real choice, "at startup only".
  let intervalHours = storedInterval === null ? NaN : Number(storedInterval);
  if (!Number.isFinite(intervalHours) || !UPDATE_INTERVALS.some((entry) => entry.hours === intervalHours)) {
    intervalHours = UPDATE_DEFAULTS.intervalHours;
  }
  let channel = storage.getItem(KEYS.channel);
  if (!UPDATE_CHANNELS.includes(channel)) channel = UPDATE_DEFAULTS.channel;
  let source = storage.getItem(KEYS.source);
  if (!UPDATE_SOURCES.includes(source)) source = UPDATE_DEFAULTS.source;
  return {
    enabled: readBoolean(storage, KEYS.enabled, UPDATE_DEFAULTS.enabled),
    autoUpdate: readBoolean(storage, KEYS.autoUpdate, UPDATE_DEFAULTS.autoUpdate),
    intervalHours,
    channel,
    source,
    whatsNew: readBoolean(storage, KEYS.whatsNew, UPDATE_DEFAULTS.whatsNew),
  };
}

function write(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // Full or unavailable storage: the choice holds for this window only.
  }
}

export function writeUpdatePreference(name, value, storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage || !(name in KEYS)) return;
  const raw = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
  write(storage, KEYS[name], raw);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { name, value } }));
  }
}

export function subscribeUpdatePreferences(listener) {
  if (typeof window === "undefined") return () => {};
  const onLocal = (event) => listener(event.detail);
  const onStorage = (event) => {
    if (event.key && event.key.startsWith(STORAGE_PREFIX)) listener({ name: null, value: null });
  };
  window.addEventListener(EVENT, onLocal);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onLocal);
    window.removeEventListener("storage", onStorage);
  };
}

/** Milliseconds between checks, or 0 when the check only runs at startup. */
export function intervalMs(hours) {
  return Number(hours) > 0 ? Number(hours) * 60 * 60 * 1000 : 0;
}

/** The release feed of a source. `auto` is tried before the mirror. */
export function sourceChain(source) {
  if (source === "gitee") return ["gitee"];
  if (source === "github") return ["github"];
  return ["github", "gitee"];
}
