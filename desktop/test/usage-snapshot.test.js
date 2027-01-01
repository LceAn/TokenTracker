"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { parseGeminiIncremental, parseOpencodeIncremental } = require("../src/lib/rollout");

const hour = "2026-09-09T10:30:00.000Z";
const bucket = (count) => ({ totals: { total_tokens: count }, queuedKey: String(count) });

async function idle(t, cursors, parse = parseGeminiIncremental) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tracker-snapshot-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const result = await parse({
    cursors,
    sessionFiles: [],
    messageFiles: [],
    queuePath: path.join(dir, "queue.jsonl"),
    projectQueuePath: path.join(dir, "project.queue.jsonl"),
  });
  assert.equal(result.bucketsQueued, 0);
  assert.equal(result.projectBucketsQueued, 0);
  assert.deepEqual(await fs.readdir(dir), []);
}

test("idle passes preserve every own project label as JSON data and isolate metadata", async t => {
  const projects = Object.fromEntries(["demo", "constructor", "__proto__"].map(
    (label) => [label, { name: label, recorded: 1 }],
  ));
  const buckets = Object.fromEntries([["__proto__", bucket(8)], ["sample", bucket(3)]]);
  const cursors = { projectHourly: { version: 2, projects, buckets } };
  await idle(t, cursors);
  const next = cursors.projectHourly.projects;
  assert.deepEqual(JSON.parse(JSON.stringify(cursors.projectHourly.buckets)), buckets);
  assert.equal(Object.getPrototypeOf(cursors.projectHourly.buckets), Object.prototype);
  assert.deepEqual(JSON.parse(JSON.stringify(next)), projects);
  assert.equal(Object.getPrototypeOf(next), Object.prototype);
  next.demo.recorded++;
  assert.equal(projects.demo.recorded, 1);
  assert.equal(next.__proto__.name, "__proto__");
});

test("v3 normalizes only source case and outer whitespace, maintaining first slot / last value", async t => {
  const canonical = "agent@work|Demo-V2|" + hour;
  const buckets = {
    [canonical]: bucket(7),
    [" Agent@Work | Demo-V2 |" + hour]: bucket(15),
    ["agent@work|demo-v2|" + hour]: bucket(17),
    ["other||" + hour]: bucket(11),
    ["other|" + hour]: bucket(12),
    ["agent@work|Model + Tier|" + hour]: bucket(29),
    ["agent@work|Model/β|tail|more"]: bucket(13),
    ["CODEX|Model|" + hour]: bucket(19),
    "agent|model|": bucket(99),
  };
  const groupQueued = { ["custom|" + hour]: "saved" };
  const cursors = { hourly: { version: 3, buckets, groupQueued } };
  await idle(t, cursors);
  assert.deepEqual(cursors.hourly.buckets, {
    [canonical]: bucket(15),
    ["agent@work|demo-v2|" + hour]: bucket(17),
    ["other|unknown|" + hour]: bucket(12),
    ["agent@work|Model + Tier|" + hour]: bucket(29),
    ["agent@work|Model/β|tail|more"]: bucket(13),
    ["codex|Model|" + hour]: bucket(19),
  });
  assert.deepEqual(cursors.hourly.groupQueued, groupQueued);
  assert.notEqual(buckets, cursors.hourly.buckets);
  const before = structuredClone(cursors.hourly.buckets);
  cursors.hourly.buckets["NEW| Later |" + hour] = bucket(120);
  await idle(t, cursors, parseOpencodeIncremental);
  assert.deepEqual(cursors.hourly.buckets, { ...before, ["new|Later|" + hour]: bucket(120) });
});

test("v1 repair markers and observed model siblings survive an idle upgrade and reload", async t => {
  const cursors = { hourly: { buckets: {
    ["agent|" + hour]: bucket(9),
    ["codex|A|" + hour]: bucket(3),
    ["codex|B|" + hour]: bucket(4),
  } } };
  await idle(t, cursors);
  assert.equal(cursors.hourly.version, 3);
  assert.equal(cursors.hourly.groupQueued["agent|" + hour], "9");
  assert.deepEqual(cursors.hourly.buckets["agent|unknown|" + hour], bucket(9));
  assert.deepEqual(cursors.hourly.buckets["codex|A|" + hour], bucket(3));
  assert.deepEqual(cursors.hourly.buckets["codex|B|" + hour], bucket(4));
  const restored = JSON.parse(JSON.stringify(cursors));
  await idle(t, restored);
  assert.deepEqual(restored.hourly.buckets, cursors.hourly.buckets);
  assert.deepEqual(restored.hourly.groupQueued, cursors.hourly.groupQueued);
});

test("v2 drops obsolete group markers and ignores empty project entries", async t => {
  const cursors = {
    hourly: { version: 2, buckets: { [hour]: bucket(8) }, groupQueued: { old: "done" } },
    projectHourly: { projects: { "": {}, missing: null, valid: { name: "visible" } } },
  };
  await idle(t, cursors);
  assert.deepEqual(cursors.hourly.buckets, { ["codex|unknown|" + hour]: bucket(8) });
  assert.deepEqual(cursors.hourly.groupQueued, {});
  assert.deepEqual(cursors.projectHourly.projects, { valid: { name: "visible" } });
});

test("already normalized and unusual keys follow the same v2/v3 rules", async t => {
  const input = {};
  const expected = {};
  for (const source of ["a", "agent@2", "test-a.b", "ABC", " padded ", "來源", " "]) {
    for (const model of ["A", "test-2/b", "a b", " 中文 ", "", " ", "A\t"]) {
      for (const time of [hour, "year|week", "x", ""]) {
        const raw = [source, model, time].join("|");
        input[raw] = bucket(Object.keys(input).length + 1);
        if (time) {
          const key = [source.trim().toLowerCase() || "codex", model.trim() || "unknown", time].join("|");
          expected[key] = input[raw];
        }
      }
    }
  }
  const cursors = { hourly: { version: 3, buckets: input } };
  await idle(t, cursors);
  assert.deepEqual(cursors.hourly.buckets, expected);
  assert.deepEqual(Object.keys(cursors.hourly.buckets), Object.keys(expected));
  assert.equal(input["a|A|" + hour].totals.total_tokens, 1);
});
