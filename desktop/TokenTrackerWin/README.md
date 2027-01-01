# DuneTally for Windows

[Download the latest release](https://github.com/LceAn/DuneTally/releases/latest) · [Desktop source](../README.md) · [Release guide](../../CONTRIBUTING.md)

DuneTally runs in the Windows system tray. Open the dashboard to inspect usage and cost, or use the tray menu to show a desktop widget. In **Settings**, choose which metric to show, what a tray click does, and when to notify you about quota resets.

## Desktop widgets

Select a quota view, usage summary, trend, heatmap, top models, active days, clock, calendar or focus timer. Choose a compact, standard, wide or square widget. The widget remembers its configuration. Closing it hides the widget while the tray app keeps running. Use the tray menu to show it again.

## How the app runs

A .NET 8 host opens the local dashboard in WebView2. It starts a private Node process on an available IPv4 loopback port, which avoids conflicts with Windows Delivery Optimization on port 7680. A Windows Job Object closes the child process when the host exits. Keep the packaged `EmbeddedServer` directory next to `DuneTally.exe`.

## Development

Use Windows 10 or 11 with WebView2, the .NET 8 SDK, Node.js 24 and PowerShell 7. Run these commands from the repository root.

```powershell
Set-Location desktop
npm ci
npm --prefix dashboard ci
$env:TOKENTRACKER_BUILD_PET = '1'
$env:VITE_APP_VERSION = (Get-Content FORK_VERSION -Raw).Trim()
npm run dashboard:build
dotnet build TokenTrackerWin -c Debug
dotnet test TokenTrackerWin.Tests -c Release
```

The dashboard build includes `pet.html` and `quota.html`. To launch a development build using system Node, quit the running tray app first and continue in the same PowerShell session.

```powershell
$env:TOKENTRACKER_NODE = (Get-Command node).Source
$env:TOKENTRACKER_ENTRY = (Resolve-Path ./bin/tracker.js).Path
./TokenTrackerWin/bin/Debug/net8.0-windows10.0.19041.0/DuneTally.exe
```

## Artwork

The [app icon](../dashboard/public/brand-mark.svg) and [tray glyph](../dashboard/public/brand-tray.svg) share a sunset and a dune. From `desktop/dashboard`, run `npx playwright install chromium` once or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a local Chromium executable. Then run `node scripts/render-brand.mjs`. This updates the app icons, tray variants, web graphics and both installer images together.

## Packaging and upgrades

With Inno Setup 6 installed, run the following command in `desktop` from a clean commit.

```powershell
pwsh -File ./TokenTrackerWin/scripts/build-fork-release.ps1
```

Find the installer, portable archive, updater packages and SHA256SUMS under `TokenTrackerWin/installer/Output/<version>/`. With 3.0.0 and later, install `DuneTally-Setup.exe` or extract `DuneTally-win-x64.zip`. The installer keeps the existing per-user installation identity. An upgrade from 2.x can include the old executable name so an earlier updater can relaunch the app. The first switch to 3.0 requires an app restart. Later releases with a matching host can deliver the dashboard separately.
