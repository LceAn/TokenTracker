const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

test("silent Windows upgrade relaunches only after a successful install", () => {
  const source = read("TokenTrackerWin", "UpdateChecker.cs");
  const method = source.indexOf("internal static string BuildSilentInstallerArguments");
  const launch = source.indexOf("private static void LaunchSilentInstaller");
  assert.ok(method >= 0 && launch > method, "LaunchSilentInstaller must use the extracted argument builder");

  const builder = source.slice(method, launch);
  assert.match(builder, /\/FORCECLOSEAPPLICATIONS/);
  assert.match(builder, /&& start \\\"\\\"/);
  assert.doesNotMatch(builder, /[^&]& start /);
  assert.match(builder, /--startup/);
  assert.match(
    source.slice(launch, source.indexOf("ProcessStartInfo", launch)),
    /BuildSilentInstallerArguments\(setupPath,\s*appExe\)/,
    "the detached cmd must be built by BuildSilentInstallerArguments",
  );
});

test("silent Windows upgrade work does not resume on the WinForms synchronization context", () => {
  const source = read("TokenTrackerWin", "UpdateChecker.cs");
  assert.match(
    source,
    /if \(SynchronizationContext\.Current is not null\)\s*return await Task\.Run\(\(\) => CheckAsync\(silent\)\)/,
  );
  assert.match(
    source,
    /if \(SynchronizationContext\.Current is not null\)\s*return await Task\.Run\(\(\) => DownloadAndInstallAsync\(\)\)/,
  );

  const tray = read("TokenTrackerWin", "TrayApplicationContext.cs");
  assert.match(tray, /Task\.Run\(\(\) => _updateChecker\.CheckAsync\(silent: true\)\)/);
  assert.match(tray, /Task\.Run\(\(\) => _updateChecker\.DownloadAndInstallAsync\(\)\)/);
  assert.doesNotMatch(tray, /_ = _updateChecker\.(CheckAsync|DownloadAndInstallAsync)\(/);
});

test("the Windows installer force-closes a crashed host during upgrade", () => {
  const iss = read("TokenTrackerWin", "installer", "TokenTracker.iss");
  // Inno Setup accepts CloseApplications=force|yes|no. ForceCloseApplications
  // is only a command-line switch (/FORCECLOSEAPPLICATIONS), not a [Setup]
  // directive; CI's ISCC 6.7.1 rejects the latter.
  assert.match(iss, /^\s*CloseApplications=force\s*$/m);
  assert.doesNotMatch(iss, /^\s*ForceCloseApplications\s*=/m);
  assert.match(iss, /^\s*RestartApplications=no\s*$/m);
});

// A custom update channel is a GitHub repository the user named. Nobody has
// vouched for what it ships, so four things hold for it in the updater, and
// each one lives on a single line that this pins.
test("a release from a custom update channel is offered only when higher, never installed unattended, never unverified", () => {
  const decision = read("TokenTrackerWin", "UpdateChannel.cs");
  // Only a higher number: typing a name must not talk the build into
  // "updating" to an older or arbitrary version of somebody else's project.
  assert.match(
    decision,
    /if \(channel\.IsCustom\) return UpdateChecker\.CompareVersions\(installed\.Version, version\) < 0;/,
    "a custom channel must not be offered whatever it publishes, as the two built-in channels are",
  );

  const checker = read("TokenTrackerWin", "UpdateChecker.cs");
  // Never unattended: the launch-time check installs on its own only for this
  // build's own channel.
  assert.match(
    checker,
    /if \(silent && AutoUpdatePolicy\.IsEnabled\(\) && release\.Channel == _installed\.Channel && !release\.Channel\.IsCustom\)/,
  );
  // Never unverified: a custom release without checksums is refused even at
  // the last gate, where an old release of the built-in channels still passes.
  const verify = checker.slice(
    checker.indexOf("private async Task<bool> VerifySetupIntegrityAsync"),
    checker.indexOf("private static void DiscardDownload"),
  );
  assert.match(verify, /if \(_pendingChannel is \{ IsCustom: true \}\)[\s\S]*?IntegrityCheckFailed\?\.Invoke\(\);\s*return false;/);

  const client = read("TokenTrackerWin", "UpdateReleaseClient.cs");
  // Every address the release yields has to be a download of that repository,
  // and it has to carry checksums in the first place.
  assert.match(
    client,
    /if \(channel\.IsCustom\)\s*\{[\s\S]*?RequireOwnedDownloadUrl\(channel, tag, setupUrl, SetupAssetName\);\s*RequireOwnedDownloadUrl\(channel, tag, checksumsUrl, UpdateIntegrity\.ChecksumsAssetName\);/,
  );
  assert.match(client, /uri\.Scheme != Uri\.UriSchemeHttps \|\| !uri\.IsDefaultPort/);
  assert.match(client, /!uri\.Host\.Equals\("github\.com", StringComparison\.OrdinalIgnoreCase\)/);
  assert.match(client, /!uri\.AbsolutePath\.Equals\(expectedPath, StringComparison\.OrdinalIgnoreCase\)/);
});
