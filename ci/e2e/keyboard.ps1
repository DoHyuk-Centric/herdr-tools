# Types keys into one program's window, for the end-to-end run on Windows.
#   keyboard.ps1 -ProcessId 1234 -Keys "hello{ENTER}"     (SendKeys syntax)
# The keys go to whatever window is in front, so the window is brought to the
# front first and the keys are sent only if it really is there. Exit codes:
# 0 sent, 3 the window could not be brought to the front, 4 no window.
param(
  [Parameter(Mandatory = $true)][int]$ProcessId,
  [Parameter(Mandatory = $true)][string]$Keys
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class HerdrE2EWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
}
"@

# ==================== Find: the program's window ====================

function Get-WindowOf($id) {
  $process = Get-Process -Id $id -ErrorAction SilentlyContinue
  if (-not $process -or $process.MainWindowHandle -eq [IntPtr]::Zero) { return [IntPtr]::Zero }
  return $process.MainWindowHandle
}

function Test-InFront($id) {
  $front = [uint32]0
  [void][HerdrE2EWindow]::GetWindowThreadProcessId([HerdrE2EWindow]::GetForegroundWindow(), [ref]$front)
  return $front -eq $id
}

# ==================== Front: bring the window there ====================

# Windows lets a program take the front only right after input: a tap of a key
# that does nothing (F15) counts as that input.
function Move-ToFront($window) {
  [HerdrE2EWindow]::ShowWindow($window, 9) | Out-Null
  [HerdrE2EWindow]::keybd_event(0x7E, 0, 0, [UIntPtr]::Zero)
  [HerdrE2EWindow]::keybd_event(0x7E, 0, 2, [UIntPtr]::Zero)
  [HerdrE2EWindow]::SetForegroundWindow($window) | Out-Null
}

$window = Get-WindowOf $ProcessId
if ($window -eq [IntPtr]::Zero) { exit 4 }
for ($try = 0; $try -lt 10 -and -not (Test-InFront $ProcessId); $try++) {
  Move-ToFront $window
  Start-Sleep -Milliseconds 200
}
if (-not (Test-InFront $ProcessId)) { exit 3 }

# ==================== Type: the keys ====================

[System.Windows.Forms.SendKeys]::SendWait($Keys)
# Only keys that went to the right window count.
if (-not (Test-InFront $ProcessId)) { exit 3 }
exit 0
