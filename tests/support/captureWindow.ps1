param([long]$WindowHandle,[uint32]$ExpectedProcessId,[string]$OutputFile)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class MiloCapture {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window,out Rect rect);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window,IntPtr dc,uint flags);
}
'@
[void][MiloCapture]::SetProcessDPIAware()
$captureHandle=[IntPtr]::new($WindowHandle)
[uint32]$captureProcess=0
[void][MiloCapture]::GetWindowThreadProcessId($captureHandle,[ref]$captureProcess)
if($captureProcess -ne $ExpectedProcessId){throw "Capture window PID $captureProcess does not match owned application PID $ExpectedProcessId."}
$captureRect=New-Object MiloCapture+Rect
[void][MiloCapture]::GetClientRect($captureHandle,[ref]$captureRect)
$captureArea=[System.Drawing.Rectangle]::new(0,0,$captureRect.Right,$captureRect.Bottom)
if($captureArea.Width -lt 100 -or $captureArea.Height -lt 100){throw 'Test window has no visible capture area.'}
$captureBitmap=[System.Drawing.Bitmap]::new($captureArea.Width,$captureArea.Height)
$captureGraphics=[System.Drawing.Graphics]::FromImage($captureBitmap)
try {$captureDc=$captureGraphics.GetHdc();try {if(-not [MiloCapture]::PrintWindow($captureHandle,$captureDc,3)){throw 'Owned-window PrintWindow capture failed.'}} finally {$captureGraphics.ReleaseHdc($captureDc)};$captureBitmap.Save($OutputFile,[System.Drawing.Imaging.ImageFormat]::Png)} finally {$captureGraphics.Dispose();$captureBitmap.Dispose()}
