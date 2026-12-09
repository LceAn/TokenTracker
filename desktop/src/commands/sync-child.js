// One sync, run in a child process. The server's periodic sync works this way
// already (see startNativeBackgroundSync in serve.js); its startup sync does
// too now. Several provider parsers read SQLite databases through execFileSync
// and parse for seconds at a stretch, and in the server's own process that is
// the event loop held — every dashboard request waiting on it — for as long as
// the sync runs, each time the app starts.
const cp = require("node:child_process");
const path = require("node:path");

/**
 * Runs `tokentracker sync <args...>` and settles with the way it ended.
 *
 * What the sync prints is still seen: its output goes on as before, and its
 * error output is passed on too. The command prints an error to that stream
 * and exits with 1, so a failed run is reported with its own words.
 *
 * @param {string[]} args - the sync command's arguments, after "sync".
 * @param {object} [options]
 * @param {NodeJS.ProcessEnv} [options.env] - what the child runs with; the
 *   server's own environment when not given.
 * @param {Function} [options.spawnImpl] - spawns the child; `child_process.spawn`
 *   when not given.
 * @param {NodeJS.WritableStream} [options.errorOutput] - where the sync's error
 *   output is passed on to; this process's own when not given.
 * @returns {Promise<void>} resolves when the sync exited with 0, rejects with
 *   an Error naming why otherwise.
 */
function runSyncChild(args, { env = process.env, spawnImpl = cp.spawn, errorOutput = process.stderr } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl(
      process.execPath,
      [path.join(__dirname, "..", "..", "bin", "tracker.js"), "sync", ...args],
      { stdio: ["ignore", "inherit", "pipe"], windowsHide: true, env },
    );
    let errors = "";
    child.stderr.on("data", (chunk) => {
      errors += chunk;
      errorOutput.write(chunk);
    });
    child.once("error", reject);
    // After the last of the error output, not merely the exit, so that what
    // the sync said is whole when it is read.
    child.once("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(failure(errors, code, signal)));
    });
  });
}

// The sync's own reason for failing: the line its error starts with, or the
// last thing it said, or only how it ended when it said nothing.
function failure(errors, code, signal) {
  const lines = String(errors).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const first = lines.find((line) => /^Error\b/.test(line));
  if (first) return first.replace(/^Error: /, "");
  if (lines.length > 0) return lines[lines.length - 1];
  return `sync exited with ${code ?? `signal ${signal}`}`;
}

module.exports = { runSyncChild };
