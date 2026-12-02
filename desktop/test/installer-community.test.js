"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// The community edition's setup wizard. It shares the official installer's
// identity so the two replace each other in place, and it adds what the
// official one lacks: it says what this edition is, tells the reader what it
// found installed, and asks a running app to quit instead of killing it. The
// silent path the app's own updater takes must stay exactly as silent as before.
//   node --test test/installer-community.test.js

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", "TokenTrackerWin", ...parts), "utf8");
const iss = read("installer", "TokenTracker.iss");

test("the installer keeps the identity it shares with the official release", () => {
  // The AppId is the whole in-place-replace mechanism; a different one would
  // make a second entry in Apps & features.
  assert.match(iss, /^AppId=\{\{8F2A6C71-4E9D-4B7A-9C3E-1D5F0A2B6E84\}$/m);
  assert.match(iss, /^PrivilegesRequired=lowest$/m);
  assert.match(iss, /^DefaultDirName=\{localappdata\}\\Programs\\\{#MyAppName\}$/m);
});

test("the wizard names the community edition and shows a welcome page", () => {
  assert.match(iss, /^DisableWelcomePage=no$/m);
  assert.match(iss, /^UninstallDisplayName=\{#MyAppName\} Community Edition$/m);
  assert.match(iss, /^AppPublisher=TokenTracker Community Edition \(LceAn\)$/m);
  // A language is asked for only when the system's is none of the three.
  assert.match(iss, /^ShowLanguageDialog=auto$/m);
  assert.match(iss, /^WizardImageFile=wizard-community\.png$/m);
  assert.match(iss, /^WizardSmallImageFile=wizard-community-small\.png$/m);
  for (const file of ["wizard-community.png", "wizard-community-small.png", "make-wizard-images.ps1"]) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", "TokenTrackerWin", "installer", file)), `${file} must be committed`);
  }
});

test("the three languages carry the same messages", () => {
  const languages = ["english", "chinesesimplified", "chinesetraditional"];
  const keys = (language) => new Set(
    [...iss.matchAll(new RegExp(`^${language}\\.(\\w+)=(.*)$`, "gm"))].map((match) => match[1]),
  );
  for (const language of languages.slice(1)) {
    assert.deepEqual([...keys(language)].sort(), [...keys(languages[0])].sort(), `${language} is missing or adding a message`);
  }
  const required = [
    "WelcomeLabel1", "CommunityCaption", "IntroWhat", "IntroCloud", "IntroBased", "IntroLink",
    "FoundCommunity", "UpgradeAction", "RepairAction", "DowngradeAction", "FoundOfficial", "DataKept",
    "RunningCaption", "RunningDescription", "RunningText", "StillRunning",
  ];
  for (const key of required) assert.ok(keys("english").has(key), `${key} is not defined`);
});

test("the wizard tells what is installed, by version, and only a fork build is asked to quit", () => {
  assert.match(iss, /UninstallKey = 'Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\\{8F2A6C71-4E9D-4B7A-9C3E-1D5F0A2B6E84\}_is1'/);
  // The fork numbers itself from 2.0.0; the official release is on 1.x.
  assert.match(iss, /FirstCommunityVersion = '2\.0\.0';/);
  // The first build whose tray leaves on request.
  assert.match(iss, /FirstQuitAwareVersion = '2\.1\.1';/);
  assert.match(iss, /TrayMutex = 'TokenTracker\.Windows\.Tray\.SingleInstance';/);
  assert.match(iss, /ShellExec\('open', Exe, '--quit', InstalledDir, SW_HIDE, ewNoWait, ErrorCode\)/);
  // A version before that, or the official release, is not asked.
  assert.match(iss, /if not \(IsCommunityVersion\(InstalledVersion\) and\s*\n\s*\(CompareVersions\(InstalledVersion, FirstQuitAwareVersion\) >= 0\)\) then\s*\n\s*Exit;/);
  // The reader is told before anything is ended by force.
  assert.match(iss, /SuppressibleMsgBox\(CustomMessage\('StillRunning'\), mbConfirmation,\s*MB_OKCANCEL, IDOK\) = IDOK/);
  for (const language of ["english", "chinesesimplified", "chinesetraditional"]) {
    assert.match(iss, new RegExp(`^${language}\\.FoundOfficial=.*%1.*$`, "m"), `${language}: the official-release message names the version found`);
    assert.match(iss, new RegExp(`^${language}\\.DowngradeAction=.*%1.*$`, "m"), `${language}: the downgrade message names the version to be installed`);
  }
});

test("the running-app page comes after the ready page and is skipped when nothing runs", () => {
  assert.match(iss, /RunningPage := CreateCustomPage\(wpReady,/);
  assert.match(iss, /Result := \(PageID = RunningPage\.ID\) and not IsTrayRunning\(\);/);
  // Only a closed app or a first install gets the app launched afterwards.
  assert.match(iss, /WizardForm\.RunList\.Checked\[0\] := WasRunning or \(InstalledVersion = ''\);/);
  assert.match(iss, /Flags: nowait postinstall skipifsilent unchecked/);
});

test("the silent path the updater takes is untouched", () => {
  assert.match(iss, /^\s*CloseApplications=force\s*$/m);
  assert.match(iss, /^\s*RestartApplications=no\s*$/m);
  assert.doesNotMatch(iss, /^\s*ForceCloseApplications\s*=/m);
});

test("the tray answers --quit over its single-instance pipe", () => {
  const program = read("Program.cs");
  assert.match(program, /string\.Equals\(a, SingleInstance\.QuitArgument, StringComparison\.OrdinalIgnoreCase\)/);
  assert.match(program, /if \(quitRequested\) return;/);
  const single = read("SingleInstance.cs");
  assert.match(single, /public const string QuitArgument = "--quit";/);
  assert.match(single, /public const string QuitMessage = "quit";/);
});

test("the build hands the installer the version it is built on", () => {
  const build = read("scripts", "build-fork-release.ps1");
  assert.match(build, /"\/DMyAppUpstreamVersion=v\$upstreamVersion"/);
});
