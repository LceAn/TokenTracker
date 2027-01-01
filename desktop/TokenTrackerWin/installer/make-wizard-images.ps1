# Compatibility entry point for the shared DuneTally icon and wizard artwork.
# Install desktop/dashboard dependencies and Playwright Chromium before running it.
$ErrorActionPreference = 'Stop'
$renderer = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\dashboard\scripts\render-brand.mjs')
& node $renderer.Path
if ($LASTEXITCODE -ne 0) { throw "DuneTally artwork generation failed ($LASTEXITCODE)." }
