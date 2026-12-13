import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  USAGE_FILE_MAX_BYTES, fileMachineId, importUsageFile, planUsageFile, planUsageFileText, readLocalHistory, readUsageFile,
} from "./usage-file-import";
import { OfficialImportError } from "./official-import";

// A private instance, as the runtime configuration names it after a server
// switch; the file comes from a machine and nothing is asked of any cloud.
const PRIVATE = { baseUrl: "https://token-api.example.com/", anonKey: `anon_${"a".repeat(40)}` };
const part = (value) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const SESSION = `${part({ alg: "HS256" })}.${part({ sub: "user-1" })}.session-signature`;
const UUID = "6f1c0a3e-2b7d-4c8e-9f01-23456789abcd";
const MACHINE = "9f2c7a1e5b3d4c6e8a0f1e2d3c4b5a69";
const OWN = { id: MACHINE, name: "DESKTOP-OLD", platform: "win32" };

// A row as a desktop app writes it. The late one and the one after it are the
// same day in Shanghai, and not in UTC.
const H1 = "2026-09-01T10:00:00.000Z";
const H2 = "2026-09-02T23:30:00.000Z";
const H3 = "2026-09-03T02:00:00.000Z";
const H4 = "2026-12-01T10:00:00.000Z";
const row = (hour_start, source, model, tokens, extra = {}) => ({
  hour_start, source, model, input_tokens: tokens, cached_input_tokens: 0, cache_creation_input_tokens: 0,
  output_tokens: 0, reasoning_output_tokens: 0, total_tokens: tokens, billable_total_tokens: tokens, conversation_count: 1, ...extra,
});
const ROWS = [row(H1, "codex", "gpt-5", 100), row(H2, "claude", "claude-sonnet-5", 50), row(H3, "claude", "claude-sonnet-5", 70), row(H4, "codex", "gpt-5", 30)];
const fileOf = (rows, machine = OWN, schema = "tokentracker.local-usage.v1") => JSON.stringify({
  schema, scope: "device-history", machine, sequence: 7, exported_at: "2026-12-10T08:00:00.000Z", rows,
});
const code = (error) => error.code;

beforeEach(() => { window.__TOKENTRACKER_RUNTIME_CONFIG__ = { ...PRIVATE }; });
afterEach(() => {
  delete window.__TOKENTRACKER_RUNTIME_CONFIG__;
  vi.unstubAllGlobals();
});

// The desktop app's local service: who this machine is, and the days its own
// history has. Either may be missing.
function localService({ identity = { current_device_id: `local:${MACHINE}` }, days = ["2026-09-01"], dayStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init = {}) => {
    const target = new URL(String(url), "http://localhost");
    calls.push({ path: target.pathname, params: Object.fromEntries(target.searchParams), headers: init.headers || {} });
    const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
    if (target.pathname === "/api/local-auth") return reply(200, { token: "local-token" });
    if (target.pathname === "/api/local-usage") return identity ? reply(200, identity) : reply(401, {});
    if (target.pathname === "/functions/tokentracker-usage-daily") {
      return reply(dayStatus, { from: target.searchParams.get("from"), to: target.searchParams.get("to"), data: days.map((day) => ({ day, total_tokens: 5 })) });
    }
    return reply(404, {});
  });
  return { fetchImpl, calls };
}

// The instance behind one fetch, with a note of every call.
function stubInstance({ tokenStatus = 200, ingest = () => ({ status: 200, data: { ok: true } }) } = {}) {
  const calls = [];
  const answer = async (url, init = {}) => {
    const target = new URL(String(url));
    const headers = init.headers || {};
    const call = {
      host: target.hostname,
      slug: target.pathname.split("/").pop(),
      method: init.method || "GET",
      authorization: headers.Authorization,
      apikey: headers.apikey,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    if (call.host === "api.toketracker.cc") return { ok: false, status: 500, json: async () => ({ error: "no route" }) };
    if (call.slug === "tokentracker-device-token-issue") {
      return call.authorization === `Bearer ${SESSION}` && tokenStatus === 200
        ? { ok: true, status: 200, json: async () => ({ token: "device-token-1", device_id: UUID.toUpperCase(), machine_id: call.body.machine_id }) }
        : { ok: false, status: tokenStatus, json: async () => ({ error: "Unauthorized" }) };
    }
    if (call.slug === "tokentracker-ingest") {
      const reply = call.authorization === "Bearer device-token-1" ? ingest(call, calls) : { status: 401, data: { error: "Unauthorized" } };
      return { ok: reply.status < 400, status: reply.status, json: async () => reply.data };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const fetchMock = vi.fn(answer);
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

it("reads a file as a desktop app writes it, keeping what the instance keeps and leaving the rest out", () => {
  const file = readUsageFile(fileOf([
    { ...row(H1, "codex", "gpt-5", 100), total_cost_usd: 0.5, long_context_input_tokens: 20, cost_coverage: { version: 1 }, backend_usage: [] },
    row(H1, "codex", "gpt-5", 60),
    row(H2, "codex", "gpt-5", 0, { conversation_count: 0 }),
    row("2026-09-02T14:00:00.000Z", "codex", "gpt-5", 0, { conversation_count: 3 }),
    row("2026-09-02T15:00:00.000Z", "codex", "gpt-5", 10, { billable_total_tokens: undefined }),
    row("2026-09-02T12:10:00.000Z", "codex", "gpt-5", 10),
    row("2026-09-02T16:00:00.000Z", "codex", "gpt-5", -5),
    row("2026-09-02T17:00:00.000Z", "codex", "", 10),
    row("2026-09-02T19:00:00.000Z", "codex", "gpt-5\u0007x", 10),
    { ...row("2026-09-02T18:00:00.000Z", "Codex", "gpt-5", 10) },
  ], OWN, "tokentracker.local-usage.v2"));

  expect(file.machine).toEqual(OWN);
  expect(file.exportedAt).toBe("2026-12-10T08:00:00.000Z");
  expect(file.skipped).toBe(5);
  expect(file.rows).toEqual([
    { hour_start: H1, source: "codex", model: "gpt-5", input_tokens: 100, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0,
      reasoning_output_tokens: 0, total_tokens: 100, billable_total_tokens: 100, conversation_count: 1, total_cost_usd: 0.5 },
    { hour_start: "2026-09-02T14:00:00.000Z", source: "codex", model: "gpt-5", input_tokens: 0, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0,
      reasoning_output_tokens: 0, total_tokens: 0, billable_total_tokens: 0, conversation_count: 3 },
    { hour_start: "2026-09-02T15:00:00.000Z", source: "codex", model: "gpt-5", input_tokens: 10, cached_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 0,
      reasoning_output_tokens: 0, total_tokens: 10, billable_total_tokens: 10, conversation_count: 1 },
  ]);
  // A machine with no name of its own is named by its id.
  expect(readUsageFile(fileOf(ROWS, { id: MACHINE, name: " ", platform: "linux" })).machine).toEqual({ id: MACHINE, name: MACHINE, platform: "linux" });
});

it("refuses what is not such a file", () => {
  const good = JSON.parse(fileOf(ROWS));
  const broken = [
    "not json",
    JSON.stringify({ ...good, schema: "tokentracker.local-usage.v3" }),
    JSON.stringify({ ...good, scope: "account" }),
    JSON.stringify({ ...good, machine: { ...OWN, id: "short" } }),
    JSON.stringify({ ...good, rows: "none" }),
    JSON.stringify([]),
  ];
  for (const text of broken) {
    expect(() => readUsageFile(text)).toThrowError(OfficialImportError);
    try { readUsageFile(text); } catch (error) { expect(code(error)).toBe("import_file_invalid"); }
  }
});

it("brings another machine's file whole, and of this machine's file only the days its own history lacks", () => {
  const file = readUsageFile(fileOf(ROWS));
  const whole = { rows: 4, days: 4, tokens: 250, from: "2026-09-01", to: "2026-12-01" };

  const other = planUsageFile({ file, ownMachineId: "0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e", knownDays: new Set(["2026-09-01"]), timeZone: "UTC" });
  expect(other).toMatchObject({ mode: "whole", own: false, leftOut: null, whole, brought: whole });
  expect(other.rows).toHaveLength(4);

  const own = planUsageFile({ file, ownMachineId: MACHINE, knownDays: new Set(["2026-09-01", "2026-12-01"]), timeZone: "UTC" });
  expect(own.mode).toBe("missing-days");
  expect(own.rows.map((entry) => entry.hour_start)).toEqual([H2, H3]);
  expect(own.brought).toEqual({ rows: 2, days: 2, tokens: 120, from: "2026-09-02", to: "2026-09-03" });
  expect(own.leftOut).toEqual({ days: 2, tokens: 130 });
  expect(own.whole).toEqual(whole);

  expect(planUsageFile({ file, ownMachineId: MACHINE, knownDays: new Set(["2026-09-01", "2026-09-02", "2026-09-03", "2026-12-01"]), timeZone: "UTC" }).mode).toBe("nothing");
  // A day is told in the time zone given: in Shanghai the late row belongs to the day after, the same day as the row that follows it.
  const shanghai = planUsageFile({ file, ownMachineId: MACHINE, knownDays: new Set(["2026-09-01", "2026-12-01"]), timeZone: "Asia/Shanghai" });
  expect(shanghai.whole).toEqual({ rows: 4, days: 3, tokens: 250, from: "2026-09-01", to: "2026-12-01" });
  expect(shanghai.brought).toEqual({ rows: 2, days: 1, tokens: 120, from: "2026-09-03", to: "2026-09-03" });
  expect(shanghai.leftOut).toEqual({ days: 2, tokens: 130 });
  // A day this machine still has, told the other way round.
  expect(planUsageFile({ file, ownMachineId: MACHINE, knownDays: new Set(["2026-09-01", "2026-09-03", "2026-12-01"]), timeZone: "Asia/Shanghai" }).mode).toBe("nothing");
  expect(planUsageFile({ file, ownMachineId: MACHINE, knownDays: new Set(["2026-09-01", "2026-09-03", "2026-12-01"]), timeZone: "UTC" }).mode).toBe("missing-days");
});

it("brings this machine's file whole when its own history cannot say what is missing", () => {
  const file = readUsageFile(fileOf(ROWS));
  // Not readable — and not there yet, as before this app's first sync.
  for (const knownDays of [null, new Set()]) {
    expect(planUsageFile({ file, ownMachineId: MACHINE, knownDays, timeZone: "UTC" })).toMatchObject({ mode: "whole", own: true, leftOut: null });
  }
  // Where this machine is not known, nothing says the file is its own.
  expect(planUsageFile({ file, ownMachineId: "", knownDays: new Set(["2026-09-01"]), timeZone: "UTC" })).toMatchObject({ mode: "whole", own: false });
});

it("asks the desktop app's local service who this machine is and the days its own history has", async () => {
  const hosted = localService();
  expect(await readLocalHistory({ from: "2026-09-01", to: "2026-12-01", timeZone: "UTC", local: false, fetchImpl: hosted.fetchImpl })).toEqual({ machineId: "", days: null });
  expect(hosted.fetchImpl).not.toHaveBeenCalled();

  const app = localService({ days: ["2026-09-01", "2026-12-01", ""] });
  expect(await readLocalHistory({ from: "2026-09-01", to: "2026-12-01", timeZone: "Asia/Shanghai", fetchImpl: app.fetchImpl }))
    .toEqual({ machineId: MACHINE, days: new Set(["2026-09-01", "2026-12-01"]) });
  const asked = app.calls.find((call) => call.path === "/functions/tokentracker-usage-daily");
  expect(asked.params).toEqual({ from: "2026-09-01", to: "2026-12-01", device_id: `local:${MACHINE}`, tz: "Asia/Shanghai" });
  // The service's own credential goes with every request but the one that fetches it.
  expect(app.calls.filter((call) => call.path !== "/api/local-auth").every((call) => call.headers["x-tokentracker-local-auth"] === "local-token")).toBe(true);

  // Without a time zone of the page, the days are told by the clock's offset.
  const offset = localService();
  await readLocalHistory({ from: "2026-09-01", to: "2026-12-01", timeZone: null, fetchImpl: offset.fetchImpl });
  expect(offset.calls.find((call) => call.path === "/functions/tokentracker-usage-daily").params.tz_offset_minutes).toMatch(/^-?\d+$/);

  // The service not answering is no error: there is simply nothing to compare with.
  expect(await readLocalHistory({ from: "2026-09-01", to: "2026-12-01", timeZone: "UTC", fetchImpl: localService({ identity: null }).fetchImpl })).toEqual({ machineId: "", days: null });
  expect(await readLocalHistory({ from: "2026-09-01", to: "2026-12-01", timeZone: "UTC", fetchImpl: localService({ dayStatus: 500 }).fetchImpl })).toEqual({ machineId: MACHINE, days: null });
});

it("says what a file will bring, on this machine where that is known", async () => {
  const app = localService({ days: ["2026-09-01", "2026-12-01"] });
  const own = await planUsageFileText(fileOf(ROWS), { local: true, timeZone: "UTC", fetchImpl: app.fetchImpl });
  expect(own).toMatchObject({ mode: "missing-days", own: true, skipped: 0, brought: { rows: 2, tokens: 120 } });

  const web = localService();
  const whole = await planUsageFileText(fileOf(ROWS), { local: false, timeZone: "UTC", fetchImpl: web.fetchImpl });
  expect(whole).toMatchObject({ mode: "whole", own: false });
  expect(web.fetchImpl).not.toHaveBeenCalled();

  const empty = fileOf([row(H1, "codex", "gpt-5", 0, { conversation_count: 0 })]);
  await expect(planUsageFileText(empty, { local: false, timeZone: "UTC", fetchImpl: web.fetchImpl })).rejects.toMatchObject({ code: "import_file_empty" });
  await expect(planUsageFileText("{}", { local: false, timeZone: "UTC", fetchImpl: web.fetchImpl })).rejects.toMatchObject({ code: "import_file_invalid" });
});

it("names the record a file lands in after the machine it came from", () => {
  expect(fileMachineId(MACHINE)).toBe(`file-${MACHINE}`);
  expect(fileMachineId(`${MACHINE}${MACHINE}`)).toHaveLength(64);
  expect(fileMachineId("")).toBe("file-");
  expect(USAGE_FILE_MAX_BYTES).toBe(5 * 1024 * 1024);
});

it("brings a file over as one record under the signed-in user, and asks no cloud but the instance", async () => {
  const calls = stubInstance();
  const plan = planUsageFile({ file: readUsageFile(fileOf(ROWS)), ownMachineId: "", knownDays: null, timeZone: "UTC" });
  const seen = [];
  const outcome = await importUsageFile({
    accessToken: SESSION, plan, deviceName: "DESKTOP-OLD · from a file", onProgress: (done, total) => seen.push([done, total]),
    fetchImpl: fetch, uploadId: UUID,
  });

  expect(outcome).toEqual({ deviceId: UUID, batches: 1, rows: 4, days: 4, tokens: 250, from: "2026-09-01", to: "2026-12-01" });
  expect(seen).toEqual([[1, 1]]);
  expect(calls.every((call) => call.host === "token-api.example.com")).toBe(true);
  const issued = calls.find((call) => call.slug === "tokentracker-device-token-issue");
  expect(issued.method).toBe("POST");
  expect(issued.authorization).toBe(`Bearer ${SESSION}`);
  expect(issued.apikey).toBe(PRIVATE.anonKey);
  expect(issued.body).toEqual({ device_name: "DESKTOP-OLD · from a file", platform: "import", machine_id: `file-${MACHINE}` });
  const uploaded = calls.filter((call) => call.slug === "tokentracker-ingest");
  expect(uploaded).toHaveLength(1);
  expect(uploaded[0].authorization).toBe("Bearer device-token-1");
  expect(uploaded[0].body.upload_id).toBe(UUID);
  expect(uploaded[0].body.buckets).toHaveLength(4);
  expect(uploaded[0].body.buckets[0]).toEqual({ hour_start: H1, source: "codex", model: "gpt-5", input_tokens: 100, cached_input_tokens: 0,
    cache_creation_input_tokens: 0, output_tokens: 0, reasoning_output_tokens: 0, total_tokens: 100, billable_total_tokens: 100, conversation_count: 1 });
});

it("brings a long file over in parts the server takes, reporting each, and waits when it is asked to", async () => {
  const many = Array.from({ length: 401 }, (_, index) => row(new Date(Date.UTC(2026, 0, 1, 0, index * 30)).toISOString(), "codex", "gpt-5", 10));
  let ingests = 0;
  const calls = stubInstance({ ingest: (call) => {
    ingests += 1;
    return ingests === 2 ? { status: 429, data: { ok: false, retry_after_seconds: 2 } } : { status: 200, data: { ok: true } };
  } });
  const pauses = [];
  const seen = [];
  const outcome = await importUsageFile({
    accessToken: SESSION,
    plan: planUsageFile({ file: readUsageFile(fileOf(many)), ownMachineId: "", knownDays: null, timeZone: "UTC" }),
    deviceName: "DESKTOP-OLD · from a file",
    onProgress: (done, total) => seen.push([done, total]),
    fetchImpl: fetch, uploadId: UUID, pause: async (ms) => pauses.push(ms),
  });
  expect(outcome).toMatchObject({ rows: 401, batches: 2, tokens: 4010 });
  expect(pauses).toEqual([2000]);
  expect(seen).toEqual([[1, 2], [2, 2]]);
  // The second part was asked for again after the wait, so it is sent twice.
  expect(calls.filter((call) => call.slug === "tokentracker-ingest").map((call) => call.body.buckets.length)).toEqual([400, 1, 1]);
});

it("stops with the instance's own words for it when there is no session or it refuses", async () => {
  const plan = planUsageFile({ file: readUsageFile(fileOf(ROWS)), ownMachineId: "", knownDays: null, timeZone: "UTC" });
  const noSession = stubInstance({ tokenStatus: 401 });
  await expect(importUsageFile({ accessToken: "not-a-session", plan, deviceName: "x", fetchImpl: fetch })).rejects.toMatchObject({ code: "sign_in_required" });
  await expect(importUsageFile({ accessToken: SESSION, plan, deviceName: "x", fetchImpl: fetch })).rejects.toMatchObject({ code: "sign_in_required" });
  expect(noSession.filter((call) => call.slug === "tokentracker-device-token-issue")).toHaveLength(1);
  stubInstance({ ingest: () => ({ status: 500, data: { ok: false } }) });
  await expect(importUsageFile({ accessToken: SESSION, plan, deviceName: "x", fetchImpl: fetch })).rejects.toMatchObject({ code: "import_instance_rejected", status: 500 });
});
