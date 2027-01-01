# build-fork-release.ps1  --  build the community fork's Windows release.
#
#   powershell -ExecutionPolicy Bypass -File TokenTrackerWin\scripts\build-fork-release.ps1
#   ... -SkipTests     # skip the test suites, when they were already run on this commit
#   ... -PreviousRuntimeManifest <path>  # target a verified earlier portable build
#
# Mirrors .github/workflows/release-windows.yml, on the machine instead of CI,
# and adds the fork's identity. The fork numbers its own releases: the version
# is FORK_VERSION in the package root ("2.0.0"), independent of the upstream
# version in package.json. The upstream version goes to the installer's page about this
# edition, so a build can be traced to the upstream code it carries.
#
# Output, in TokenTrackerWin\installer\Output\<fork version>\:
#   DuneTally-Setup.exe       the per-user installer
#   TokenTracker-Setup.exe    the identical 2.x update alias
#   DuneTally-win-x64.zip  the same build as a portable zip
#   TokenTracker-Dashboard-<host>.zip  UI-only update
#   TokenTracker-Update-<runtime>.exe  installer without reusable runtimes
#   SHA256SUMS                sha256sum-format checksums of all files
# The names are the ones UpdateReleaseClient looks for in a release.
#
# The script only builds. Publishing (tag + GitHub release) is a separate step.
# It refuses to run on a working tree with uncommitted changes, because the
# commit hash is embedded in the build and names the source it came from.

param(
    [switch]$SkipTests,
    [string]$PreviousRuntimeManifest
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$WinProjDir = Split-Path -Parent $ScriptDir
$RepoRoot   = Split-Path -Parent $WinProjDir
$ForkRepo   = 'LceAn/DuneTally'
if ($PreviousRuntimeManifest) {
    $PreviousRuntimeManifest = (Resolve-Path -LiteralPath $PreviousRuntimeManifest).Path
}

function Step([string]$Label) {
    Write-Host ''
    Write-Host "==> $Label" -ForegroundColor Cyan
}

function Run([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

# A zip whose entry names use forward slashes, unlike Compress-Archive in
# Windows PowerShell 5.1, so every unzipper sees the folder structure.
function New-Zip([string]$SourceDir, [string]$ZipPath) {
    if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $resolved = (Resolve-Path -LiteralPath $SourceDir).Path.TrimEnd('\')
    $prefixLength = $resolved.Length + 1
    $zip = [System.IO.Compression.ZipFile]::Open($ZipPath, 'Create')
    try {
        foreach ($file in [System.IO.Directory]::EnumerateFiles($resolved, '*', 'AllDirectories')) {
            $entryName = $file.Substring($prefixLength).Replace('\', '/')
            [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip, $file, $entryName, [System.IO.Compression.CompressionLevel]::Optimal)
        }
    } finally {
        $zip.Dispose()
    }
}

Push-Location $RepoRoot
$savedEnvironment = @{}
$liteDir = $null
try {
    # ── identity ──────────────────────────────────────────────────────
    Step 'Version'
    $upstreamVersion = (Get-Content package.json -Raw | ConvertFrom-Json).version
    if ($upstreamVersion -notmatch '^\d+\.\d+\.\d+$') { throw "package.json has no stable x.y.z version: $upstreamVersion" }
    if (-not (Test-Path FORK_VERSION)) { throw 'FORK_VERSION is missing from desktop/ (the npm package root).' }
    $forkVersion = (Get-Content FORK_VERSION -Raw).Trim()
    if ($forkVersion -notmatch '^\d+\.\d+\.\d+$') { throw "FORK_VERSION must be a stable x.y.z such as 2.0.1, found '$forkVersion'." }
    # The updater compares plain "x.y.z" numbers, and so does the installer, so
    # the first own-numbered release has to sort above the fork's earlier
    # "1.5.29-fork.1" line on its own.
    if ([version]$forkVersion -le [version]'1.999.999') {
        throw "FORK_VERSION must be at least 2.0.0: releases below that cannot be told from the fork's earlier '$upstreamVersion-fork.N' line. Found '$forkVersion'."
    }
    $outDir = Join-Path $WinProjDir "installer\Output\$forkVersion"

    $sourceSha = & git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'git rev-parse HEAD failed.' }
    $dirty = & git status --porcelain
    if ($LASTEXITCODE -ne 0) { throw 'git status failed.' }
    if ($dirty) {
        throw "Working tree has uncommitted changes, so the build could not be traced to one commit. Commit or stash them first:`n$($dirty -join "`n")"
    }
    Write-Host "Fork version    : $forkVersion"
    Write-Host "Upstream version: $upstreamVersion (the code this build carries)"
    Write-Host "Source commit   : $sourceSha"

    # ── tests ─────────────────────────────────────────────────────────
    if (-not $SkipTests) {
        Step 'Validators'
        foreach ($validator in 'validate:versions', 'validate:copy', 'validate:locale', 'validate:ui-hardcode', 'validate:guardrails') {
            Run npm @('run', '-s', $validator)
        }
        # The release notes are generated from CHANGELOG.md and shipped inside
        # the dashboard, so the file has to be in order, and the version being
        # built has to be a dated section of it by now.
        Run node @('scripts/ops/changelog.cjs', 'check')
        Run node @('scripts/ops/changelog.cjs', 'released', $forkVersion)
        Step 'Windows app unit tests'
        Run dotnet @('test', 'TokenTrackerWin.Tests/TokenTrackerWin.Tests.csproj', '-nologo', '-v', 'q')
        Step 'Dashboard tests'
        Run npm @('--prefix', 'dashboard', 'run', '-s', 'test')
    }

    # ── dashboard ─────────────────────────────────────────────────────
    Step "Dashboard ($forkVersion)"
    $savedEnvironment['TOKENTRACKER_BUILD_PET'] = $env:TOKENTRACKER_BUILD_PET
    $savedEnvironment['VITE_APP_VERSION'] = $env:VITE_APP_VERSION
    $savedEnvironment['VITE_RELEASE_REPO'] = $env:VITE_RELEASE_REPO
    # The pet and quota pages ship only in the desktop apps' builds.
    $env:TOKENTRACKER_BUILD_PET = '1'
    # Shown as the version everywhere, and what the browser-mode update check compares.
    $env:VITE_APP_VERSION = $forkVersion
    # Where the browser-mode "check for updates" looks for releases.
    $env:VITE_RELEASE_REPO = $ForkRepo
    Run npm @('run', '-s', 'dashboard:build')

    $bundles = Get-ChildItem dashboard/dist/assets -Filter *.js -File | Select-Object -ExpandProperty FullName
    if (-not (Select-String -Path $bundles -SimpleMatch -Pattern $forkVersion -List)) {
        throw "The dashboard bundle does not carry the version '$forkVersion'."
    }
    # The browser-mode release check builds its request URL from the repository
    # named at build time, so read the repository from the very file that makes
    # that request (looking for the name anywhere would be satisfied by its
    # mere mention in the UI copy). It asks for the latest ten releases.
    $updateChunk = Get-ChildItem dashboard/dist/assets -Filter *.js -File | Where-Object {
        [System.IO.File]::ReadAllText($_.FullName) -match 'api\.github\.com/repos/.{0,40}?/releases\?per_page='
    } | Select-Object -First 1
    if (-not $updateChunk) { throw 'The dashboard bundle has no browser-mode release check to verify.' }
    if (-not ([System.IO.File]::ReadAllText($updateChunk.FullName)).Contains('"' + $ForkRepo + '"')) {
        throw "The browser-mode release check in $($updateChunk.Name) does not look in '$ForkRepo'."
    }
    Write-Host "Browser-mode release check follows: $ForkRepo"

    # ── bundled Node runtime + CLI ────────────────────────────────────
    Step 'Embedded server (Node runtime + CLI + dashboard)'
    & (Join-Path $ScriptDir 'bundle-node.ps1')

    # ── self-contained app ────────────────────────────────────────────
    Step 'Publish (self-contained win-x64)'
    if (Test-Path TokenTrackerWin/publish) { Remove-Item -Recurse -Force TokenTrackerWin/publish }
    Run dotnet @('publish', 'TokenTrackerWin/TokenTrackerWin.csproj', '-c', 'Release', '-r', 'win-x64',
        '--self-contained', 'true', '-o', 'TokenTrackerWin/publish', '-nologo', '-v', 'q')
    # dotnet publish does not include EmbeddedServer (it lives outside the
    # .csproj); the app resolves it from next to its exe.
    Copy-Item TokenTrackerWin/EmbeddedServer TokenTrackerWin/publish/EmbeddedServer -Recurse -Force

    Step 'Package verification'
    Run node @('scripts/verify-windows-package.cjs', 'TokenTrackerWin/publish', (Join-Path $env:TEMP "tokentracker-win-package-$forkVersion.json"))
    # The app reads its version and its update channel off this assembly, so
    # check both on the file that ships: the informational version, and the
    # marker that makes the running app a fork build (its strings sit in the
    # assembly's attribute blob as UTF-8).
    $assemblyPath = Join-Path $RepoRoot 'TokenTrackerWin\publish\DuneTally.dll'
    $productVersion = (Get-Item $assemblyPath).VersionInfo.ProductVersion
    if ($productVersion -notmatch ('^' + [regex]::Escape($forkVersion) + '(\+.*)?$')) {
        throw "The published app reports '$productVersion', expected '$forkVersion' or '$forkVersion+<commit>'."
    }
    $assemblyText = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($assemblyPath))
    if (-not $assemblyText.Contains('TokenTrackerUpdateChannel')) {
        throw 'The published app does not carry the fork build marker (TokenTrackerUpdateChannel); it would behave as an official build.'
    }
    Write-Host "App version resource: $productVersion (marked as a fork build)"

    # ── release assets ────────────────────────────────────────────────
    Step 'Portable zip'
    if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    Step 'Update compatibility and dashboard package'
    $liteName = 'lite-' + [Guid]::NewGuid().ToString('N')
    $liteDir = Join-Path $WinProjDir "installer\Output\$liteName"
    New-Item -ItemType Directory -Path $liteDir | Out-Null
    $packageArgs = @('TokenTrackerWin/publish', $liteDir)
    if ($PreviousRuntimeManifest) { $packageArgs += $PreviousRuntimeManifest }
    $keys = & node (Join-Path $ScriptDir 'update-packages.cjs') @packageArgs
    if ($LASTEXITCODE -ne 0) { throw 'Failed to prepare the update packages.' }
    $keys = $keys | ConvertFrom-Json
    if ($keys.runtimeKey -notmatch '^[0-9a-f]{64}$' -or $keys.hostKey -notmatch '^[0-9a-f]{64}$' -or
        $keys.updateRuntimeKey -notmatch '^[0-9a-f]{64}$') {
        throw 'Invalid Windows update compatibility key.'
    }
    Write-Host "Update source runtime: $($keys.updateRuntimeKey)"
    Write-Host "Installed runtime    : $($keys.runtimeKey)"
    New-Zip 'TokenTrackerWin/publish/EmbeddedServer/tokentracker/dashboard/dist' (Join-Path $outDir "TokenTracker-Dashboard-$($keys.hostKey).zip")

    $zipPath = Join-Path $outDir 'DuneTally-win-x64.zip'
    New-Zip 'TokenTrackerWin/publish' $zipPath

    Step 'Installer (Inno Setup)'
    $iscc = @(
        $(if ($env:INNO_SETUP_DIR) { Join-Path $env:INNO_SETUP_DIR 'ISCC.exe' }),
        (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
        (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe')
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
    if (-not $iscc) { throw 'ISCC.exe (Inno Setup 6) was not found. Install Inno Setup or set INNO_SETUP_DIR.' }
    Push-Location $WinProjDir
    try {
        # Windows shows this version for the installation, and it names the
        # installer. The upstream version goes to the installer's page about
        # this edition, which says what it is built on.
        Run $iscc @("/DMyAppVersion=$forkVersion", "/DMyAppUpstreamVersion=v$upstreamVersion",
            "/DPayloadDir=$WinProjDir\publish", 'installer\TokenTracker.iss')
        Step 'Small installer (reuse the verified runtime)'
        Run $iscc @("/DMyAppVersion=$forkVersion", "/DMyAppUpstreamVersion=v$upstreamVersion",
            "/DRuntimeKey=$($keys.updateRuntimeKey)", "/DPayloadDir=$liteDir", "/O$outDir", 'installer\TokenTracker.iss')
        if (-not (Test-Path -LiteralPath (Join-Path $outDir "TokenTracker-Update-$($keys.updateRuntimeKey).exe"))) {
            throw 'The small installer was not produced.'
        }
    } finally {
        Pop-Location
    }
    $setupBuilt = Join-Path $WinProjDir "installer\Output\DuneTally-Setup-v$forkVersion.exe"
    if (-not (Test-Path $setupBuilt)) { throw "The installer was not produced at $setupBuilt." }
    $setupPath = Join-Path $outDir 'DuneTally-Setup.exe'
    Copy-Item $setupBuilt $setupPath -Force
    # Previous Windows clients require this exact entry in SHA256SUMS.
    $legacySetup = Join-Path $outDir 'TokenTracker-Setup.exe'
    Copy-Item $setupPath $legacySetup -Force
    if ((Get-FileHash -LiteralPath $setupPath).Hash -ne (Get-FileHash -LiteralPath $legacySetup).Hash) {
        throw 'The update alias does not match the branded installer.'
    }

    Step 'Checksums'
    $sums = Get-ChildItem $outDir -File | Where-Object { $_.Name -ne 'SHA256SUMS' } | Sort-Object Name | ForEach-Object {
        $hash = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $($_.Name)"
    }
    [System.IO.File]::WriteAllText((Join-Path $outDir 'SHA256SUMS'), (($sums -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))

    # ── summary ───────────────────────────────────────────────────────
    Step "Built $forkVersion"
    Write-Host "Release tag: v$forkVersion"
    Write-Host "Upstream version carried: $upstreamVersion"
    Write-Host "Assets in  : $outDir"
    Get-ChildItem $outDir -File | Sort-Object Name | ForEach-Object {
        Write-Host ("  {0,-28} {1,8:N1} MB" -f $_.Name, ($_.Length / 1MB))
    }
} finally {
    if ($liteDir -and (Test-Path -LiteralPath $liteDir)) {
        $parent = (Resolve-Path -LiteralPath (Join-Path $WinProjDir 'installer\Output')).Path
        $resolved = (Resolve-Path -LiteralPath $liteDir).Path
        if ((Split-Path -Parent $resolved) -eq $parent -and (Split-Path -Leaf $resolved) -match '^lite-[0-9a-f]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
    foreach ($name in $savedEnvironment.Keys) {
        Set-Item -Path "Env:$name" -Value $savedEnvironment[$name]
    }
    Pop-Location
}
