# Sizes a process's main window so its visible frame is exactly -Width by -Height at -X, -Y,
# keeps it on top of everything, and prints that frame as JSON. desktop.mjs records that
# rectangle off the screen, so anything covering it would end up in the video.
param(
    [Parameter(Mandatory)][int]$ProcessId,
    [int]$X = 80,
    [int]$Y = 80,
    [int]$Width = 1920,
    [int]$Height = 1080,
    [int]$TimeoutSeconds = 60
)

Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Win {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int command);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out RECT rect, int size);
}
'@

# Physical pixels, the ones ddagrab records, on a display scaled above 100%.
[void][Win]::SetProcessDpiAwarenessContext([IntPtr]-4)

$hwnd = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while ($hwnd -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline) {
    $hwnd = (Get-Process -Id $ProcessId -ErrorAction Stop).MainWindowHandle
    if ($hwnd -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 200 }
}
if ($hwnd -eq [IntPtr]::Zero) { throw "Process $ProcessId showed no window in $TimeoutSeconds s" }

$topmost = [IntPtr]-1
$showWindow = 0x0040
$extendedFrameBounds = 9

# A window the app remembers as maximized ignores SetWindowPos.
[void][Win]::ShowWindow($hwnd, 9)
[void][Win]::SetWindowPos($hwnd, $topmost, $X, $Y, $Width, $Height, $showWindow)

# The outer rectangle includes the invisible resize border; grow the window by it.
$outer = New-Object Win+RECT
$frame = New-Object Win+RECT
[void][Win]::GetWindowRect($hwnd, [ref]$outer)
[void][Win]::DwmGetWindowAttribute($hwnd, $extendedFrameBounds, [ref]$frame, 16)
$left = $frame.Left - $outer.Left
$top = $frame.Top - $outer.Top
$right = $outer.Right - $frame.Right
$bottom = $outer.Bottom - $frame.Bottom
[void][Win]::SetWindowPos($hwnd, $topmost, $X - $left, $Y - $top, $Width + $left + $right, $Height + $top + $bottom, $showWindow)
[void][Win]::SetForegroundWindow($hwnd)

Start-Sleep -Milliseconds 300
[void][Win]::DwmGetWindowAttribute($hwnd, $extendedFrameBounds, [ref]$frame, 16)
@{
    x = $frame.Left
    y = $frame.Top
    width = $frame.Right - $frame.Left
    height = $frame.Bottom - $frame.Top
} | ConvertTo-Json -Compress
