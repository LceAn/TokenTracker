import { getBrowserTimeZone, getBrowserTimeZoneOffsetMinutes, getLocalDayKey } from "./timezone";
import { getLocalApiAuthHeaders } from "./local-api-auth";
import { isLocalDashboardHost } from "./host-mode";
import { OfficialImportError, uploadRows } from "./official-import";

// The usage a file holds, brought over to this instance. The file is what a
// desktop app saves under Settings → Data → Export — this app's, or the
// official app's, which writes the same file: one machine's hours, each with
// its model and the cost the app worked out. Nothing here goes to the official
// cloud or comes from it, so this road stands where that one does not: for an
// account the official cloud keeps no readable history for, and on a hosted
// site, which has no desktop app to sign in with.
//
// What comes over lands as a record of its own, found again by the machine the
// file names: a later file from that machine adds to it and never doubles it.
// A file from the very machine this is running on is another matter. This app
// reads the same files on it and uploads what is still there, so the whole file
// would be on the instance twice. Of such a file only the days are brought
// that this machine's own history does not have — what the tools have dropped
// from disk since — and a day is told in the time zone of the page, the way
// this app tells its days.

export const USAGE_FILE_MAX_BYTES = 5 * 1024 * 1024;
const SCHEMAS = new Set(["tokentracker.local-usage.v1", "tokentracker.local-usage.v2"]);
const MACHINE_ID = /^[A-Za-z0-9_-]{8,128}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// What the instance keeps of a row. The file may hold more (which backend a
// model was reached through, how much of a cost was reported); none of it is
// uploaded by any device, so none of it is brought.
const TOKEN_FIELDS = [
  "input_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
  "total_tokens",
  "billable_total_tokens",
  "conversation_count",
];

const fail = (code, status = 0) => { throw new OfficialImportError(code, status); };

const validTime = (value) => typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

// Whether a text has a control character in it, asked of each character: a
// regular expression that spells them out is what the linter refuses.
const hasControlCharacter = (text) => {
  for (const character of text) {
    if (character.codePointAt(0) < 32) return true;
  }
  return false;
};

// A row the instance would not keep is left out rather than allowed to fail
// the request it is in; a file is read as it is, not as the app that wrote it
// meant it.
function cleanRow(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)
    || typeof entry.source !== "string" || !/^[a-z0-9_-]{1,80}$/.test(entry.source)
    || typeof entry.model !== "string" || !entry.model.trim() || entry.model.length > 200 || hasControlCharacter(entry.model)
    || !validTime(entry.hour_start) || Date.parse(entry.hour_start) % 1_800_000 !== 0) return null;
  const row = { hour_start: entry.hour_start, source: entry.source, model: entry.model };
  for (const field of TOKEN_FIELDS) {
    const value = entry[field] ?? (field === "billable_total_tokens" ? entry.total_tokens : 0);
    if (!Number.isSafeInteger(value) || value < 0) return null;
    row[field] = value;
  }
  if (Number.isFinite(entry.total_cost_usd) && entry.total_cost_usd >= 0) row.total_cost_usd = entry.total_cost_usd;
  return row;
}

/**
 * What a file of usage holds: `{ machine: { id, name, platform },
 * exportedAt, rows, skipped }`. `skipped` counts the rows read but left
 * out. Throws `import_file_invalid` for anything that is not such a file.
 */
export function readUsageFile(text) {
  let value = null;
  try { value = JSON.parse(text); } catch { /* said below */ }
  const machine = value && typeof value === "object" ? value.machine : null;
  if (!value || typeof value !== "object" || Array.isArray(value) || !SCHEMAS.has(value.schema) || value.scope !== "device-history"
    || !machine || typeof machine !== "object" || typeof machine.id !== "string" || !MACHINE_ID.test(machine.id)
    || typeof machine.name !== "string" || !Array.isArray(value.rows)) fail("import_file_invalid");
  const rows = new Map();
  let skipped = 0;
  for (const entry of value.rows) {
    const row = cleanRow(entry);
    if (!row) {
      skipped += 1;
      continue;
    }
    // A row with nothing in it brings nothing.
    if (!(row.total_tokens > 0) && !(row.conversation_count > 0)) continue;
    const key = `${row.source}|${row.model}|${row.hour_start}`;
    // An hour twice over is one row: the larger, as the instance keeps it.
    if (!rows.has(key) || row.total_tokens > rows.get(key).total_tokens) rows.set(key, row);
  }
  return {
    machine: {
      id: machine.id,
      name: machine.name.trim() || machine.id,
      platform: typeof machine.platform === "string" ? machine.platform.slice(0, 30) : "",
    },
    exportedAt: validTime(value.exported_at) ? value.exported_at : "",
    rows: [...rows.values()],
    skipped,
  };
}

// The tokens a page shows for rows: the billable ones where any row has them,
// as this app picks one measure for a scope.
function summarize(rows, timeZone) {
  let tokens = 0;
  let billable = 0;
  const days = new Set();
  for (const row of rows) {
    tokens += row.total_tokens;
    billable += row.billable_total_tokens;
    days.add(getLocalDayKey({ timeZone, date: row.hour_start }));
  }
  const sorted = [...days].sort();
  return { rows: rows.length, days: days.size, tokens: billable > 0 ? billable : tokens, from: sorted[0] || "", to: sorted[sorted.length - 1] || "" };
}

/**
 * What a file will bring. `{ file, ownMachineId, knownDays, timeZone }`:
 * `ownMachineId` is this machine, where that is known; `knownDays` the days
 * its own history has. Resolves to `{ mode, own, machine, exportedAt, rows,
 * skipped, whole, brought, leftOut }`, with `mode` one of `whole` (the whole
 * file), `missing-days` (of this machine's file, the days it lacks) and
 * `nothing`; `whole` and `brought` are `{ rows, days, tokens, from, to }`.
 */
export function planUsageFile({ file, ownMachineId = "", knownDays = null, timeZone = null }) {
  const whole = summarize(file.rows, timeZone);
  const own = Boolean(ownMachineId) && ownMachineId === file.machine.id;
  // Days that are not known — the history could not be read, or has none yet,
  // as before this app's first sync — say nothing about what is missing.
  const comparable = own && knownDays && knownDays.size > 0;
  const rows = comparable ? file.rows.filter((row) => !knownDays.has(getLocalDayKey({ timeZone, date: row.hour_start }))) : file.rows;
  const brought = comparable ? summarize(rows, timeZone) : whole;
  return {
    mode: !comparable ? "whole" : rows.length ? "missing-days" : "nothing",
    own,
    machine: file.machine,
    exportedAt: file.exportedAt,
    rows,
    skipped: file.skipped,
    whole,
    brought,
    leftOut: comparable ? { days: whole.days - brought.days, tokens: whole.tokens - brought.tokens } : null,
  };
}

async function localJson(path, fetchImpl) {
  try {
    const response = await fetchImpl(path, { cache: "no-store", headers: { Accept: "application/json", ...await getLocalApiAuthHeaders(fetchImpl) } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * This machine and the days its own history has, as the desktop app's local
 * service says: `{ machineId, days }`, either empty where that cannot be had —
 * on a hosted site, where there is no such service.
 */
export async function readLocalHistory({ from, to, timeZone = null, fetchImpl = fetch, local = isLocalDashboardHost() } = {}) {
  if (!local) return { machineId: "", days: null };
  const identity = await localJson("/api/local-usage", fetchImpl);
  const current = identity?.current_device_id;
  if (typeof current !== "string" || !current.startsWith("local:")) return { machineId: "", days: null };
  const machineId = current.slice("local:".length);
  const query = new URLSearchParams({ from, to, device_id: current });
  if (timeZone) query.set("tz", timeZone);
  else query.set("tz_offset_minutes", String(getBrowserTimeZoneOffsetMinutes()));
  const history = await localJson(`/functions/tokentracker-usage-daily?${query}`, fetchImpl);
  if (!history || !Array.isArray(history.data)) return { machineId, days: null };
  return { machineId, days: new Set(history.data.map((day) => day?.day).filter((day) => typeof day === "string" && DAY.test(day))) };
}

/** Reads a file and says what it will bring, on this machine where that is known. */
export async function planUsageFileText(text, { fetchImpl = fetch, local = isLocalDashboardHost(), timeZone = getBrowserTimeZone() } = {}) {
  const file = readUsageFile(text);
  if (!file.rows.length) fail("import_file_empty");
  const span = summarize(file.rows, timeZone);
  const history = local
    ? await readLocalHistory({ from: span.from, to: span.to, timeZone, fetchImpl })
    : { machineId: "", days: null };
  return planUsageFile({ file, ownMachineId: history.machineId, knownDays: history.days, timeZone });
}

// The identity of the record a file lands in: the machine it came from, and
// not this one, so it never merges into what this machine uploads by itself.
// The server keeps 64 characters of it.
export const fileMachineId = (machineId) => `file-${String(machineId || "")}`.slice(0, 64);

/**
 * Brings what a plan holds over to this instance. `params`: `{ accessToken,
 * plan, deviceName, onProgress, fetchImpl, signal, uploadId, pause }`;
 * `accessToken` is the signed-in user's on this instance, `deviceName` the
 * name the record is given. Resolves to `{ deviceId, batches, rows, days,
 * tokens, from, to }`.
 */
export async function importUsageFile({
  accessToken, plan, deviceName, onProgress = () => {}, fetchImpl = fetch, signal, uploadId, pause,
}) {
  const outcome = await uploadRows({
    accessToken,
    rows: plan.rows,
    deviceName,
    machineId: fileMachineId(plan.machine.id),
    onProgress,
    fetchImpl,
    signal,
    uploadId,
    pause,
  });
  return { ...outcome, ...plan.brought };
}
