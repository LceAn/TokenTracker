const fs = require("node:fs/promises");
const path = require("node:path");
const { writeFileAtomic } = require("./fs");

async function statIfPresent(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function ensureRuntimeDirectory(dir) {
  const target = await statIfPresent(dir);
  if (target?.isDirectory() && !target.isSymbolicLink()) return;
  if (target) await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
}

// One runtime is thousands of small files, and each was waited for before the
// next was started: that comparison took 17-28 s at the start of every
// launch, alongside the dashboard's first load. A batch at a time takes a
// fraction of it and compares every byte just the same.
//
// A turn is only ever held for one short step that waits on nothing else here.
// A folder must not hold one while its entries wait for theirs: with enough
// folders open at once every turn is held by a waiter and nothing moves.
const COMPARE_CONCURRENCY = 24;

function createPool(limit = COMPARE_CONCURRENCY) {
  let active = 0;
  const waiting = [];
  return async (step) => {
    if (active >= limit) await new Promise((resolve) => waiting.push(resolve));
    active += 1;
    try {
      return await step();
    } finally {
      active -= 1;
      waiting.shift()?.();
    }
  };
}

// Runtime refreshes run on every desktop launch. Compare bytes instead of
// deleting the installation: identical versions, interrupted copies, and local
// builds with unchanged version numbers all behave correctly. Never follow a
// destination symlink when replacing files or pruning obsolete entries.
async function copyRuntimeTree(from, to, turn = createPool()) {
  const source = await turn(() => fs.lstat(from));
  let target = await turn(() => statIfPresent(to));
  if (source.isSymbolicLink()) {
    const link = await fs.readlink(from);
    const resolved = path.resolve(path.dirname(from), link);
    if (target?.isSymbolicLink()
        && path.resolve(path.dirname(to), await fs.readlink(to)) === resolved) return;
    if (target) await fs.rm(to, { recursive: true, force: true });
    await fs.mkdir(path.dirname(to), { recursive: true });
    // Keep fs.cp's existing default link semantics for npm/pnpm installations.
    await fs.cp(from, to);
    return;
  }

  if (target && (target.isSymbolicLink() || source.isDirectory() !== target.isDirectory())) {
    await turn(() => fs.rm(to, { recursive: true, force: true }));
    target = null;
  }
  if (source.isDirectory()) {
    if (!target) await turn(() => fs.mkdir(to, { recursive: true }));
    const names = await turn(() => fs.readdir(from));
    const retained = new Set(names);
    // Every entry gets its turn even when one fails; the first failure is the
    // one reported, as it was when they ran one after the other.
    const failures = [];
    await Promise.all(names.map((name) => copyRuntimeTree(
      path.join(from, name), path.join(to, name), turn,
    ).catch((error) => {
      failures.push(error);
    })));
    if (failures.length > 0) throw failures[0];
    for (const name of await turn(() => fs.readdir(to))) {
      if (!retained.has(name)) {
        await turn(() => fs.rm(path.join(to, name), { recursive: true, force: true }));
      }
    }
    return;
  }

  if (!target) {
    await turn(() => fs.mkdir(path.dirname(to), { recursive: true }));
    await turn(() => fs.copyFile(from, to));
    return;
  }
  const content = await turn(() => fs.readFile(from));
  if (target?.isFile() && target.size === source.size
      && await turn(async () => content.equals(await fs.readFile(to)))) {
    if (process.platform !== "win32" && (source.mode & 0o777) !== (target.mode & 0o777)) {
      await fs.chmod(to, source.mode & 0o777);
    }
    return;
  }
  // Hooks may read the installed runtime while it is refreshed. Publish each
  // changed file atomically so they cannot read a truncated module.
  await turn(() => writeFileAtomic(to, content, { mode: source.mode & 0o777 }));
}

module.exports = { copyRuntimeTree, ensureRuntimeDirectory };
