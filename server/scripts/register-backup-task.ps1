<#
.SYNOPSIS
  Registers Windows Task Scheduler jobs for automated PostgreSQL backups
  (Daily 11:00 PM, Weekly Sunday, Monthly Last Day).
  Use -WhatIf to preview without creating tasks.
#>
[CmdletBinding()]
param(
  [string]$DatabaseName = "milkflow",
  [string]$DailyTime = "23:00",
  [string]$WeeklyDay = "Sunday",
  [switch]$WhatIf
)

$ErrorActionPreference = "Stop"
$backupScript = (Resolve-Path (Join-Path $PSScriptRoot "backup-postgresql.ps1")).Path

$tasks = @(
  @{
    Name = "MilkFlow_PG_Backup_Daily"
    Args = "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`" -BackupType daily -DatabaseName $DatabaseName"
    TriggerDesc = "Daily at $DailyTime"
    Trigger = New-ScheduledTaskTrigger -Daily -At $DailyTime
  },
  @{
    Name = "MilkFlow_PG_Backup_Weekly"
    Args = "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`" -BackupType weekly -DatabaseName $DatabaseName"
    TriggerDesc = "Weekly on $WeeklyDay at 23:30"
    Trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $WeeklyDay -At "23:30"
  },
  @{
    Name = "MilkFlow_PG_Backup_Monthly_Check"
    Args = "-NoProfile -ExecutionPolicy Bypass -Command `"if ((Get-Date).AddDays(1).Day -eq 1) { & '$backupScript' -BackupType monthly -DatabaseName $DatabaseName }`""
    TriggerDesc = "Daily 23:45 check; runs monthly dump on last day of month"
    Trigger = New-ScheduledTaskTrigger -Daily -At "23:45"
  }
)

foreach ($t in $tasks) {
  if ($WhatIf) {
    Write-Host "[PREVIEW] Task '$($t.Name)' -> $($t.TriggerDesc) | powershell.exe $($t.Args)"
    continue
  }
  $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $t.Args
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
  Register-ScheduledTask -TaskName $t.Name -Action $action -Trigger $t.Trigger -Settings $settings -Description "MilkFlow Automated PostgreSQL Backup ($($t.TriggerDesc))" -Force | Out-Null
  Write-Host "[OK] Registered Windows Scheduled Task: $($t.Name) ($($t.TriggerDesc))" -ForegroundColor Green
}
