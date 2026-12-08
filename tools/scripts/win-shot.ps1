# win-shot.ps1 - screenshot one window (or the whole screen) on Windows.
# Used when the original has no page: WeChat mini games run inside the WeChat client,
# so open the game and picture its window instead of scraping a URL.
#
# Usage:
#   powershell -NoProfile -File tools/scripts/win-shot.ps1 -List
#   powershell -NoProfile -File tools/scripts/win-shot.ps1 -Title "<game name>" -Out games/<id>/analysis/playtest/01-start.png
#   powershell -NoProfile -File tools/scripts/win-shot.ps1 -Process WeChatAppEx -Out <png> -DelayMs 800
#   powershell -NoProfile -File tools/scripts/win-shot.ps1 -FullScreen -Out <png>
#   -PrintWindow  capture without bringing the window to front (GPU windows may come out black)
#
# Notes:
#   - Picks the largest visible window whose title contains -Title and/or whose process matches -Process.
#   - Brings the window to the front first unless -PrintWindow is given.
#   - Needs an unlocked, logged-in desktop; it does not work over a headless session.
param(
    [string]$Title,
    [string]$Process,
    [string]$Out,
    [switch]$List,
    [switch]$FullScreen,
    [switch]$PrintWindow,
    [int]$DelayMs = 500
)

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public class WinShot {
    public struct RECT { public int Left, Top, Right, Bottom; }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")]
    public static extern int GetSystemMetrics(int index);
}
'@

[void][WinShot]::SetProcessDPIAware()

# Collect visible top-level windows that have a title and a real size.
$windows = New-Object System.Collections.ArrayList
$enum = [WinShot+EnumWindowsProc]{
    param($hWnd, $lParam)
    if ([WinShot]::IsWindowVisible($hWnd)) {
        $length = [WinShot]::GetWindowTextLength($hWnd)
        if ($length -gt 0) {
            $sb = New-Object System.Text.StringBuilder ($length + 2)
            [void][WinShot]::GetWindowText($hWnd, $sb, $sb.Capacity)
            $rect = New-Object WinShot+RECT
            [void][WinShot]::GetWindowRect($hWnd, [ref]$rect)
            $width = $rect.Right - $rect.Left
            $height = $rect.Bottom - $rect.Top
            if ($width -gt 0 -and $height -gt 0) {
                $processId = [uint32]0
                [void][WinShot]::GetWindowThreadProcessId($hWnd, [ref]$processId)
                $name = ''
                try { $name = (Get-Process -Id $processId -ErrorAction Stop).ProcessName } catch { }
                [void]$windows.Add([pscustomobject]@{
                    Handle  = $hWnd
                    Title   = $sb.ToString()
                    Process = $name
                    X = $rect.Left; Y = $rect.Top; W = $width; H = $height
                })
            }
        }
    }
    return $true
}
[void][WinShot]::EnumWindows($enum, [IntPtr]::Zero)

if ($List) {
    $windows | Sort-Object { $_.W * $_.H } -Descending |
        Select-Object Process, @{ n = 'Size'; e = { "$($_.W)x$($_.H)" } }, Title |
        Format-Table -AutoSize | Out-String -Width 200 | Write-Output
    exit 0
}

if (-not $FullScreen -and -not $Title -and -not $Process) {
    Write-Error 'Pass -Title or -Process to pick a window, or -FullScreen / -List.'
    exit 2
}

if ($FullScreen) {
    $x = [WinShot]::GetSystemMetrics(76)   # SM_XVIRTUALSCREEN
    $y = [WinShot]::GetSystemMetrics(77)   # SM_YVIRTUALSCREEN
    $w = [WinShot]::GetSystemMetrics(78)   # SM_CXVIRTUALSCREEN
    $h = [WinShot]::GetSystemMetrics(79)   # SM_CYVIRTUALSCREEN
    $label = 'whole screen'
} else {
    $candidates = @($windows | Where-Object {
        (-not $Title -or $_.Title -like "*$Title*") -and
        (-not $Process -or $_.Process -eq $Process)
    } | Sort-Object { $_.W * $_.H } -Descending)

    if (-not $candidates.Count) {
        Write-Error ("No window matched -Title ""$Title"" -Process ""$Process"". Run -List to see titles and process names.")
        exit 3
    }
    $win = $candidates[0]
    if ($candidates.Count -gt 1) {
        Write-Output ("Matched {0} windows, using the largest: {1} ({2})" -f $candidates.Count, $win.Title, $win.Process)
    }
    $x = $win.X; $y = $win.Y; $w = $win.W; $h = $win.H
    $label = "$($win.Title) [$($win.Process)]"

    [void][WinShot]::ShowWindow($win.Handle, 9)   # SW_RESTORE
    if (-not $PrintWindow) {
        [void][WinShot]::SetForegroundWindow($win.Handle)
        Start-Sleep -Milliseconds $DelayMs
    }
}

if (-not $Out) {
    Write-Error 'Pass -Out <path.png>.'
    exit 2
}
$outDir = Split-Path -Parent $Out
if ($outDir -and -not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
if ($PrintWindow) {
    $hdc = $g.GetHdc()
    $ok = [WinShot]::PrintWindow($win.Handle, $hdc, 2)
    $g.ReleaseHdc($hdc)
    if (-not $ok) { Write-Warning 'PrintWindow returned false; if the image is black, drop -PrintWindow.' }
} else {
    $g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size $w, $h))
}
$g.Dispose()
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ("{0} ({1}x{2}) {3}" -f $Out, $w, $h, $label)
