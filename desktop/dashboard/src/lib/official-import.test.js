import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  IMPORT_PLATFORM, OfficialImportError, attribution, dayRows, importMachineId, importOfficialDevice,
  listInstanceDevices, listOfficialDevices, shiftDay, splitBatches,
} from "./official-import";

// A private instance, as the runtime configuration names it after a server
// switch, and the official cloud the history comes from.
const PRIVATE = { baseUrl: "https://token-api.example.com/", anonKey: `anon_${"a".repeat(40)}` };
const OFFICIAL = "https://api.tokentracker.cc/functions/";
const INSTANCE = "https://token-api.example.com/functions/";
const part = (value) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const SESSION = `${part({ alg: "HS256" })}.${part({ sub: "user-1" })}.session-signature`;
const TOKEN = "official-access-token";
// As the official cloud sends it: snake_case fields, the id in the lower case.
const OFFICIAL_DEVICE = { id: "0aa8a1a2-b3c4-4d5e-8f90-a1b2c3d4e5f6", device_name: "Win-1080Ti", platform: "win", created_at: "2026-11-13T00:00:00.000Z", total_tokens: 90 };
// As the page lists it.
const DEVICE = { id: OFFICIAL_DEVICE.id, name: OFFICIAL_DEVICE.device_name, platform: OFFICIAL_DEVICE.platform, createdAt: OFFICIAL_DEVICE.created_at, totalTokens: OFFICIAL_DEVICE.total_tokens };
const UUID = "6f1c0a3e-2b7d-4c8e-9f01-23456789abcd";

// Two days of one device on the official cloud: two models on the first,
// one of them used through two tools.
const BREAKDOWN = {
  from: "2026-03-04", to: "2026-03-05", days: 0,
  sources: [
    {
      source: "codex",
      totals: { total_tokens: 90, input_tokens: 40, cached_input_tokens: 20, cache_creation_input_tokens: 0, output_tokens: 30, reasoning_output_tokens: 6, conversation_count: 5 },
      models: [{ model: "gpt-5", totals: { total_tokens: 90, input_tokens: 40, cached_input_tokens: 20, cache_creation_input_tokens: 0, output_tokens: 30, reasoning_output_tokens: 6, conversation_count: 5, total_cost_usd: "0.5" } }],
    },
    {
      source: "opencode",
      totals: { total_tokens: 30, input_tokens: 30, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0, reasoning_output_tokens: 0, conversation_count: 3 },
      models: [{ model: "claude-sonnet-5", totals: { total_tokens: 30, input_tokens: 30, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0, reasoning_output_tokens: 0, conversation_count: 3, total_cost_usd: "0.1" } }],
    },
    {
      source: "claude-code",
      totals: { total_tokens: 60, input_tokens: 6, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 54, reasoning_output_tokens: 54, conversation_count: 1 },
      models: [{ model: "claude-sonnet-5", totals: { total_tokens: 60, input_tokens: 6, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 54, reasoning_output_tokens: 54, conversation_count: 1, total_cost_usd: "0.2" } }],
    },
  ],
};
const DAYS = {
  from: "2026-03-01", to: "2026-03-06", data: [
    { day: "2026-03-04", total_tokens: 150, billable_total_tokens: 150, input_tokens: 70, output_tokens: 70, cached_input_tokens: 20, cache_creation_input_tokens: 0, reasoning_output_tokens: 30, conversation_count: 6, models: { "gpt-5": 90, "claude-sonnet-5": 60 }, total_cost_usd: "0.7" },
    { day: "2026-03-05", total_tokens: 30, billable_total_tokens: 30, input_tokens: 30, output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, conversation_count: 3, models: { "claude-sonnet-5": 30 }, total_cost_usd: "0.1" },
    { day: "2026-03-06", total_tokens: 0, billable_total_tokens: 0, input_tokens: 0, output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, conversation_count: 0, models: {}, total_cost_usd: "0" },
  ],
};

beforeEach(() => { window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE }; });
afterEach(() => {
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  vi.unstubAllGlobals();
});

// The official cloud and the instance behind one fetch, with a note of every
// call: `{ host, slug, params, method, authorization, apikey, body }`.
function stubClouds({ official, instance } = {}) {
  const calls = [];
  const answer = async (url, init = {}) => {
    const target = new URL(String(url));
    const headers = init.headers || {};
    const call = {
      host: target.hostname,
      slug: target.pathname.split("/").pop(),
      params: Object.fromEntries(target.searchParams),
      method: init.method || "GET",
      authorization: headers.Authorization,
      apikey: headers.apikey,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const route = call.host === "api.tokentracker.cc" ? official : instance;
    const reply = route ? route(call, calls) : { status: 404, data: { error: "no route" } };
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.data };
  };
  const fetchMock = vi.fn(answer);
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

const officialCloud = (extra) => (call) => {
  if (call.authorization !== `Bearer ${TOKEN}`) return { status: 401, data: { error: "Unauthorized" } };
  if (call.slug === "tokentracker-account-devices") return { status: 200, data: { from: "2026-03-01", to: "2026-03-06", devices: [OFFICIAL_DEVICE, { id: "not-an-id", device_name: "Broken", platform: "x", created_at: "", total_tokens: 5 }], account_sources: [] } };
  if (call.slug === "tokentracker-account-daily") return { status: 200, data: DAYS };
  if (call.slug === "tokentracker-account-model-breakdown") return { status: 200, data: BREAKDOWN };
  return extra ? extra(call) : { status: 404, data: {} };
};

const instance = (extra) => (call) => {
  if (call.slug === "tokentracker-account-devices") {
    return call.authorization === `Bearer ${SESSION}`
      ? { status: 200, data: { devices: [{ id: UUID, device_name: "E5-1080TI", platform: "Win32", created_at: "", total_tokens: "9" }, { id: "x", device_name: " " }] } }
      : { status: 401, data: { error: "Unauthorized" } };
  }
  if (call.slug === "tokentracker-device-token-issue") {
    return call.authorization === `Bearer ${SESSION}`
      ? { status: 200, data: { token: "device-token-1", device_id: UUID.toUpperCase(), created_at: "", machine_id: "m", membership: {} } }
      : { status: 401, data: { error: "Unauthorized" } };
  }
  if (call.slug === "tokentracker-ingest") {
    return call.authorization === "Bearer device-token-1"
      ? { status: 200, data: { ok: true, inserted: call.body.buckets.length } }
      : { status: 401, data: { error: "Unauthorized" } };
  }
  return extra ? extra(call) : { status: 404, data: {} };
};

const progress = () => { const seen = []; return [seen, (event) => seen.push(event)]; };

it("names the record a history lands in after the official device, and no machine", () => {
  expect(importMachineId(DEVICE.id)).toBe("official-0aa8a1a2-b3c4-4d5e-8f90-a1b2c3d4e5f6");
  expect(importMachineId(DEVICE.id)).toHaveLength(45);
  expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  expect(shiftDay("2024-02-28", 1)).toBe("2024-02-29");
  expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
});

it("puts a model under the tool that used it most, with how its tokens were made up there", () => {
  const chosen = attribution(BREAKDOWN);
  expect(chosen.get("gpt-5")).toMatchObject({ source: "codex", tokens: 90 });
  expect(chosen.get("claude-sonnet-5").source).toBe("claude-code");
  expect(chosen.get("claude-sonnet-5").ratios).toEqual({
    input_tokens: 0.1, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0.9, reasoning_output_tokens: 0.9, conversation_count: 1 / 60,
  });
  expect(chosen.has("gpt-6")).toBe(false);
  expect(attribution(null).size).toBe(0);
  // A model with no tokens still gets a tool, and a breakdown without numbers breaks nothing.
  expect(attribution({ sources: [{ source: "codex", models: [{ model: "gpt-6", totals: { total_tokens: "x" } }] }, { models: [{ model: "gpt-7" }] }] }).get("gpt-6"))
    .toMatchObject({ source: "codex", tokens: 0 });
});

it("turns a day into rows that add up to it exactly", () => {
  const chosen = attribution(BREAKDOWN);
  const rows = dayRows(DAYS.data[0], chosen, "2026-03-03T16:00:00.000Z");
  expect(rows.map((row) => [row.model, row.source, row.total_tokens])).toEqual([["gpt-5", "codex", 90], ["claude-sonnet-5", "claude-code", 60]]);
  expect(rows.every((row) => row.hour_start === "2026-03-03T16:00:00.000Z" && row.billable_total_tokens === row.total_tokens && row.total_cost_usd === 0)).toBe(true);
  const sum = (counter) => rows.reduce((total, row) => total + row[counter], 0);
  for (const counter of ["total_tokens", "input_tokens", "cached_input_tokens", "cache_creation_input_tokens", "output_tokens", "reasoning_output_tokens"]) {
    expect(sum(counter)).toBe(DAYS.data[0][counter]);
  }
  expect(sum("conversation_count")).toBe(6);
  // The input tokens lie mostly with gpt-5, the output tokens and the reasoning with Claude.
  expect(rows[0].input_tokens).toBeGreaterThan(rows[1].input_tokens);
  expect(rows[1].output_tokens).toBeGreaterThan(rows[0].output_tokens);
  expect(rows[0].cached_input_tokens).toBe(20);
  expect(rows[1].cached_input_tokens).toBe(0);
  for (const row of rows) expect(Number.isSafeInteger(row.input_tokens) && row.input_tokens >= 0).toBe(true);

  // One model on a day, counters with nothing to share, a model nobody named a tool for.
  const single = dayRows({ day: "2026-03-05", total_tokens: 5, input_tokens: 5, output_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_output_tokens: 0, conversation_count: 2, models: { "some-model": 5 } }, chosen, "x");
  expect(single).toEqual([{ hour_start: "x", source: "unknown", model: "some-model", total_tokens: 5, billable_total_tokens: 5, total_cost_usd: 0, input_tokens: 5, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0, reasoning_output_tokens: 0, conversation_count: 2 }]);
  // A day with no tokens is no rows; one named with and without a space is one row.
  expect(dayRows({ day: "2026-03-06", total_tokens: 0, models: {} }, chosen, "x")).toEqual([]);
  expect(dayRows({ total_tokens: 12, models: { "a": 5, "a ": 7 } }, chosen, "x").map((row) => row.total_tokens)).toEqual([12]);
});

it("splits rows into requests the server takes", () => {
  const row = (index) => ({ hour_start: "2026-03-04T00:00:00.000Z", source: "codex", model: `m${index}`, total_tokens: 1, input_tokens: 1 });
  const batches = splitBatches(Array.from({ length: 901 }, (_, index) => row(index)));
  expect(batches.map((batch) => batch.length)).toEqual([400, 400, 101]);
  expect(splitBatches([])).toEqual([]);
  // By bytes as well: rows that together would be too much go in more than one request.
  const wide = { hour_start: "2026-03-04T00:00:00.000Z", source: "codex", model: "m".repeat(190), total_tokens: 1, input_tokens: 1 };
  const byBytes = splitBatches(Array.from({ length: 6 }, () => wide), { maxRows: 10, maxBytes: 1000 });
  expect(byBytes.length).toBeGreaterThan(1);
  expect(byBytes.flat()).toHaveLength(6);
  expect(byBytes.every((batch) => new TextEncoder().encode(JSON.stringify({ buckets: batch })).length <= 1000)).toBe(true);
  expect(splitBatches(Array.from({ length: 6 }, () => wide), { maxRows: 10, maxBytes: 100_000 })).toHaveLength(1);
});

it("reads the official cloud's devices with its token alone", async () => {
  const { calls } = stubClouds({ official: officialCloud() });
  const listed = await listOfficialDevices(TOKEN, { now: new Date("2026-12-12T10:00:00") });
  expect(listed).toEqual({
    from: "2026-03-01", to: "2026-03-06",
    devices: [{ id: "0aa8a1a2-b3c4-4d5e-8f90-a1b2c3d4e5f6", name: "Win-1080Ti", platform: "win", createdAt: "2026-11-13T00:00:00.000Z", totalTokens: 90 }],
  });
  const [call] = calls;
  expect(call.host).toBe("api.tokentracker.cc");
  expect(call.slug).toBe("tokentracker-account-devices");
  expect(call.authorization).toBe(`Bearer ${TOKEN}`);
  expect(call.apikey).toBeUndefined();
  expect(call.method).toBe("GET");
  // The span asked for: three years back from today, which is as far as the official cloud goes.
  expect(call.params.from < call.params.to && Date.parse(call.params.to) - Date.parse(call.params.from) > 1000 * 86_400_000).toBe(true);
});

it("says why the official cloud would not answer", async () => {
  for (const [status, code] of [[401, "import_rejected"], [403, "import_rejected"], [402, "import_membership"], [429, "import_rate_limited"], [400, "import_window"], [500, "import_failed"]]) {
    stubClouds({ official: () => ({ status, data: { error: "x" } }) });
    await expect(listOfficialDevices(TOKEN)).rejects.toMatchObject({ message: code, status });
  }
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
  await expect(listOfficialDevices(TOKEN)).rejects.toMatchObject({ message: "import_unreachable", status: 0 });
  stubClouds({ official: () => ({ status: 200, data: { from: "2026-01-01", to: "2026-01-02" } }) });
  await expect(listOfficialDevices(TOKEN)).rejects.toMatchObject({ message: "import_invalid_data", status: 503 });
});

it("lists what the account has on this instance with its own session", async () => {
  const { calls } = stubClouds({ instance: instance() });
  expect(await listInstanceDevices(SESSION)).toEqual([{ id: UUID, name: "E5-1080TI", platform: "Win32" }]);
  const [call] = calls;
  expect(`${call.host}${call.slug}`).toContain("tokentracker-account-devices");
  expect(call.authorization).toBe(`Bearer ${SESSION}`);
  expect(call.apikey).toBe(PRIVATE.anonKey);
  await expect(listInstanceDevices("not-a-session")).rejects.toMatchObject({ message: "sign_in_required", status: 401 });
});

it("brings one device over: read on the official cloud, uploaded here under a record of its own", async () => {
  const { calls } = stubClouds({ official: officialCloud(), instance: instance() });
  const [seen, onProgress] = progress();
  const result = await importOfficialDevice({
    officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "Official cloud · Win-1080Ti",
    from: "2026-03-01", to: "2026-03-06", uploadId: "11111111-2222-3333-4444-555555555555", onProgress, pause: null,
  });

  expect(result).toEqual({ deviceId: UUID, rows: 3, tokens: 180, days: 2, from: "2026-03-04", to: "2026-03-05", batches: 1 });
  expect(calls.map((call) => call.slug)).toEqual([
    "tokentracker-account-daily", "tokentracker-account-model-breakdown", "tokentracker-device-token-issue", "tokentracker-ingest",
  ]);
  // The official cloud is asked about that device alone, with its token alone.
  const [days, models, issue, upload] = calls;
  expect(days.host).toBe("api.tokentracker.cc");
  expect(days.authorization).toBe(`Bearer ${TOKEN}`);
  expect(days.apikey).toBeUndefined();
  expect(days.params).toEqual({ from: "2026-03-01", to: "2026-03-06", device_id: DEVICE.id.toLowerCase(), tz_offset_minutes: "0" });
  // The breakdown over the days that have usage, and no more.
  expect(models.params).toEqual({ from: "2026-03-04", to: "2026-03-05", device_id: DEVICE.id.toLowerCase(), tz_offset_minutes: "0" });
  // This instance sees the session and the rows; never the official token.
  expect(issue.host).toBe("token-api.example.com");
  expect(issue.authorization).toBe(`Bearer ${SESSION}`);
  expect(issue.apikey).toBe(PRIVATE.anonKey);
  expect(issue.body).toEqual({ device_name: "Official cloud · Win-1080Ti", platform: IMPORT_PLATFORM, machine_id: "official-0aa8a1a2-b3c4-4d5e-8f90-a1b2c3d4e5f6" });
  expect(upload.authorization).toBe("Bearer device-token-1");
  expect(upload.body.upload_id).toBe("11111111-2222-3333-4444-555555555555");
  expect(calls.some((call) => call.host !== "api.tokentracker.cc" && call.authorization === `Bearer ${TOKEN}`)).toBe(false);
  expect(calls.some((call) => call.host === "api.tokentracker.cc" && call.authorization !== `Bearer ${TOKEN}`)).toBe(false);

  // Without a time zone the official cloud's days are UTC days, filed at their start.
  const rows = upload.body.buckets;
  expect(rows.map((row) => [row.hour_start, row.source, row.model, row.total_tokens])).toEqual([
    ["2026-03-04T00:00:00.000Z", "codex", "gpt-5", 90],
    ["2026-03-04T00:00:00.000Z", "claude-code", "claude-sonnet-5", 60],
    ["2026-03-05T00:00:00.000Z", "claude-code", "claude-sonnet-5", 30],
  ]);
  const first = rows.filter((row) => row.hour_start === rows[0].hour_start);
  expect(first.reduce((sum, row) => sum + row.conversation_count, 0)).toBe(6);
  expect(first.reduce((sum, row) => sum + row.input_tokens, 0)).toBe(70);
  expect(seen.map((event) => `${event.phase} ${event.done}/${event.total}`)).toEqual(["read 0/1", "upload 1/1"]);
  expect(seen.every((event) => event.device === DEVICE)).toBe(true);
});

it("files a day at this computer's midnight when a time zone is given", async () => {
  const { calls } = stubClouds({ official: officialCloud(), instance: instance() });
  await importOfficialDevice({
    officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, pause: null,
  });
  expect(calls[0].params.tz).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(calls[0].params.tz_offset_minutes).toBeUndefined();
  const start = calls.at(-1).body.buckets[0].hour_start;
  expect(new Date(start).getHours()).toBe(0);
  expect(new Date(start).getDate()).toBe(4);
});

it("makes nothing on this instance for a device with no usage in the span", async () => {
  const { calls } = stubClouds({ official: (call) => (call.slug === "tokentracker-account-daily" ? { status: 200, data: { from: "2026-03-01", to: "2026-03-06", data: [{ day: "2026-03-02", total_tokens: 0, models: {} }] } } : officialCloud()(call)), instance: instance() });
  const result = await importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null });
  expect(result).toMatchObject({ rows: 0, tokens: 0, days: 0, batches: 0, deviceId: null });
  expect(calls.map((call) => call.slug)).toEqual(["tokentracker-account-daily"]);
});

it("waits when the instance asks for a pause, then goes on", async () => {
  let uploads = 0;
  const { calls } = stubClouds({
    official: officialCloud(),
    instance: (call) => {
      if (call.slug !== "tokentracker-ingest") return instance()(call);
      uploads += 1;
      return uploads === 1 ? { status: 429, data: { ok: false, code: "cloud_sync_throttled", retry_after_seconds: 7 } } : instance()(call);
    },
  });
  const waits = [];
  const result = await importOfficialDevice({
    officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: async (ms) => { waits.push(ms); },
  });
  expect(result.rows).toBe(3);
  expect(waits).toEqual([150, 7000]);
  expect(calls.filter((call) => call.slug === "tokentracker-ingest").length).toBe(2);
});

it("stops with the reason when this instance refuses", async () => {
  const refusing = stubClouds({ official: officialCloud(), instance: (call) => (call.slug === "tokentracker-ingest" ? { status: 403, data: { ok: false, code: "cloud_device_revoked", status: 403 } } : instance()(call)) });
  await expect(importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null }))
    .rejects.toMatchObject({ message: "import_instance_rejected", status: 403 });
  expect(refusing.calls.some((call) => call.slug === "tokentracker-ingest")).toBe(true);

  // A record that cannot be made: nothing is uploaded, and the reason says so.
  const noRecord = stubClouds({ official: officialCloud(), instance: (call) => (call.slug === "tokentracker-device-token-issue" ? { status: 409, data: { error: "cloud_machine_limit", status: 409 } } : instance()(call)) });
  await expect(importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null }))
    .rejects.toMatchObject({ message: "import_instance_rejected", status: 409 });
  expect(noRecord.calls.some((call) => call.slug === "tokentracker-ingest")).toBe(false);

  // Without a session on this instance the official cloud is not asked at all.
  const signedOut = stubClouds({ official: officialCloud(), instance: instance() });
  await expect(importOfficialDevice({ officialToken: TOKEN, accessToken: "not-a-session", device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null }))
    .rejects.toMatchObject({ message: "sign_in_required", status: 401 });
  expect(signedOut.calls).toHaveLength(0);
});

it("stops where it was told to, and says so", async () => {
  const controller = new AbortController();
  const { calls } = stubClouds({ official: officialCloud(), instance: instance() });
  const pause = async () => { controller.abort(); };
  await expect(importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", signal: controller.signal, pause }))
    .rejects.toMatchObject({ message: "import_cancelled", status: 409 });
  expect(calls.map((call) => call.slug)).toEqual(["tokentracker-account-daily"]);
  expect(new OfficialImportError("import_cancelled")).toMatchObject({ name: "OfficialImportError", message: "import_cancelled", status: 0, code: "import_cancelled" });
});

it("refuses an answer it cannot make rows of, before anything reaches this instance", async () => {
  const run = (data) => importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: DEVICE, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null });
  const bad = (data) => stubClouds({ official: (call) => (call.slug === "tokentracker-account-daily" ? { status: 200, data } : officialCloud()(call)), instance: instance() });

  let clouds = bad({ from: "2026-03-01", to: "2026-03-06", data: "no" });
  await expect(run()).rejects.toMatchObject({ message: "import_invalid_data", status: 503 });
  expect(clouds.calls.map((call) => call.slug)).toEqual(["tokentracker-account-daily"]);

  // A day that is not a date has no rows; nothing else is asked or made.
  clouds = bad({ from: "2026-03-01", to: "2026-03-06", data: [{ day: "2026-02-30", total_tokens: 50, models: { a: 50 } }] });
  expect(await run()).toMatchObject({ rows: 0, tokens: 0, batches: 0 });
  expect(clouds.calls.map((call) => call.slug)).toEqual(["tokentracker-account-daily"]);

  await expect(importOfficialDevice({ officialToken: TOKEN, accessToken: SESSION, device: { id: "nope" }, deviceName: "d", from: "2026-03-01", to: "2026-03-06", pause: null }))
    .rejects.toMatchObject({ message: "import_invalid_data" });
});
