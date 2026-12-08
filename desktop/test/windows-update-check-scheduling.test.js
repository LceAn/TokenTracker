const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const repoRoot = path.join(__dirname, "..");

function readTrayContext() {
  return fs
    .readFileSync(path.join(repoRoot, "TokenTrackerWin/TrayApplicationContext.cs"), "utf8")
    .replace(/\r\n/g, "\n");
}

test("Windows tray schedules periodic silent update checks while resident", () => {
  const source = readTrayContext();

  // A long-lived tray process must re-check for updates, not only once at launch.
  assert.match(
    source,
    /private const int UpdateCheckIntervalMinutes = \d+ \* 60;/,
    "update check interval must be defined in hours worth of minutes",
  );
  assert.match(
    source,
    /private readonly System\.Windows\.Forms\.Timer _updateCheckTimer = new\(\)\n\s*\{\n\s*Interval = UpdateCheckIntervalMinutes \* 60 \* 1000,\n\s*\};/,
    "a dedicated timer must drive periodic update checks",
  );
  // Ticks run the same silent check as launch, off the WinForms sync context;
  // the switch in Settings is read again on each tick.
  assert.match(
    source,
    /_updateCheckTimer\.Tick \+= \(_, _\) => _ = Task\.Run\(\(\) =>\n\s*\{\n[\s\S]*?return _updateChecker\.CheckAsync\(silent: true\);\n\s*\}\);\n\s*ApplyUpdateInterval\(\);/,
    "timer ticks must run the same silent check as launch, off the WinForms sync context",
  );
  // The launch check stays in place.
  assert.match(
    source,
    /if \(!UpdateSettings\.IsEnabled\(\)\) return Task\.CompletedTask;\n\s*return _updateChecker\.CheckAsync\(silent: true\);\n\s*\}\);\n\s*_updateCheckTimer\.Tick/,
    "the launch-time check must be kept alongside the periodic one",
  );
});

test("periodic checks follow the interval and the switch chosen in Settings", () => {
  const source = readTrayContext();

  // "At startup only" stops the timer; a disabled check keeps it stopped. The
  // switch is read again on every tick, so it is honoured without a restart.
  assert.match(source, /if \(!UpdateSettings\.IsEnabled\(\)\) return Task\.CompletedTask;\n\s*return _updateChecker\.CheckAsync\(silent: true\);/);
  assert.match(source, /_updateCheckTimer\.Interval = hours \* 60 \* 60 \* 1000;/);
  assert.match(
    source,
    /case "updateIntervalHours" when value is long or int:\n\s*UpdateSettings\.SetInterval\(Convert\.ToInt32\(value\)\);\n\s*ApplyUpdateInterval\(\);/,
    "the interval the dashboard sends is a JSON number, boxed as Int64",
  );
});

test("periodic update check timer is disposed with the tray context", () => {
  const source = readTrayContext();
  const disposeStart = source.indexOf("protected override void Dispose(bool disposing)");
  assert.notEqual(disposeStart, -1, "Dispose override must exist");
  const dispose = source.slice(disposeStart);

  assert.match(
    dispose,
    /_updateCheckTimer\.Dispose\(\);/,
    "the update check timer must be disposed to avoid leaks after quit",
  );
});
