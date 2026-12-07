# sheet.ps1 — 把几张 Forma 四视图预览的同一个视图（ISO / 俯视 / 正视 / 侧视）拼成一张图，
# 省得一张一张翻。每个视图保持原始分辨率（预览图边长的一半）。
#
# 用法：powershell -File sheet.ps1 -Out sheet.png [-View iso|top|front|right] [-Columns 2] -Inputs "a.png;b.png"
# -Inputs 可以写通配符（记得加引号），多个用分号隔开

# -Inputs 可以写通配符（记得加引号），多个用分号隔开
param(
    [Parameter(Mandatory = $true)][string]$Out,
    [Parameter(Mandatory = $true)][string]$Inputs,
    [ValidateSet('iso', 'top', 'front', 'right')][string]$View = 'iso',
    [int]$Columns = 2,
    [int]$Cell = 0
)
$files = @($Inputs -split ';' | ForEach-Object { Get-ChildItem -Path $_.Trim() | ForEach-Object { $_.FullName } })
Add-Type -AssemblyName System.Drawing

$loaded = @()
foreach ($file in $files) {
    $loaded += ,@([System.Drawing.Bitmap]::FromFile((Resolve-Path $file)), [System.IO.Path]::GetFileNameWithoutExtension($file))
}
$size = $loaded[0][0].Width
if ($Cell -le 0) { $Cell = [int]($size / 2) }

# 四视图的排布：左上 Front、右上 Right、左下 Top、右下 Iso
$ox = switch ($View) { 'iso' { $size / 2 } 'top' { 0 } 'front' { 0 } 'right' { $size / 2 } }
$oy = switch ($View) { 'iso' { $size / 2 } 'top' { $size / 2 } 'front' { 0 } 'right' { 0 } }

$rows = [int][Math]::Ceiling($loaded.Count / $Columns)
$sheet = New-Object System.Drawing.Bitmap(($Cell * $Columns), ($Cell * $rows))
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::White)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$font = New-Object System.Drawing.Font('Consolas', 13)
for ($i = 0; $i -lt $loaded.Count; $i++) {
    $x = ($i % $Columns) * $Cell
    $y = [int][Math]::Floor($i / $Columns) * $Cell
    $src = New-Object System.Drawing.Rectangle($ox, $oy, ($size / 2), ($size / 2))
    $dst = New-Object System.Drawing.Rectangle($x, $y, $Cell, $Cell)
    $g.DrawImage($loaded[$i][0], $dst, $src, [System.Drawing.GraphicsUnit]::Pixel)
    $g.FillRectangle([System.Drawing.Brushes]::White, $x + 4, $y + 4, 150, 22)
    $g.DrawString($loaded[$i][1], $font, [System.Drawing.Brushes]::Black, ($x + 8), ($y + 5))
    $g.DrawRectangle([System.Drawing.Pens]::LightGray, $x, $y, $Cell, $y + $Cell)
}
$sheet.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $sheet.Dispose()
foreach ($entry in $loaded) { $entry[0].Dispose() }
"$Out ($($Cell * $Columns)x$($Cell * $rows))"
