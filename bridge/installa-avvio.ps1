# Guardian sempre acceso su questo PC: bridge + cervello partono da soli a ogni accesso a Windows.
# Da lanciare UNA volta, dal proprio utente (non serve amministratore):
#   powershell -ExecutionPolicy Bypass -File bridge\installa-avvio.ps1
# Per toglierlo: Unregister-ScheduledTask -TaskName "Guardian bridge" -Confirm:$false
$bat = Join-Path $PSScriptRoot "avvia-bridge.bat"
if (-not (Test-Path $bat)) { throw "Non trovo $bat" }
if (-not (Test-Path (Join-Path $PSScriptRoot ".env"))) { Write-Warning "Manca bridge\.env: prima registra il PC (vedi docs/guardian-setup.md)." }

# avvia-bridge.bat riparte già da solo dopo 10 s se bridge o cervello si fermano; qui serve solo farlo partire all'accesso.
$azione = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c start `"Guardian bridge`" /min `"$bat`"" -WorkingDirectory (Split-Path $PSScriptRoot)
$quando = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$regole = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
Register-ScheduledTask -TaskName "Guardian bridge" -Action $azione -Trigger $quando -Settings $regole `
  -Description "Guardian: bridge ed esecutore dei task + cervello. Resta acceso finché il PC è acceso." -Force | Out-Null

Write-Host "Fatto: Guardian parte da solo a ogni accesso a Windows."
Write-Host "Perché i task partano da soli, in bridge\.env deve esserci GUARDIAN_ESEGUI=1 (e GUARDIAN_REPO con la cartella della repo)."
