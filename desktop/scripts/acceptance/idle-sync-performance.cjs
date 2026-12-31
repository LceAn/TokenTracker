"use strict";

// node scripts/acceptance/idle-sync-performance.cjs [number of half hours]
// Run with the same Node version on both revisions. Exercise empty provider
// passes, never discovery, the installed profile, credentials, or uploads.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { performance } = require("node:perf_hooks");
const {
  parseRolloutIncremental,
  parseClaudeIncremental,
  parseGeminiIncremental,
  parseOpencodeIncremental,
} = require("../../src/lib/rollout");

const count = Number(process.argv[2] ?? 12000);
assert.ok(Number.isSafeInteger(count) && count > 0 && count <= 100000);
const passes = [parseRolloutIncremental, parseClaudeIncremental, parseGeminiIncremental, parseOpencodeIncremental];

async function main() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tracker-idle-"));
  try {
    const hourly = { version: 3, buckets: {}, groupQueued: {}, modelAttributionPolicy: { codex: "observed" } };
    const projectHourly = { version: 2, buckets: {}, projects: {} };
    for (let i = 0; i < count; i++) {
      const hour = new Date(Date.UTC(2020, 0, 1) + i * 1800000).toISOString();
      const totals = { input_tokens: 96, output_tokens: 32, total_tokens: 128 };
      hourly.buckets[`test|Demo-v2|${hour}`] = { totals, queuedKey: "same" };
      projectHourly.buckets[`demo|test|${hour}`] = { totals: { ...totals }, project_key: "demo" };
    }
    const cursors = { version: 1, files: {}, hourly, projectHourly };
    const initial = JSON.stringify([hourly.buckets, projectHourly.buckets]);
    const args = {
      cursors,
      rolloutFiles: [], projectFiles: [], sessionFiles: [], messageFiles: [],
      queuePath: path.join(dir, "queue.jsonl"),
      projectQueuePath: path.join(dir, "project.queue.jsonl"),
    };
    const times = [];
    for (let trial = -1; trial < 5; trial++) {
      const started = performance.now();
      for (let round = 0; round < 3; round++) {
        for (const parse of passes) {
          const result = await parse(args);
          assert.equal(result.bucketsQueued, 0);
          assert.equal(result.projectBucketsQueued, 0);
        }
      }
      const elapsed = performance.now() - started;
      if (trial >= 0) times.push(Math.round(elapsed * 10) / 10);
      assert.ok(JSON.stringify([cursors.hourly.buckets, cursors.projectHourly.buckets]) === initial);
      assert.deepEqual(await fs.readdir(dir), []);
    }
    const medianMs = [...times].sort((a, b) => a - b)[2];
    console.log(JSON.stringify({ node: process.version, count, passes: 3 * passes.length, times, medianMs }));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
