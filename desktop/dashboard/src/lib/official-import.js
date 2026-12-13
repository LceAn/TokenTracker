import { CLOUDFLARE_API_URL } from "./insforge-deployment-config.mjs";
import { functionUrlFor } from "./function-url";
import { isValidJwtShape } from "./auth-token";
import { getInsforgeAnonKey, getInsforgeRemoteUrl } from "./insforge-config";

// The usage an account keeps on the official cloud, brought over to this
// instance. Whoever asks for it signs in to the official cloud once, through
// the local server; the page then reads the official cloud with the token that
// comes back and hands the result to this instance through the way every
// device uploads. Three things follow from that. The token is used for the
// official cloud alone and is never sent to this instance. No instance has to
// be upgraded: the two functions the upload goes through are the ones every
// instance has. And bringing the same history over again changes nothing, as
// long as a day always becomes the same rows: it does, one row per day, source
// and model, filed at the start of the day.
//
// A day is all the official cloud keeps for more than about three months back,
// so a day is what comes over: its total and what each model had of it, as the
// official cloud worked them out. Which tool a model was used through is not
// in that answer; the model breakdown of the same span says, and a model goes
// under the tool that used it most there.

const DAY_MS = 86_400_000;
const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// What a row carries, besides its tokens. The official cloud counts a
// conversation where this instance does; the token counters keep their names.
const COUNTERS = [
  "input_tokens",
  "cached_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
  "reasoning_output_tokens",
  "conversation_count",
];
// The server takes 500 rows and 1 MB a request; the margin is for the JSON
// around the rows.
const BATCH_ROWS = 400;
const BATCH_BYTES = 900_000;
// Enough for a day of every model for years; past it, something is wrong.
const ROW_CEILING = 60_000;

export class OfficialImportError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.name = "OfficialImportError";
    this.code = code;
    this.status = status;
  }
}

export const IMPORT_PLATFORM = "import";

// The identity of the record a history lands in. It names the official device
// and nothing else, so bringing the same history over again finds the same
// record, and a real machine never has an id like it.
export function importMachineId(officialDeviceId) {
  return `official-${String(officialDeviceId || "").toLowerCase()}`;
}

function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function shiftDay(day, days) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function validDay(value) {
  return typeof value === "string" && DAY.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

// Thrown before a request, and after a pause, once the reader cancelled.
const stopped = (signal) => { if (signal?.aborted) throw new OfficialImportError("import_cancelled", 409); };

const count = (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
};

// --- reading the official cloud ---

function officialUrl(slug, params) {
  const url = new URL(functionUrlFor(CLOUDFLARE_API_URL, slug));
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  return url.toString();
}

function readFailure(status) {
  if (status === 401 || status === 403) return new OfficialImportError("import_rejected", status);
  if (status === 402) return new OfficialImportError("import_membership", status);
  if (status === 429) return new OfficialImportError("import_rate_limited", status);
  // 400 is how the official cloud says the days asked for lie before what it
  // still keeps.
  if (status === 400) return new OfficialImportError("import_window", status);
  return new OfficialImportError("import_failed", status);
}

async function readOfficial(token, slug, params, { fetchImpl = fetch, signal } = {}) {
  stopped(signal);
  let response;
  try {
    response = await fetchImpl(officialUrl(slug, params), {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal,
      // The official cloud knows this token; no key of any instance goes with it.
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
  } catch (error) {
    if (signal?.aborted) throw new OfficialImportError("import_cancelled", 409);
    throw new OfficialImportError("import_unreachable");
  }
  if (!response.ok) throw readFailure(response.status);
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== "object") throw new OfficialImportError("import_invalid_data", 503);
  return data;
}

/**
 * The devices the official cloud holds usage for, with what each has over the
 * span it still keeps: `{ from, to, devices: [{ id, name, platform,
 * createdAt, totalTokens }] }`.
 */
export async function listOfficialDevices(token, { fetchImpl = fetch, signal, now = new Date(), lookBackDays = 1095 } = {}) {
  const to = localDay(now);
  const from = shiftDay(to, -lookBackDays);
  const data = await readOfficial(token, "tokentracker-account-devices", { from, to, tz_offset_minutes: "0" }, { fetchImpl, signal });
  if (!Array.isArray(data.devices)) throw new OfficialImportError("import_invalid_data", 503);
  const devices = data.devices
    .filter((device) => device && typeof device.id === "string" && DEVICE_ID.test(device.id))
    .map((device) => ({
      id: device.id.toLowerCase(),
      name: typeof device.device_name === "string" ? device.device_name.trim() : "",
      platform: typeof device.platform === "string" ? device.platform.trim() : "",
      createdAt: typeof device.created_at === "string" ? device.created_at : "",
      totalTokens: count(device.total_tokens) ?? 0,
    }));
  return { from: validDay(data.from) ? data.from : from, to: validDay(data.to) ? data.to : to, devices };
}

/**
 * For each model of a span, the tool that used it most and how its tokens
 * were made up there: `Map<model, { source, tokens, ratios }>` with `ratios`
 * per token for every counter.
 */
export function attribution(breakdown) {
  const byModel = new Map();
  for (const group of Array.isArray(breakdown?.sources) ? breakdown.sources : []) {
    if (!group || typeof group.source !== "string" || !group.source.trim()) continue;
    for (const entry of Array.isArray(group.models) ? group.models : []) {
      const model = String(entry?.model ?? "").trim();
      const totals = entry?.totals || {};
      const tokens = count(totals.total_tokens) ?? 0;
      if (!model) continue;
      const ratios = {};
      for (const counter of COUNTERS) ratios[counter] = tokens > 0 ? (count(totals[counter]) ?? 0) / tokens : 0;
      const list = byModel.get(model) || [];
      list.push({ source: group.source.trim(), tokens, ratios });
      byModel.set(model, list);
    }
  }
  const chosen = new Map();
  for (const [model, list] of byModel) {
    list.sort((a, b) => b.tokens - a.tokens || (a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
    chosen.set(model, list[0]);
  }
  return chosen;
}

/**
 * The rows one day becomes. The day's tokens are split between its models as
 * the official cloud has them, and each counter of the day (its input tokens,
 * its conversations, ...) is split between the same rows in the proportions
 * the model breakdown gives, so that the rows add up to the day exactly.
 */
export function dayRows(bucket, attribute, hourStart) {
  const tokensOf = (model, value) => [String(model ?? "").trim() || "unknown", count(value) ?? 0];
  let models = Object.entries(bucket.models || {}).map(([model, value]) => tokensOf(model, value)).filter(([, tokens]) => tokens > 0);
  const tokensTotal = models.reduce((sum, [, tokens]) => sum + tokens, 0);
  if (!(tokensTotal > 0)) return [];
  // One model named twice, with and without a space, is one row here.
  const merged = new Map();
  for (const [model, tokens] of models) merged.set(model, (merged.get(model) || 0) + tokens);
  models = [...merged].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const rows = models.map(([model, tokens]) => ({
    hour_start: hourStart,
    source: attribute.get(model)?.source || "unknown",
    model,
    total_tokens: tokens,
    billable_total_tokens: tokens,
    total_cost_usd: 0,
  }));
  for (const counter of COUNTERS) {
    const total = count(bucket[counter]) ?? 0;
    if (total === 0) {
      for (const row of rows) row[counter] = 0;
      continue;
    }
    // What each row's share stands on: its tokens, times how much of a token
    // that counter was for its model. A counter nothing is known about is
    // shared by tokens alone.
    let weights = rows.map((row) => row.total_tokens * (attribute.get(row.model)?.ratios[counter] ?? 0));
    let weightTotal = weights.reduce((sum, value) => sum + value, 0);
    if (!(weightTotal > 0)) {
      weights = rows.map((row) => row.total_tokens);
      weightTotal = tokensTotal;
    }
    let largest = 0;
    let used = 0;
    rows.forEach((row, index) => {
      row[counter] = Math.floor((total * weights[index]) / weightTotal);
      used += row[counter];
      if (weights[index] > weights[largest]) largest = index;
    });
    // What the rounding left over goes to the row with the largest share.
    rows[largest][counter] += total - used;
  }
  return rows;
}

function validRow(row) {
  return typeof row.hour_start === "string" && Number.isFinite(Date.parse(row.hour_start))
    && typeof row.source === "string" && row.source.length > 0
    && typeof row.model === "string" && row.model.length > 0
    && COUNTERS.every((counter) => count(row[counter]) !== null)
    && count(row.total_tokens) !== null && count(row.billable_total_tokens) !== null;
}

// --- this instance ---

function instanceUrl(slug) {
  const root = getInsforgeRemoteUrl().replace(/\/$/, "");
  if (!root) throw new OfficialImportError("import_instance_changed", 409);
  return functionUrlFor(root, slug);
}

async function callInstance(slug, { bearer, params, body, fetchImpl = fetch, signal }) {
  stopped(signal);
  const url = new URL(instanceUrl(slug));
  for (const [name, value] of Object.entries(params || {})) url.searchParams.set(name, String(value));
  const headers = { Accept: "application/json", Authorization: `Bearer ${bearer}` };
  const anonKey = getInsforgeAnonKey();
  if (anonKey) headers.apikey = anonKey;
  let response;
  try {
    response = await fetchImpl(url.toString(), {
      method: body === undefined ? "GET" : "POST",
      headers: { ...headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      cache: "no-store",
      signal,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (signal?.aborted) throw new OfficialImportError("import_cancelled", 409);
    throw new OfficialImportError("import_instance_unreachable");
  }
  const data = await response.json().catch(() => null);
  return { status: response.status, data: data && typeof data === "object" ? data : null };
}

/** The records this account has on this instance: `[{ id, name, platform }]`. */
export async function listInstanceDevices(accessToken, { fetchImpl = fetch, signal, now = new Date() } = {}) {
  if (!isValidJwtShape(accessToken)) throw new OfficialImportError("sign_in_required", 401);
  const to = localDay(now);
  const { status, data } = await callInstance("tokentracker-account-devices", {
    bearer: accessToken, fetchImpl, signal, params: { from: shiftDay(to, -1095), to, tz_offset_minutes: "0" },
  });
  if (status === 401) throw new OfficialImportError("sign_in_required", 401);
  if (!data || !Array.isArray(data.devices)) throw new OfficialImportError("import_instance_failed", status);
  return data.devices
    .filter((device) => device && typeof device.device_name === "string" && device.device_name.trim())
    .map((device) => ({
      id: typeof device.id === "string" ? device.id.toLowerCase() : "",
      name: device.device_name.trim(),
      platform: typeof device.platform === "string" ? device.platform.trim() : "",
    }));
}

/** Rows in requests the server takes: by count and by size. */
export function splitBatches(rows, { maxRows = BATCH_ROWS, maxBytes = BATCH_BYTES } = {}) {
  // A row on its own is a little larger than inside a request, so the measure
  // errs on the safe side and is taken once per row.
  const sizeOf = (row) => new TextEncoder().encode(JSON.stringify({ upload_id: "00000000-0000-0000-0000-000000000000", buckets: [row] })).length;
  const batches = [];
  let batch = [];
  let bytes = 0;
  for (const row of rows) {
    const size = sizeOf(row);
    if (batch.length && (batch.length >= maxRows || bytes + size > maxBytes)) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push(row);
    bytes += size;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Puts rows on this instance as one record, the way every device uploads.
 * `params`: `{ accessToken, rows, deviceName, machineId, onProgress,
 * fetchImpl, signal, uploadId, pause }`. `accessToken` is the signed-in
 * user's on this instance. The record is found again by `machineId`, and a
 * row is kept over an older one with fewer tokens, so bringing the same rows
 * a second time adds nothing. Resolves to `{ deviceId, rows, tokens, batches }`.
 */
export async function uploadRows({
  accessToken, rows, deviceName, machineId, onProgress = () => {}, fetchImpl = fetch, signal, uploadId, pause = wait,
}) {
  if (!isValidJwtShape(accessToken)) throw new OfficialImportError("sign_in_required", 401);
  if (!rows.length) return { deviceId: null, rows: 0, tokens: 0, batches: 0 };
  const issued = await callInstance("tokentracker-device-token-issue", {
    bearer: accessToken,
    fetchImpl,
    signal,
    body: { device_name: String(deviceName || "").slice(0, 128), platform: IMPORT_PLATFORM, machine_id: machineId },
  });
  if (issued.status === 401) throw new OfficialImportError("sign_in_required", 401);
  if (!issued.data || typeof issued.data.token !== "string" || !issued.data.token) {
    throw new OfficialImportError("import_instance_rejected", issued.status);
  }

  const batches = splitBatches(rows);
  let throttled = 0;
  for (let index = 0; index < batches.length; index += 1) {
    if (signal?.aborted) throw new OfficialImportError("import_cancelled", 409);
    // One upload id for the whole run: the server lets the requests of one
    // upload follow each other without waiting.
    const upload = await callInstance("tokentracker-ingest", {
      bearer: issued.data.token,
      fetchImpl,
      signal,
      body: { buckets: batches[index], upload_id: uploadId },
    });
    if (upload.status === 429 && throttled < 3 && pause) {
      throttled += 1;
      const seconds = Math.min(120, count(upload.data?.retry_after_seconds) ?? 5);
      await pause(seconds * 1000);
      index -= 1;
      continue;
    }
    if (!upload.data || upload.data.ok === false || upload.status >= 400) {
      throw new OfficialImportError("import_instance_rejected", upload.status);
    }
    onProgress(index + 1, batches.length);
  }
  return {
    deviceId: typeof issued.data.device_id === "string" ? issued.data.device_id.toLowerCase() : null,
    rows: rows.length,
    tokens: rows.reduce((sum, row) => sum + row.total_tokens, 0),
    batches: batches.length,
  };
}

/**
 * Brings one official device's history over. `params`:
 * `{ officialToken, accessToken, device, deviceName, from, to, timeZone,
 * onProgress, fetchImpl, signal, uploadId, pause }`. `accessToken` is the
 * signed-in user's on this instance; `timeZone` an IANA name, which makes the
 * official cloud's days this computer's days (UTC when left out).
 * Resolves to `{ deviceId, rows, tokens, days, from, to, batches }`, with
 * `rows` 0 when the device has nothing in the span.
 */
export async function importOfficialDevice({
  officialToken, accessToken, device, deviceName, from, to, timeZone,
  onProgress = () => {}, fetchImpl = fetch, signal, uploadId, pause = wait,
}) {
  if (!isValidJwtShape(accessToken)) throw new OfficialImportError("sign_in_required", 401);
  if (!device || !DEVICE_ID.test(device.id || "")) throw new OfficialImportError("import_invalid_data", 503);
  // The official cloud keeps ids in the lower case; asked in any other, a
  // device_id that matches nothing would widen the answer to every device.
  const deviceId = device.id.toLowerCase();
  const report = (phase, done, total) => onProgress({ phase, device, done, total });
  const dayStart = timeZone
    ? (day) => {
      const time = new Date(`${day}T00:00:00`).getTime();
      return Number.isFinite(time) ? new Date(time).toISOString() : null;
    }
    : (day) => `${day}T00:00:00.000Z`;
  const params = { from, to, device_id: deviceId, ...(timeZone ? { tz: timeZone } : { tz_offset_minutes: "0" }) };

  report("read", 0, 1);
  const days = await readOfficial(officialToken, "tokentracker-account-daily", params, { fetchImpl, signal });
  if (!Array.isArray(days.data)) throw new OfficialImportError("import_invalid_data", 503);
  const buckets = days.data.filter((bucket) => bucket && validDay(bucket.day) && (count(bucket.total_tokens) ?? 0) > 0);
  const empty = { deviceId: null, rows: 0, tokens: 0, days: 0, from: days.from || from, to: days.to || to, batches: 0 };
  if (!buckets.length) return empty;
  if (buckets.length > 1100) throw new OfficialImportError("import_invalid_data", 503);
  if (signal?.aborted) throw new OfficialImportError("import_cancelled", 409);
  if (pause) await pause(150);
  stopped(signal);

  // The breakdown is asked for over the days that have usage, and no more.
  const span = {
    from: buckets.reduce((first, bucket) => (bucket.day < first ? bucket.day : first), buckets[0].day),
    to: buckets.reduce((last, bucket) => (bucket.day > last ? bucket.day : last), buckets[0].day),
  };
  const breakdown = await readOfficial(officialToken, "tokentracker-account-model-breakdown", { ...params, ...span }, { fetchImpl, signal });
  const attribute = attribution(breakdown);
  const rows = [];
  const seen = new Set();
  for (const bucket of buckets) {
    // A day kept in the answer twice would be counted twice.
    if (seen.has(bucket.day)) continue;
    seen.add(bucket.day);
    for (const row of dayRows(bucket, attribute, dayStart(bucket.day))) {
      if (validRow(row)) rows.push(row);
    }
  }
  if (!rows.length) return empty;
  if (rows.length > ROW_CEILING) throw new OfficialImportError("import_too_large", 413);

  const outcome = await uploadRows({
    accessToken, rows, deviceName, machineId: importMachineId(device.id), fetchImpl, signal, uploadId, pause,
    onProgress: (done, total) => report("upload", done, total),
  });
  return { ...outcome, days: new Set(rows.map((row) => row.hour_start)).size, from: span.from, to: span.to };
}
