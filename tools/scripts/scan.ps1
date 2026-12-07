# scan.ps1 — print the runs of "track-coloured" pixels along a row or a column of an image.
# Used to measure the reference screenshot: where the yellow track bands start and end.
param(
    [Parameter(Mandatory = $true)][string]$In,
    [int]$X = 0, [int]$Y = 0,
    [ValidateSet('row', 'col')][string]$Dir = 'row',
    [int]$From = 0, [int]$To = -1
)
Add-Type -AssemblyName System.Drawing
$bmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $In))
if ($To -lt 0) { $To = if ($Dir -eq 'row') { $bmp.Width - 1 } else { $bmp.Height - 1 } }
$isTrack = {
    param($c)
    # pale yellow track: red and green high, blue noticeably lower
    ($c.R -gt 190 -and $c.G -gt 180 -and $c.B -lt 175 -and ($c.R - $c.B) -gt 45)
}
$runs = @(); $start = -1
for ($i = $From; $i -le $To; $i++) {
    $c = if ($Dir -eq 'row') { $bmp.GetPixel($i, $Y) } else { $bmp.GetPixel($X, $i) }
    $hit = & $isTrack $c
    if ($hit -and $start -lt 0) { $start = $i }
    if (-not $hit -and $start -ge 0) { $runs += , @($start, ($i - 1)); $start = -1 }
}
if ($start -ge 0) { $runs += , @($start, $To) }
"{0} {1}={2}  runs (start,end,width):" -f $Dir, ($(if ($Dir -eq 'row') { 'y' } else { 'x' })), $(if ($Dir -eq 'row') { $Y } else { $X })
foreach ($r in $runs) { "  {0}..{1}  w={2}" -f $r[0], $r[1], ($r[1] - $r[0] + 1) }
$bmp.Dispose()
