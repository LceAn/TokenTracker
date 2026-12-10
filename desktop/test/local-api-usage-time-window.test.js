const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const { createLocalApiHandler } = require("../src/lib/local-api");

// Half-hour buckets carry no request timing, so a time of day can only select
// whole buckets: from_time / to_time (HH:mm, in the request's zone) keep the
// buckets that START inside [from + from_time, to + to_time). These tests pin
// that rule, and that a request without the times answers exactly as before.

function usageRow(hourStart, totalTokens, { source = "codex", model = "gpt-5.5" } = {}) {
  return {
    source,
    model,
    hour_start: hourStart,
    input_tokens: totalTokens - 10,
    cached_input_tokens: 0,
    cache_creation_input_tokens: 0,
    output_tokens: 10,
    reasoning_output_tokens: 0,
    total_tokens: totalTokens,
    billable_total_tokens: totalTokens,
    conversation_count: 1,
  };
}

function projectRow(hourStart, totalTokens) {
  return {
    project_key: "owner/repo",
    project_ref: "https://github.com/owner/repo",
    source: "codex",
    hour_start: hourStart,
    input_tokens: totalTokens,
    output_tokens: 0,
    total_tokens: totalTokens,
    conversation_count: 1,
  };
}

async function call(handler, endpoint) {
  const url = new URL(`http://localhost${endpoint}`);
  const chunks = [];
  const req = { method: "GET", url: url.pathname + url.search, headers: { host: "localhost" } };
  const res = {
    statusCode: 200,
    setHeader() {},
    writeHead(statusCode) {
      this.statusCode = statusCode;
    },
    write(chunk) {
      chunks.push(chunk);
    },
    end(body) {
      if (body) chunks.push(body);
    },
  };
  assert.equal(await handler(req, res, url), true, endpoint);
  assert.equal(res.statusCode, 200, endpoint);
  return JSON.parse(chunks.join(""));
}

// A handler over a scratch queue. HOME is redirected too: nothing in these
// tests may read the developer's own tracker directory.
async function startApi(t, { rows, projectRows } = {}) {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), "tt-time-window-"));
  t.after(() => fs.promises.rm(tmp, { recursive: true, force: true }));
  t.mock.method(os, "homedir", () => tmp);
  const queuePath = path.join(tmp, "queue.jsonl");
  const write = (file, values) => fs.promises.writeFile(path.join(tmp, file), values.map((row) => JSON.stringify(row)).join("\n") + "\n");
  await write("queue.jsonl", rows);
  if (projectRows) await write("project.queue.jsonl", projectRows);
  const handler = createLocalApiHandler({ queuePath, trackerDataDir: tmp });
  return {
    handler,
    tmp,
    get: (endpoint) => call(handler, endpoint),
    rewrite: (values) => write("queue.jsonl", values),
  };
}

const DAY = "2026-07-17";
const range = (query) => `from=${DAY}&to=${DAY}&tz=UTC${query}`;
const summary = (api, query) => api.get(`/functions/tokentracker-usage-summary?${range(query)}`);
const daily = (api, query) => api.get(`/functions/tokentracker-usage-daily?${range(query)}`);

// Three buckets on one day: early morning, mid-morning and late evening.
const morning = usageRow(`${DAY}T01:00:00.000Z`, 100, { model: "early" });
const midmorning = usageRow(`${DAY}T09:30:00.000Z`, 200, { model: "middle" });
const evening = usageRow(`${DAY}T22:00:00.000Z`, 400, { model: "late" });

test("a time window keeps only the half-hour buckets that start inside it", async (t) => {
  const api = await startApi(t, { rows: [morning, midmorning, evening] });

  const narrowed = await summary(api, "&from_time=09:00&to_time=10:00");
  assert.equal(narrowed.totals.total_tokens, 200);
  assert.equal(narrowed.days, 1);

  const days = await daily(api, "&from_time=09:00&to_time=10:00");
  assert.deepEqual(days.data.map((d) => [d.day, d.total_tokens]), [[DAY, 200]]);

  const breakdown = await api.get(`/functions/tokentracker-usage-model-breakdown?${range("&from_time=09:00&to_time=10:00")}`);
  assert.deepEqual(breakdown.sources[0].models.map((m) => [m.model, m.totals.total_tokens]), [["middle", 200]]);
});

test("an absent start is midnight, an absent end is the end of the day, and the end time itself is excluded", async (t) => {
  const api = await startApi(t, { rows: [
    usageRow(`${DAY}T00:00:00.000Z`, 1, { model: "a" }),
    usageRow(`${DAY}T09:00:00.000Z`, 10, { model: "b" }),
    usageRow(`${DAY}T09:30:00.000Z`, 100, { model: "c" }),
    usageRow(`${DAY}T10:00:00.000Z`, 1_000, { model: "d" }),
    usageRow(`${DAY}T23:30:00.000Z`, 10_000, { model: "e" }),
  ] });

  // The bucket that starts at 10:00 covers 10:00–10:30, which is outside.
  assert.equal((await summary(api, "&to_time=10:00")).totals.total_tokens, 111);
  assert.equal((await summary(api, "&from_time=10:00")).totals.total_tokens, 11_000);
  assert.equal((await summary(api, "&from_time=09:30&to_time=09:30")).totals.total_tokens, 0,
    "a window whose start and end coincide selects nothing");
});

test("a window across several days is one continuous span", async (t) => {
  const api = await startApi(t, { rows: [
    usageRow("2026-07-01T22:00:00.000Z", 1, { model: "a" }),
    usageRow("2026-07-01T23:00:00.000Z", 10, { model: "b" }),
    usageRow("2026-07-02T03:00:00.000Z", 100, { model: "c" }),
    usageRow("2026-07-02T12:00:00.000Z", 1_000, { model: "d" }),
    usageRow("2026-07-03T01:00:00.000Z", 10_000, { model: "e" }),
    usageRow("2026-07-03T02:00:00.000Z", 100_000, { model: "f" }),
  ] });
  const span = (from, to, query) =>
    api.get(`/functions/tokentracker-usage-summary?from=${from}&to=${to}&tz=UTC${query}`);

  // 1 July 22:00 → 3 July 02:00: the whole of 2 July lies in between.
  const across = await span("2026-07-01", "2026-07-03", "&from_time=22:00&to_time=02:00");
  assert.equal(across.totals.total_tokens, 11_111);
  assert.equal(across.days, 3);

  // The day range still applies: 3 July is outside it even at an inside time.
  const clipped = await span("2026-07-01", "2026-07-02", "&from_time=22:00&to_time=13:00");
  assert.equal(clipped.totals.total_tokens, 1_111);
  assert.equal(clipped.days, 2);
});

test("the window follows the request's zone", async (t) => {
  // 08:00Z is 00:30 on the Pacific coast; 16:30Z is 08:30 there.
  const api = await startApi(t, { rows: [
    usageRow("2026-03-07T08:00:00.000Z", 100, { model: "utc-morning" }),
    usageRow("2026-03-07T16:30:00.000Z", 200, { model: "utc-afternoon" }),
  ] });
  const at = (zone) => api.get(`/functions/tokentracker-usage-summary?from=2026-03-07&to=2026-03-07&${zone}&from_time=08:00&to_time=09:00`);

  assert.equal((await at("tz=UTC")).totals.total_tokens, 100, "no offset: wall time is UTC");
  assert.equal((await at("tz=America%2FLos_Angeles")).totals.total_tokens, 200, "IANA zone");
  assert.equal((await at("tz_offset_minutes=-480")).totals.total_tokens, 200, "fixed offset");
});

test("a start time inside a clock-change gap starts at the first instant after it", async (t) => {
  // New York, 8 March 2026: 02:30 does not exist, the clock jumps to 03:00.
  const api = await startApi(t, { rows: [
    usageRow("2026-03-08T06:30:00.000Z", 100, { model: "before" }), // 01:30 EST
    usageRow("2026-03-08T07:30:00.000Z", 200, { model: "after" }), // 03:30 EDT
    usageRow("2026-03-08T08:00:00.000Z", 400, { model: "later" }),
  ] });
  const result = await api.get("/functions/tokentracker-usage-summary?from=2026-03-08&to=2026-03-08&tz=America%2FNew_York&from_time=02:30");
  assert.equal(result.totals.total_tokens, 600);
});

test("rolling figures keep whole days under a time window", async (t) => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const api = await startApi(t, { rows: [
    usageRow(`${yesterday}T09:00:00.000Z`, 100, { model: "morning" }),
    usageRow(`${yesterday}T15:00:00.000Z`, 200, { model: "afternoon" }),
  ] });

  const result = await api.get(`/functions/tokentracker-usage-summary?from=${yesterday}&to=${yesterday}&tz=UTC&from_time=14:00&to_time=16:00`);
  assert.equal(result.totals.total_tokens, 200);
  assert.equal(result.rolling.last_7d.totals.billable_total_tokens, 300);
  assert.equal(result.rolling.last_30d.totals.billable_total_tokens, 300);
});

test("malformed or dayless times read as whole days", async (t) => {
  const api = await startApi(t, { rows: [morning, midmorning, evening] });
  const whole = await summary(api, "");
  assert.equal(whole.totals.total_tokens, 700);

  for (const query of ["&from_time=9am", "&from_time=24:00", "&to_time=99:99", "&from_time=", "&to_time="]) {
    assert.deepEqual(await summary(api, query), whole, query);
  }
  // A time whose own day is missing or malformed has nothing to anchor to.
  // Without `from` the range is open at the start, so `to` alone is used.
  const open = await api.get(`/functions/tokentracker-usage-summary?to=${DAY}&tz=UTC&from_time=09:00`);
  assert.equal(open.totals.total_tokens, 700);
  assert.deepEqual(await summary(api, ""), whole, "the day range was not widened by a bad day key");
  const badDay = await api.get(`/functions/tokentracker-usage-summary?from=2026-02-30&to=${DAY}&tz=UTC&from_time=09:00`);
  assert.equal(badDay.totals.total_tokens, 700);
});

test("model breakdown, monthly, projects and device totals honour the window", async (t) => {
  const api = await startApi(t, {
    rows: [morning, midmorning, evening],
    projectRows: [
      projectRow(`${DAY}T01:00:00.000Z`, 100),
      projectRow(`${DAY}T09:30:00.000Z`, 200),
      projectRow(`${DAY}T22:00:00.000Z`, 400),
    ],
  });

  const models = await api.get(`/functions/tokentracker-usage-model-breakdown?${range("&from_time=09:00&to_time=10:00")}`);
  assert.equal(models.sources[0].totals.total_tokens, 200);

  const months = await api.get(`/functions/tokentracker-usage-monthly?${range("&from_time=09:00&to_time=10:00")}`);
  assert.deepEqual(months.data.map((m) => [m.month, m.total_tokens]), [["2026-07", 200]]);

  const projects = await api.get(`/functions/tokentracker-project-usage-summary?${range("&from_time=09:00&to_time=10:00")}`);
  assert.equal(projects.entries[0].total_tokens, "200");

  const detail = await api.get(`/functions/tokentracker-project-usage-detail?project_key=owner%2Frepo&${range("&from_time=09:00&to_time=10:00")}`);
  assert.equal(detail.totals.total_tokens, 200);
  assert.equal(detail.range_total_tokens, 200);
});

test("device totals select the same buckets as the usage endpoints", async (t) => {
  const api = await startApi(t, { rows: [morning, midmorning, evening] });
  const server = require("node:http").createServer(async (req, res) => {
    try {
      if (!await api.handler(req, res, new URL(req.url, "http://127.0.0.1"))) { res.writeHead(404); res.end(); }
    } catch (error) { res.writeHead(500); res.end(error.message); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const { token } = await (await fetch(`${origin}/api/local-auth`)).json();
  const devices = async (query) => {
    const response = await fetch(`${origin}/api/local-usage?${range(query)}`, {
      headers: { "x-tokentracker-local-auth": token },
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  assert.equal((await devices("")).devices[0].total_tokens, 700);
  assert.equal((await devices("&from_time=09:00&to_time=10:00")).devices[0].total_tokens, 200);
  assert.equal((await devices("")).devices[0].total_tokens, 700);
});

test("requests without the times answer exactly as before, before and after a windowed one", async (t) => {
  const api = await startApi(t, { rows: [morning, midmorning, evening] });
  const snapshot = async () => ({
    summary: await summary(api, ""),
    daily: await daily(api, ""),
    models: await api.get(`/functions/tokentracker-usage-model-breakdown?${range("")}`),
    months: await api.get(`/functions/tokentracker-usage-monthly?${range("")}`),
  });
  const before = await snapshot();

  for (const query of ["&from_time=09:00&to_time=10:00", "&from_time=22:00", "&to_time=02:00", "&from_time=10:00&to_time=09:00"]) {
    assert.notDeepEqual(await summary(api, query), before.summary, query);
  }

  assert.deepEqual(await snapshot(), before);
});

test("a windowed request leaves the shared whole-day aggregation cached", async (t) => {
  const api = await startApi(t, { rows: [morning, midmorning, evening] });
  // Warms the day aggregation for this queue and zone.
  assert.equal((await daily(api, "")).data.length, 1);

  const formatToParts = Intl.DateTimeFormat.prototype.formatToParts;
  let processed = 0;
  t.mock.method(Intl.DateTimeFormat.prototype, "formatToParts", function (...args) {
    processed++;
    return formatToParts.apply(this, args);
  });

  // The window pass compares bucket instants; only its two bounds, today and
  // the kept buckets are read back through the zone.
  assert.equal((await summary(api, "&from_time=09:00&to_time=10:00")).totals.total_tokens, 200);
  assert.equal(processed, 4, "two bounds, one lookup for today, one for the single kept bucket");

  processed = 0;
  assert.equal((await daily(api, "")).data[0].total_tokens, 700);
  assert.equal(processed, 0, "the unwindowed request is answered from the cached aggregation");
});
