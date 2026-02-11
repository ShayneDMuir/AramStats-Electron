# Unset the env var that forces Electron to run as plain Node.js
$env:ELECTRON_RUN_AS_NODE = $null
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

$proc = Start-Process -FilePath "C:\Users\shayn\AramStats-Electron\node_modules\electron\dist\electron.exe" -ArgumentList "C:\Users\shayn\AramStats-Electron" -NoNewWindow -PassThru -RedirectStandardError "C:\Users\shayn\AramStats-Electron\electron-err.log" -RedirectStandardOutput "C:\Users\shayn\AramStats-Electron\electron-out.log"
Start-Sleep -Seconds 8
if ($proc.HasExited) {
    Write-Host "Electron exited with code: $($proc.ExitCode)"
    Get-Content "C:\Users\shayn\AramStats-Electron\electron-out.log" -ErrorAction SilentlyContinue
    Write-Host "--- STDERR ---"
    Get-Content "C:\Users\shayn\AramStats-Electron\electron-err.log" -ErrorAction SilentlyContinue
} else {
    Write-Host "Electron is running (PID: $($proc.Id))"
}
