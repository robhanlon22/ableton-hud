param(
    [Parameter(Mandatory = $true)]
    [string]$WindowHandle,

    [Parameter(Mandatory = $true)]
    [string]$OutputPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Let PowerShell resolve System.Drawing and its runtime-specific dependencies.
# Only the Win32 calls for the window frame need compiled C#.
Add-Type -AssemblyName System.Drawing.Common
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class WindowCapture {
    public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(
        IntPtr hwnd,
        int dwAttribute,
        out RECT pvAttribute,
        int cbAttribute
    );

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    public static RECT GetBounds(IntPtr hwnd) {
        RECT rect;
        int hr = DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            out rect,
            Marshal.SizeOf<RECT>()
        );
        if (hr != 0 && !GetWindowRect(hwnd, out rect)) {
            throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        }
        return rect;
    }
}
"@

$parsedHandle = [Int64]::Parse($WindowHandle, [Globalization.CultureInfo]::InvariantCulture)
$windowPointer = [IntPtr]::new($parsedHandle)

$bounds = [WindowCapture]::GetBounds($windowPointer)
$width = $bounds.Right - $bounds.Left
$height = $bounds.Bottom - $bounds.Top
if ($width -le 0 -or $height -le 0) {
    throw "Window bounds are empty."
}

$bitmap = [System.Drawing.Bitmap]::new($width, $height)
try {
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bitmap.Size)
    } finally {
        $graphics.Dispose()
    }
    $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
    $bitmap.Dispose()
}
