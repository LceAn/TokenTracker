const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

// Line endings are not what is being checked, and the file is CRLF in a
// checkout on Windows: read it with LF only.
const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8").replace(/\r\n/g, "\n");

test("silent Windows upgrade relaunches only after a successful install", () => {
  const source = read("TokenTrackerWin", "UpdateChecker.cs");
  const method = source.indexOf("internal static string BuildSilentInstallerArguments");
  const nextMethod = source.indexOf("internal static bool HasPostUpdateArgument", method);
  const launch = source.indexOf("private static void LaunchSilentInstaller");
  assert.ok(method >= 0 && nextMethod > method && launch > nextMethod, "LaunchSilentInstaller must use the extracted argument builder");

  const builder = source.slice(method, nextMethod);
  assert.match(builder, /\/FORCECLOSEAPPLICATIONS/);
  assert.match(builder, /&& start \\\"\\\"/);
  assert.doesNotMatch(builder, /[^&]& start /);
  assert.match(builder, /--startup/);
  assert.match(builder, /openDashboardAfterUpdate = false/);
  assert.match(builder, /PostUpdateArgument/);
  assert.match(
    source.slice(launch, source.indexOf("ProcessStartInfo", launch)),
    /BuildSilentInstallerArguments\(setupPath,\s*appExe,\s*openDashboardAfterUpdate\)/,
    "the detached cmd must be built by BuildSilentInstallerArguments",
  );
});

test("post-update Windows relaunch opens the dashboard while boot startup stays quiet", () => {
  const program = read("TokenTrackerWin", "Program.cs");
  assert.match(program, /UpdateChecker\.HasPostUpdateArgument\(args\)/);
  assert.match(program, /UpdateChecker\.ShouldOpenDashboardOnLaunch\(/);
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
  // Launch and timer ticks both go through Task.Run; the launch check only
  // asks first whether checks are switched on in Settings.
  assert.match(tray, /return _updateChecker\.CheckAsync\(silent: true\);\n\s*\}\);\n\s*_updateCheckTimer\.Tick/);
  assert.match(tray, /if \(!UpdateSettings\.IsEnabled\(\)\) return Task\.CompletedTask;\n\s*return _updateChecker\.CheckAsync\(silent: true\);/);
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
  // Never unattended: the launch-time check fetches on its own only for this
  // build's own channel, and installs nothing until the reader says so.
  assert.match(
    checker,
    /if \(silent && AutoUpdatePolicy\.IsEnabled\(\) && release\.Channel == _installed\.Channel && !release\.Channel\.IsCustom\)/,
  );
  // Never unverified: a custom release without checksums is refused even at
  // the last gate, where an old release of the built-in channels still passes.
  const verify = checker.slice(
    checker.indexOf("private async Task<string?> VerifySetupIntegrityAsync"),
    checker.indexOf("private static void DiscardDownload"),
  );
  assert.match(verify, /if \(_pendingChannel is \{ IsCustom: true \}\)[\s\S]*?IntegrityCheckFailed\?\.Invoke\(\);\s*return null;/);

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

// An update is read about before it is installed. The tray fetches a package
// in the background and leaves the restart to the reader, on the What's new
// page or from its menu; the next launch installs what an earlier run fetched,
// after hashing it again. Each rule lives on lines this pins.
test("a fetched update waits for the reader: nothing is installed until a restart is asked for", () => {
  const checker = read("TokenTrackerWin", "UpdateChecker.cs");
  // The unattended path goes as far as fetching and verifying.
  assert.match(
    checker,
    /if \(silent && AutoUpdatePolicy\.IsEnabled\(\) && release\.Channel == _installed\.Channel && !release\.Channel\.IsCustom\)\s*\{\s*_ = DownloadAsync\(\);\s*\}/,
  );
  // Fetching ends in a state that installs nothing by itself, with the
  // package's digest recorded beside it for the next launch.
  assert.match(checker, /UpdateStaging\.Write\(setupPath, LatestVersion \?\? "unknown", digest, _pendingChannel \?\? _installed\.Channel\);\s*_stagedSetupPath = setupPath;[\s\S]*?SetState\(UpdateState\.ReadyToInstall\);/);
  // The next launch trusts that record only after hashing the file again, and
  // never for a channel the reader has left.
  assert.match(checker, /if \(silent && await InstallStagedAsync\(\)\.ConfigureAwait\(false\)\)/);
  assert.match(checker, /if \(_channel\(_installed\) != _installed\.Channel\) return false;/);
  assert.match(checker, /if \(!UpdateIntegrity\.Matches\(staged\.Digest, actual\)\)[\s\S]*?UpdateStaging\.Discard\(staged\.Path\);/);

  const tray = read("TokenTrackerWin", "TrayApplicationContext.cs");
  // From the tray, a release of this build's channel leads to the notes; one
  // from another channel is the only thing installed straight from a menu.
  assert.match(
    tray,
    /case UpdateChecker\.UpdateState\.UpdateAvailable:\s*if \(_updateChecker\.PendingReleaseCrossesChannels\)\s*\{\s*if \(ConfirmCrossChannelInstall\(\)\)\s*_ = Task\.Run\(\(\) => _updateChecker\.DownloadAndInstallAsync\(\)\);\s*\}\s*else\s*\{\s*OpenWhatsNew\(\);/,
  );
  assert.match(tray, /case "downloadUpdate":\s*\/\/[\s\S]*?if \(_updateChecker\.State == UpdateChecker\.UpdateState\.UpdateAvailable\s*&& !_updateChecker\.PendingReleaseCrossesChannels\)\s*_ = Task\.Run\(\(\) => _updateChecker\.DownloadAsync\(\)\);/);
  assert.match(tray, /case "installUpdate":\s*\/\/[\s\S]*?if \(_updateChecker\.State == UpdateChecker\.UpdateState\.ReadyToInstall\)\s*_ = Task\.Run\(\(\) => _updateChecker\.InstallAsync\(\)\);/);
  // The page learns the state in words it can act on.
  assert.match(tray, /updateStage = _updateChecker\.State switch/);
  assert.match(tray, /updateProgress = _updateChecker\.ProgressPercent,/);

  // The tray reaches the page by one event name, spelled the same on both sides.
  const window = read("TokenTrackerWin", "DashboardWindow.cs");
  const bridge = read("dashboard", "src", "lib", "native-bridge.js");
  assert.match(window, /new CustomEvent\('native:openUpdates'\)/);
  assert.match(window, /NavigateWhenServerReady\("\/\?app=1&whatsnew=1"\)/);
  assert.match(bridge, /addEventListener\("native:openUpdates"/);
  const context = read("dashboard", "src", "contexts", "UpdatesContext.jsx");
  assert.match(context, /onNativeOpenUpdates\(\(\) => \{/);
  assert.match(context, /searchParams\.get\("whatsnew"\) === "1"/);
});
