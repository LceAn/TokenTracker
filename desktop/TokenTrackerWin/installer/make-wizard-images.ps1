# make-wizard-images.ps1 -- draw the setup wizard's two pictures from the app
# icon. Run it from the installer\ directory after changing the icon or these
# colours, and commit what it writes next to the script:
#
#   powershell -ExecutionPolicy Bypass -File make-wizard-images.ps1
#
# Inno Setup shows the large one (164x314 at 100% scale) on the wizard's left
# and the small one (55x58) in its title bar. Both are PNG without alpha: the
# wizard scales them, and Inno expects the corner pixel to be opaque. The
# source is the web build's icon rather than the tray's .ico, which GDI+
# cannot unpack.
param(
    [string]$IconPath = "$(Split-Path -Parent $MyInvocation.MyCommand.Path)\..\..\dashboard\public\icon-512.png"
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$source = [System.Drawing.Image]::FromFile($IconPath)
try {
    # The large picture: the icon at the middle of a soft vertical gradient.
    $large = New-Object System.Drawing.Bitmap(164, 314)
    $graphics = [System.Drawing.Graphics]::FromImage($large)
    try {
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $rectangle = New-Object System.Drawing.Rectangle(0, 0, 164, 314)
        $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            $rectangle,
            [System.Drawing.Color]::FromArgb(255, 243, 246, 251),
            [System.Drawing.Color]::FromArgb(255, 226, 234, 245),
            [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
        try { $graphics.FillRectangle($brush, $rectangle) } finally { $brush.Dispose() }
        $graphics.DrawImage($source, 18, 93, 128, 128)
    } finally { $graphics.Dispose() }
    try { $large.Save((Join-Path $here 'wizard-community.png'), [System.Drawing.Imaging.ImageFormat]::Png) } finally { $large.Dispose() }

    # The small one: the icon alone on the wizard's background colour.
    $small = New-Object System.Drawing.Bitmap(55, 58)
    $graphics = [System.Drawing.Graphics]::FromImage($small)
    try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.Clear([System.Drawing.Color]::White)
        $graphics.DrawImage($source, 3, 5, 48, 48)
    } finally { $graphics.Dispose() }
    try { $small.Save((Join-Path $here 'wizard-community-small.png'), [System.Drawing.Imaging.ImageFormat]::Png) } finally { $small.Dispose() }
} finally { $source.Dispose() }

Write-Host "wrote wizard-community.png (164x314) and wizard-community-small.png (55x58) in $here"
