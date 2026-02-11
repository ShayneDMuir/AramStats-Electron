# Unset the env var that forces Electron to run as plain Node.js
$env:ELECTRON_RUN_AS_NODE = $null
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

$root = $PSScriptRoot
$proc = Start-Process -FilePath "$root\node_modules\electron\dist\electron.exe" -ArgumentList "$root" -NoNewWindow -PassThru -RedirectStandardError "$root\electron-err.log" -RedirectStandardOutput "$root\electron-out.log"
Start-Sleep -Seconds 8
if ($proc.HasExited) {
    Write-Host "Electron exited with code: $($proc.ExitCode)"
    Get-Content "$root\electron-out.log" -ErrorAction SilentlyContinue
    Write-Host "--- STDERR ---"
    Get-Content "$root\electron-err.log" -ErrorAction SilentlyContinue
} else {
    Write-Host "Electron is running (PID: $($proc.Id))"
}
