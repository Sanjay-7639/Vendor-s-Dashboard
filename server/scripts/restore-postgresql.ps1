<#
.SYNOPSIS
  Restores a PostgreSQL .dump backup into an isolated test database (default)
  or into a specified target database, and verifies row counts and financial totals.
  Never overwrites production 'milkflow' unless -AllowProductionOverwrite is explicitly passed.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)]
  [string]$DumpFile,
  [string]$TargetDatabase = "milkflow_restore_test",
  [string]$PgBinDir = "C:\Program Files\PostgreSQL\17\bin",
  [string]$PgHost = "127.0.0.1",
  [int]$PgPort = 5432,
  [string]$PgUser = "milkflow_migrator",
  [switch]$TestRestore,
  [switch]$KeepTestDb,
  [switch]$AllowProductionOverwrite
)

$ErrorActionPreference = "Stop"
if ($TargetDatabase -eq "milkflow" -and -not $AllowProductionOverwrite) {
  throw "Refusing to overwrite production 'milkflow' without -AllowProductionOverwrite."
}

$verifyScript = Join-Path $PSScriptRoot "verify-backup.ps1"
& $verifyScript -DumpFile $DumpFile -PgBinDir $PgBinDir

$psql = Join-Path $PgBinDir "psql.exe"
$pgRestore = Join-Path $PgBinDir "pg_restore.exe"

if ($TestRestore) {
  $existsRaw = & $psql -h $PgHost -p $PgPort -U postgres -d postgres -w -tAc "SELECT 1 FROM pg_database WHERE datname='$TargetDatabase';"
  if (("$existsRaw").Trim() -eq "1") {
    & $psql -h $PgHost -p $PgPort -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "DROP DATABASE $TargetDatabase;" | Out-Null
  }
  & $psql -h $PgHost -p $PgPort -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "CREATE DATABASE $TargetDatabase OWNER $PgUser ENCODING 'UTF8';" | Out-Null
  Write-Host "[OK] Created isolated test database: $TargetDatabase" -ForegroundColor Cyan
}

$sw = [System.Diagnostics.Stopwatch]::StartNew()
& $pgRestore -h $PgHost -p $PgPort -U $PgUser -d $TargetDatabase -w --no-owner --no-privileges --clean --if-exists $DumpFile
$restoreExit = $LASTEXITCODE
$sw.Stop()
if ($restoreExit -ne 0) {
  Write-Host "[WARN] pg_restore exited with code $restoreExit (checking schema & data)..." -ForegroundColor Yellow
}
Write-Host "[OK] Restore completed in $($sw.ElapsedMilliseconds) ms." -ForegroundColor Green

$verifySql = @"
SELECT 'User' AS tbl, COUNT(*) AS cnt FROM "User"
UNION ALL SELECT 'Route', COUNT(*) FROM "Route"
UNION ALL SELECT 'DailyRecord', COUNT(*) FROM "DailyRecord"
UNION ALL SELECT 'BankDetails', COUNT(*) FROM "BankDetails"
UNION ALL SELECT 'CattleFeed', COUNT(*) FROM "CattleFeed"
UNION ALL SELECT 'SystemSettings', COUNT(*) FROM "SystemSettings"
UNION ALL SELECT 'McuSyncJob', COUNT(*) FROM "McuSyncJob"
UNION ALL SELECT 'AuditLog', COUNT(*) FROM "AuditLog";
SELECT ROUND(COALESCE(SUM(quantity),0)::numeric, 6) AS total_qty,
       ROUND(COALESCE(SUM("totalPrice"),0)::numeric, 6) AS total_price
FROM "DailyRecord";
SELECT COUNT(*) AS fk_broken_daily
FROM "DailyRecord" d LEFT JOIN "User" u ON d."vendorId" = u.id WHERE u.id IS NULL;
"@
$verifySql | & $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDatabase -w -v ON_ERROR_STOP=1

if ($TestRestore -and -not $KeepTestDb) {
  & $psql -h $PgHost -p $PgPort -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "DROP DATABASE $TargetDatabase;" | Out-Null
  Write-Host "[OK] Cleaned up temporary test database: $TargetDatabase" -ForegroundColor Green
}
