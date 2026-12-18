$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$taskName = 'PlayForge-Server-24x7'
$cmd = Join-Path $root 'scripts\start-server-247.cmd'
if (!(Test-Path $cmd)) { throw "Missing $cmd" }

# Ensure logs dir
New-Item -ItemType Directory -Force (Join-Path $root 'logs') | Out-Null

# Custom local URL (requires admin)
$hosts = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
$entry = '127.0.0.1 playforge.local'
try {
  $content = Get-Content $hosts -ErrorAction Stop
  if ($content -notcontains $entry) {
    Add-Content -Path $hosts -Value "`r`n$entry" -ErrorAction Stop
    Write-Host "Added hosts entry: $entry"
  } else {
    Write-Host "Hosts entry already present: $entry"
  }
} catch {
  Write-Warning "Could not update hosts file (run PowerShell as Admin). You can add manually: $entry"
}

# Scheduled task: at logon + at startup, restart if fails
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$cmd`""
$triggerLogon = New-ScheduledTaskTrigger -AtLogOn
$triggerBoot = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Days 3650) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

try {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue | Out-Null
} catch {}
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($triggerLogon,$triggerBoot) -Settings $settings -Principal $principal -Description 'PlayForge local server 24/7 with auto-restart' | Out-Null
Start-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Write-Host "Installed task: $taskName"
Write-Host "Server URL: http://127.0.0.1:3000"
Write-Host "Custom local URL (after hosts entry): http://playforge.local:3000"

