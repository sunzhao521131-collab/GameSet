# win-click.ps1 - click inside one window on Windows (by title / process match).
# Companion to win-shot.ps1: same window matching logic, used to drive WeChat mini
# games during hands-on analysis (click skill cards, buttons, then screenshot).
#
# Usage:
#   powershell -NoProfile -File tools/scripts/win-click.ps1 -Title "一步两步" -X 290 -Y 545
#   powershell -NoProfile -File tools/scripts/win-click.ps1 -List            # list windows
#   -Double  double click; -DelayMs  wait before clicking (window settle)
#
# Notes:
#   - Coordinates are window-relative pixels (same coordinate system win-shot.ps1 captures).
#   - Brings the window to the front first; needs an unlocked, logged-in desktop.
param(
    [string]$Title,
    [string]$Process,
    [int]$X,
    [int]$Y,
    [switch]$List,
    [switch]$Double,
    [int]$DelayMs = 400
)

Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public class WinClick {
    public struct RECT { public int Left, Top, Right, Bottom; }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")]
    public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();
}
'@

[void][WinClick]::SetProcessDPIAware()

$windows = New-Object System.Collections.ArrayList
$enum = [WinClick+EnumWindowsProc]{
    param($hWnd, $lParam)
    if ([WinClick]::IsWindowVisible($hWnd)) {
        $sb = New-Object System.Text.StringBuilder 512
        [void][WinClick]::GetWindowText($hWnd, $sb, $sb.Capacity)
        if ($sb.Length -gt 0) {
            $rect = New-Object WinClick+RECT
            [void][WinClick]::GetWindowRect($hWnd, [ref]$rect)
            $width = $rect.Right - $rect.Left
            $height = $rect.Bottom - $rect.Top
            if ($width -gt 0 -and $height -gt 0) {
                $processId = [uint32]0
                [void][WinClick]::GetWindowThreadProcessId($hWnd, [ref]$processId)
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
[void][WinClick]::EnumWindows($enum, [IntPtr]::Zero)

if ($List) {
    $windows | Sort-Object { $_.W * $_.H } -Descending |
        Select-Object Process, @{ n = 'Size'; e = { "$($_.W)x$($_.H)" } }, Title |
        Format-Table -AutoSize | Out-String -Width 200 | Write-Output
    exit 0
}

if (-not $Title -and -not $Process) {
    Write-Error 'Pass -Title or -Process to pick a window, plus -X and -Y (window-relative).'
    exit 2
}

$candidates = @($windows | Where-Object {
    (-not $Title -or $_.Title -like "*$Title*") -and
    (-not $Process -or $_.Process -eq $Process)
} | Sort-Object { $_.W * $_.H } -Descending)

if (-not $candidates.Count) {
    Write-Error ("No window matched -Title ""$Title"" -Process ""$Process"". Run -List to see titles.")
    exit 3
}
$win = $candidates[0]

[void][WinClick]::ShowWindow($win.Handle, 9)   # SW_RESTORE
[void][WinClick]::SetForegroundWindow($win.Handle)
Start-Sleep -Milliseconds $DelayMs

$screenX = $win.X + $X
$screenY = $win.Y + $Y
[void][WinClick]::SetCursorPos($screenX, $screenY)
Start-Sleep -Milliseconds 80

[WinClick]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)   # LEFTDOWN
[WinClick]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)   # LEFTUP
if ($Double) {
    Start-Sleep -Milliseconds 90
    [WinClick]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
    [WinClick]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
}

Write-Output ("clicked {0},{1} in ""{2}"" [{3}] (screen {4},{5})" -f $X, $Y, $win.Title, $win.Process, $screenX, $screenY)
