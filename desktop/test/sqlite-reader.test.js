const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const util = require("node:util");

const {
  readSqliteFirstValue,
  readSqliteJsonRows,
  readSqliteJsonRowsAsync,
  resetSqliteReaderWarningsForTests,
} = require("../src/lib/sqlite-reader");

function tempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tokentracker-sqlite-reader-"));
  const dbPath = path.join(dir, "state.db");
  fs.writeFileSync(dbPath, "", "utf8");
  return dbPath;
}

test("readSqliteJsonRows uses sqlite3 CLI first", () => {
  const dbPath = tempDbPath();
  const rows = readSqliteJsonRows(dbPath, "SELECT 1 AS n", {
    execFileSync(cmd, args, options) {
      assert.equal(cmd, "sqlite3");
      assert.deepEqual(args, ["-json", dbPath, "SELECT 1 AS n"]);
      assert.equal(options.windowsHide, true);
      return JSON.stringify([{ n: 1 }]);
    },
    requireFn() {
      throw new Error("node:sqlite should not be used");
    },
  });

  assert.deepEqual(rows, [{ n: 1 }]);
});

test("readSqliteJsonRowsAsync hides the sqlite3 console window on Windows", async () => {
  const dbPath = tempDbPath();
  const rows = await readSqliteJsonRowsAsync(dbPath, "SELECT 3 AS n", {
    async execFile(cmd, args, options) {
      assert.equal(cmd, "sqlite3");
      assert.deepEqual(args, ["-json", dbPath, "SELECT 3 AS n"]);
      assert.equal(options.windowsHide, true);
      return { stdout: JSON.stringify([{ n: 3 }]) };
    },
    requireFn() {
      throw new Error("node:sqlite should not be used");
    },
  });

  assert.deepEqual(rows, [{ n: 3 }]);
});

test("readSqliteJsonRows falls back to node:sqlite when sqlite3 CLI fails", () => {
  const dbPath = tempDbPath();
  let closed = false;
  const rows = readSqliteJsonRows(dbPath, "SELECT 2 AS n", {
    execFileSync() {
      throw new Error("spawn sqlite3 ENOENT");
    },
    requireFn(name) {
      assert.equal(name, "node:sqlite");
      return {
        DatabaseSync: class FakeDatabaseSync {
          constructor(actualDbPath, options) {
            assert.equal(actualDbPath, dbPath);
            assert.deepEqual(options, { readOnly: true });
          }

          prepare(sql) {
            assert.equal(sql, "SELECT 2 AS n");
            return {
              all() {
                return [{ n: 2 }];
              },
            };
          }

          close() {
            closed = true;
          }
        },
      };
    },
  });

  assert.deepEqual(rows, [{ n: 2 }]);
  assert.equal(closed, true);
});

test("readSqliteJsonRows warns once when no sqlite reader works", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";
  const options = {
    label: "OpenCode",
    env: {},
    stderr: { write(chunk) { stderr += chunk; } },
    execFileSync() {
      throw new Error("spawn sqlite3 ENOENT");
    },
    requireFn() {
      throw new Error("No such built-in module: node:sqlite");
    },
  };

  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 1", options), []);
  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 1", options), []);

  const matches = stderr.match(/Cannot read OpenCode SQLite database/g) || [];
  assert.equal(matches.length, 1);
  assert.match(stderr, /Install sqlite3 CLI/);
  assert.match(stderr, /Node\.js 22\+/);
});

test("readSqliteJsonRows includes low-level errors in debug mode", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";

  readSqliteJsonRows(dbPath, "SELECT 1", {
    label: "Kiro CLI",
    env: { TOKENTRACKER_DEBUG: "1" },
    stderr: { write(chunk) { stderr += chunk; } },
    execFileSync() {
      throw new Error("spawn sqlite3 ENOENT");
    },
    requireFn() {
      throw new Error("No such built-in module: node:sqlite");
    },
  });

  assert.match(stderr, /sqlite3 CLI failed: spawn sqlite3 ENOENT/);
  assert.match(stderr, /node:sqlite failed: No such built-in module: node:sqlite/);
});

test("readSqliteJsonRows stays quiet for query/schema failures", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";

  const rows = readSqliteJsonRows(dbPath, "SELECT value FROM MissingTable", {
    label: "Cursor",
    env: { TOKENTRACKER_DEBUG: "1" },
    stderr: { write(chunk) { stderr += chunk; } },
    execFileSync() {
      throw new Error("Parse error: no such table: MissingTable");
    },
    requireFn() {
      throw new Error("no such table: MissingTable");
    },
  });

  assert.deepEqual(rows, []);
  assert.equal(stderr, "");
});

test("readSqliteFirstValue trims string values and closes node:sqlite DB", () => {
  const dbPath = tempDbPath();
  let closed = false;
  const value = readSqliteFirstValue(dbPath, "SELECT value FROM ItemTable", "value", {
    execFileSync() {
      throw new Error("spawn sqlite3 ENOENT");
    },
    requireFn() {
      return {
        DatabaseSync: class FakeDatabaseSync {
          prepare() {
            return {
              all() {
                return [{ value: " token\n" }];
              },
            };
          }

          close() {
            closed = true;
          }
        },
      };
    },
  });

  assert.equal(value, "token");
  assert.equal(closed, true);
});

// A node:sqlite whose statement can be iterated, as the real one can, over
// given rows; it notes whether the database was closed.
function fakeNodeSqlite(rows) {
  const state = { closed: false, iterated: 0 };
  const requireFn = (name) => {
    assert.equal(name, "node:sqlite");
    return {
      DatabaseSync: class FakeDatabaseSync {
        prepare() {
          return {
            all() {
              throw new Error("a runtime with the iterator must not read everything at once");
            },
            iterate: function* iterate() {
              for (const row of rows) {
                state.iterated += 1;
                yield row;
              }
            },
          };
        }

        close() {
          state.closed = true;
        }
      },
    };
  };
  return { requireFn, state };
}

const noCli = () => {
  throw new Error("spawn sqlite3 ENOENT");
};

const bigRows = () => [
  { data: "a".repeat(1_000_000) },
  { data: "b".repeat(1_000_000) },
  { data: "c".repeat(1_000_000) },
];

test("node:sqlite fallback hands back a result that fits the row budget whole", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";
  const sqlite = fakeNodeSqlite(bigRows());
  const rows = readSqliteJsonRows(dbPath, "SELECT data FROM t", {
    execFileSync: noCli,
    requireFn: sqlite.requireFn,
    maxResultBytes: 7_000_000,
    stderr: { write(chunk) { stderr += chunk; } },
  });

  assert.deepEqual(rows.map((row) => row.data[0]), ["a", "b", "c"]);
  assert.equal(sqlite.state.closed, true);
  assert.equal(stderr, "");
});

test("node:sqlite fallback stops a result over the row budget instead of exhausting memory, and says it once", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";
  const sqlite = fakeNodeSqlite(bigRows());
  const options = {
    label: "OpenCode",
    env: {},
    execFileSync: noCli,
    requireFn: sqlite.requireFn,
    // Room for the first row alone; the second one is over.
    maxResultBytes: 2_500_000,
    stderr: { write(chunk) { stderr += chunk; } },
  };

  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT data FROM t", options), []);
  assert.equal(sqlite.state.closed, true, "the database is closed on the way out");
  assert.equal(sqlite.state.iterated, 2, "the read stops at the first row over the budget");
  assert.match(stderr, /Cannot read the whole OpenCode SQLite database at once\. the result is larger than 2 MB of row data/);

  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT data FROM t", options), []);
  assert.equal(stderr.split("Cannot read the whole").length - 1, 1, "said once per database");
});

test("a result over the row budget is thrown when the caller asks for read failures", () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  const sqlite = fakeNodeSqlite(bigRows());

  assert.throws(
    () => readSqliteJsonRows(dbPath, "SELECT data FROM t", {
      execFileSync: noCli,
      requireFn: sqlite.requireFn,
      maxResultBytes: 2_500_000,
      throwOnReadFailure: true,
    }),
    (error) => {
      assert.match(error.message, /Cannot read local SQLite database at .*: spawn sqlite3 ENOENT; the result is larger than 2 MB/);
      assert.equal(error.nodeSqliteError?.code, "SQLITE_RESULT_TOO_LARGE");
      return true;
    },
  );
  assert.equal(sqlite.state.closed, true);
});

test("readSqliteJsonRowsAsync keeps the same row budget in its node:sqlite fallback", async () => {
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  let stderr = "";
  const sqlite = fakeNodeSqlite(bigRows());
  const rows = await readSqliteJsonRowsAsync(dbPath, "SELECT data FROM t", {
    async execFile() {
      throw new Error("spawn sqlite3 ENOENT");
    },
    requireFn: sqlite.requireFn,
    maxResultBytes: 2_500_000,
    stderr: { write(chunk) { stderr += chunk; } },
  });

  assert.deepEqual(rows, []);
  assert.equal(sqlite.state.closed, true);
  assert.match(stderr, /Cannot read the whole local SQLite database at once/);
});

test("with a real node:sqlite, a database larger than the budget fails as this database's failure", (t) => {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require("node:sqlite"));
  } catch (_error) {
    t.skip("this runtime has no node:sqlite");
    return;
  }
  resetSqliteReaderWarningsForTests();
  const dbPath = tempDbPath();
  t.after(() => fs.rmSync(path.dirname(dbPath), { recursive: true, force: true }));
  const payload = "x".repeat(10_000);
  const writer = new DatabaseSync(dbPath);
  writer.exec("CREATE TABLE t (payload TEXT)");
  const insert = writer.prepare("INSERT INTO t (payload) VALUES (?)");
  for (let index = 0; index < 200; index += 1) insert.run(payload);
  writer.close();

  const options = { execFileSync: noCli, throwOnReadFailure: true };
  const whole = readSqliteJsonRows(dbPath, "SELECT payload FROM t", { ...options, maxResultBytes: 10_000_000 });
  assert.equal(whole.length, 200);

  assert.throws(
    () => readSqliteJsonRows(dbPath, "SELECT payload FROM t", { ...options, maxResultBytes: 1_000_000 }),
    (error) => error.nodeSqliteError?.code === "SQLITE_RESULT_TOO_LARGE",
  );
});

test("default sqlite3 CLI negative cache skips repeated spawns while node:sqlite works and recovers when fallback fails", async (t) => {
  resetSqliteReaderWarningsForTests();
  t.after(() => resetSqliteReaderWarningsForTests());
  const dbPath = tempDbPath();

  let syncCliAvailable = false;
  let syncCliCalls = 0;
  t.mock.method(cp, "execFileSync", () => {
    syncCliCalls += 1;
    if (!syncCliAvailable) {
      throw Object.assign(new Error("spawn sqlite3 ENOENT"), { code: "ENOENT" });
    }
    return JSON.stringify([{ n: 7 }]);
  });

  const workingNodeSqlite = () => ({
    DatabaseSync: class FakeDatabaseSync {
      prepare() { return { all() { return [{ n: 4 }]; } }; }
      close() {}
    },
  });
  const missingNodeSqlite = () => {
    throw new Error("No such built-in module: node:sqlite");
  };

  // While node:sqlite works, the second default read skips spawning sqlite3.
  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 4 AS n", { requireFn: workingNodeSqlite }), [{ n: 4 }]);
  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 4 AS n", { requireFn: workingNodeSqlite }), [{ n: 4 }]);
  assert.equal(syncCliCalls, 1);

  // If node:sqlite fails after sqlite3 is installed, default sync reader retries CLI and clears the negative cache.
  syncCliAvailable = true;
  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 7 AS n", { requireFn: missingNodeSqlite }), [{ n: 7 }]);
  assert.equal(syncCliCalls, 2);
  // Negative cache is cleared, so subsequent reads use the CLI directly.
  assert.deepEqual(readSqliteJsonRows(dbPath, "SELECT 7 AS n", { requireFn: workingNodeSqlite }), [{ n: 7 }]);
  assert.equal(syncCliCalls, 3);

  // Same recovery policy for the async default reader path.
  resetSqliteReaderWarningsForTests();
  let asyncCliAvailable = false;
  let asyncCliCalls = 0;
  const origExecFile = cp.execFile;
  const fakeExecFile = (_cmd, _args, _opts, cb) => {
    asyncCliCalls += 1;
    if (!asyncCliAvailable) {
      cb(Object.assign(new Error("spawn sqlite3 ENOENT"), { code: "ENOENT" }));
      return;
    }
    cb(null, JSON.stringify([{ n: 8 }]), "");
  };
  fakeExecFile[util.promisify.custom] = async () => {
    asyncCliCalls += 1;
    if (!asyncCliAvailable) {
      throw Object.assign(new Error("spawn sqlite3 ENOENT"), { code: "ENOENT" });
    }
    return { stdout: JSON.stringify([{ n: 8 }]), stderr: "" };
  };
  cp.execFile = fakeExecFile;
  t.after(() => {
    cp.execFile = origExecFile;
  });

  assert.deepEqual(await readSqliteJsonRowsAsync(dbPath, "SELECT 4 AS n", { requireFn: workingNodeSqlite }), [{ n: 4 }]);
  assert.deepEqual(await readSqliteJsonRowsAsync(dbPath, "SELECT 4 AS n", { requireFn: workingNodeSqlite }), [{ n: 4 }]);
  assert.equal(asyncCliCalls, 1);

  asyncCliAvailable = true;
  assert.deepEqual(await readSqliteJsonRowsAsync(dbPath, "SELECT 8 AS n", { requireFn: missingNodeSqlite }), [{ n: 8 }]);
  assert.equal(asyncCliCalls, 2);
  assert.deepEqual(await readSqliteJsonRowsAsync(dbPath, "SELECT 8 AS n", { requireFn: workingNodeSqlite }), [{ n: 8 }]);
  assert.equal(asyncCliCalls, 3);
});
