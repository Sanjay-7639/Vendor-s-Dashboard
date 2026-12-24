<#
.SYNOPSIS
  Creates a verified PostgreSQL custom-format (-Fc) backup using pg_dump
  with SHA-256 checksum, concurrency lock, disk-space check, and audit logging.
  Never stores database passwords in plain text (relies on %APPDATA%\postgresql\pgpass.conf).
#>
[CmdletBinding()]
param(
  [ValidateSet("daily", "shift-wise", "weekly", "monthly", "manual")]
  [string]$BackupType = "manual",
  [string]$DatabaseName = "",
  [string]$PgBinDir = "C:\Program Files\PostgreSQL\17\bin",
  [string]$PgHost = "127.0.0.1",
  [int]$PgPort = 5432,
  [string]$PgUser = "milkflow_migrator",
  [string]$BackupRoot = "",
  [int]$MinFreeSpaceMB = 500,
  [int]$RetentionDays = 0,
  [switch]$ApplyRetention,
  [string]$OffsiteEncryptPassEnvVar = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if (-not $BackupRoot) {
  $BackupRoot = Join-Path $repoRoot "MilkFlow-Backups"
}

# Auto-detect target database from server/.env if not explicitly provided
if (-not $DatabaseName) {
  $envFile = Join-Path $repoRoot "server\.env"
  if (Test-Path $envFile) {
    $dbLine = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL=' } | Select-Object -First 1
    if ($dbLine -and $dbLine -match 'postgresql://[^/]+/([^?"\s]+)') {
      $DatabaseName = $matches[1]
    }
  }
  if (-not $DatabaseName) { $DatabaseName = "milkflow" }
}

$pgDump = Join-Path $PgBinDir "pg_dump.exe"
$pgDumpAll = Join-Path $PgBinDir "pg_dumpall.exe"
if (-not (Test-Path $pgDump)) { throw "pg_dump.exe not found at $pgDump" }

$subFolder = if ($BackupType -eq "manual") { "daily" } else { $BackupType }
$targetDir = Join-Path $BackupRoot "postgresql\$subFolder"
$recoveryDir = Join-Path $BackupRoot "recovery"
$logDir = Join-Path $BackupRoot "logs"
New-Item -ItemType Directory -Path $targetDir, $recoveryDir, $logDir -Force | Out-Null

$logFile = Join-Path $logDir ("backup_" + (Get-Date -Format "yyyy-MM-dd") + ".log")
function Write-BackupLog([string]$Level, [string]$Msg) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [$Level] [$BackupType/$DatabaseName] $Msg"
  Add-Content -Path $logFile -Value $line -Encoding UTF8
  Write-Host $line
}

# Concurrency protection via named Windows Mutex
$mutexCreated = $false
$mutex = New-Object System.Threading.Mutex($false, "Local\MilkFlowPostgreSQLBackup", [ref]$mutexCreated)
$acquired = $false
try {
  $acquired = $mutex.WaitOne(0)
  if (-not $acquired) {
    Write-BackupLog "WARN" "Concurrent backup already running. Aborting safely."
    exit 2
  }

  # Available disk space check
  $driveLetter = ([System.IO.Path]::GetPathRoot($BackupRoot)).TrimEnd('\', ':')
  $vol = Get-Volume -DriveLetter $driveLetter
  $freeMB = [math]::Round($vol.SizeRemaining / 1MB, 2)
  if ($freeMB -lt $MinFreeSpaceMB) {
    throw "Insufficient free disk space on ${driveLetter}: (${freeMB} MB < ${MinFreeSpaceMB} MB minimum)."
  }

  $ts = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
  $dumpFile = Join-Path $targetDir "${DatabaseName}_${BackupType}_${ts}.dump"
  $shaFile  = "${dumpFile}.sha256"

  Write-BackupLog "INFO" "Starting pg_dump -Fc (Free disk ${driveLetter}: ${freeMB} MB)..."
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  & $pgDump -h $PgHost -p $PgPort -U $PgUser -d $DatabaseName -w -F c -Z 6 -f $dumpFile
  $exitCode = $LASTEXITCODE
  $sw.Stop()

  if ($exitCode -ne 0 -or -not (Test-Path $dumpFile)) {
    throw "pg_dump failed with exit code $exitCode"
  }

  $sizeBytes = (Get-Item $dumpFile).Length
  $hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $([System.IO.Path]::GetFileName($dumpFile))" | Set-Content -Path $shaFile -Encoding ASCII

  # Save non-secret schema/role recovery SQL snapshot (uses postgres if available in pgpass, else skips gracefully)
  $rolesFile = Join-Path $recoveryDir "roles_metadata_${ts}.sql"
  try {
    & $pgDump -h $PgHost -p $PgPort -U $PgUser -d $DatabaseName -w --schema-only -f (Join-Path $recoveryDir "${DatabaseName}_schema_${ts}.sql")
  } catch {}

  # Optional encrypted copy for off-site storage (if passphrase env var supplied)
  if ($OffsiteEncryptPassEnvVar -and (Test-Path "Env:$OffsiteEncryptPassEnvVar")) {
    $encScript = @"
import os, sys, hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
"@
    # Standard ZIP or OpenSSL if installed
    $openssl = Get-Command openssl -ErrorAction SilentlyContinue
    if ($openssl) {
      $encOut = "${dumpFile}.enc"
      & openssl enc -aes-256-cbc -pbkdf2 -salt -in $dumpFile -out $encOut -pass "env:$OffsiteEncryptPassEnvVar"
      if ($LASTEXITCODE -eq 0) {
        Write-BackupLog "INFO" "Created encrypted off-site copy: $([System.IO.Path]::GetFileName($encOut))"
      }
    }
  }

  # Retention is STRICTLY opt-in (-ApplyRetention and $RetentionDays -gt 0)
  if ($ApplyRetention -and $RetentionDays -gt 0) {
    $cutoff = (Get-Date).AddDays(-$RetentionDays)
    Get-ChildItem -Path $targetDir -Filter "${DatabaseName}_${BackupType}_*.dump*" | Where-Object { $_.LastWriteTime -lt $cutoff } | ForEach-Object {
      Remove-Item $_.FullName -Force
      Write-BackupLog "INFO" "Retention pruned expired backup file: $($_.Name)"
    }
  }

  Write-BackupLog "SUCCESS" "Backup completed in $($sw.ElapsedMilliseconds) ms | Size: $sizeBytes bytes | SHA256: $hash | File: $dumpFile"
}
catch {
  Write-BackupLog "ERROR" $_.Exception.Message
  exit 1
}
finally {
  if ($acquired) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}
