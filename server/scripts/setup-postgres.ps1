<#
.SYNOPSIS
  Securely provisions PostgreSQL roles (milkflow_migrator, milkflow_app) and
  UTF-8 databases (milkflow_staging, milkflow) for MilkFlow without printing passwords.
#>
[CmdletBinding()]
param(
  [string]$PgBinDir = "C:\Program Files\PostgreSQL\17\bin",
  [string]$PgHost = "127.0.0.1",
  [int]$PgPort = 5432
)

$ErrorActionPreference = "Stop"
$psql = Join-Path $PgBinDir "psql.exe"
if (-not (Test-Path $psql)) {
  throw "psql.exe not found at $psql"
}

function New-StrongPassword {
  param([int]$Length = 24)
  $chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
  $bytes = New-Object byte[] $Length
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $out = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
  return $out
}

Write-Host "`n=== MilkFlow PostgreSQL Provisioning ===" -ForegroundColor Cyan
Write-Host "Host: ${PgHost}:${PgPort} | Encoding: UTF8"
$secPass = Read-Host -Prompt "Enter your PostgreSQL 'postgres' superuser password (input hidden)" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPass)
$pgSuperPass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

$migratorPass = New-StrongPassword -Length 28
$appPass      = New-StrongPassword -Length 28

$env:PGPASSWORD = $pgSuperPass

try {
  # Verify superuser connection
  & $psql -h $PgHost -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 -c "SELECT version();" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed to authenticate as 'postgres' on ${PgHost}:${PgPort}." }
  Write-Host "[OK] Authenticated as postgres superuser." -ForegroundColor Green

  # Create or update roles cleanly
  $roleSql = @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'milkflow_migrator') THEN
    CREATE ROLE milkflow_migrator WITH LOGIN PASSWORD '$migratorPass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  ELSE
    ALTER ROLE milkflow_migrator WITH LOGIN PASSWORD '$migratorPass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'milkflow_app') THEN
    CREATE ROLE milkflow_app WITH LOGIN PASSWORD '$appPass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  ELSE
    ALTER ROLE milkflow_app WITH LOGIN PASSWORD '$appPass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
`$`$;
"@
  $roleSql | & $psql -h $PgHost -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Role provisioning failed." }
  Write-Host "[OK] Provisioned roles: milkflow_migrator, milkflow_app (least privilege)." -ForegroundColor Green

  # Create databases if missing
  foreach ($dbName in @("milkflow_staging", "milkflow")) {
    $existsRaw = & $psql -h $PgHost -p $PgPort -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$dbName';"
    $exists = ("$existsRaw").Trim()
    if ($exists -ne "1") {
      & $psql -h $PgHost -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $dbName OWNER milkflow_migrator ENCODING 'UTF8';" | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "Failed creating database $dbName." }
      Write-Host "[OK] Created UTF-8 database: $dbName" -ForegroundColor Green
    } else {
      & $psql -h $PgHost -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE $dbName OWNER TO milkflow_migrator;" | Out-Null
      Write-Host "[OK] Verified existing database: $dbName" -ForegroundColor Yellow
    }

    $privSql = @"
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO milkflow_app;
GRANT ALL ON SCHEMA public TO milkflow_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO milkflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO milkflow_app;
"@
    $privSql | & $psql -h $PgHost -p $PgPort -U postgres -d $dbName -v ON_ERROR_STOP=1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed applying schema privileges on $dbName." }
  }

  # Write %APPDATA%\postgresql\pgpass.conf for passwordless local pg_dump / pg_restore
  $pgPassDir = Join-Path $env:APPDATA "postgresql"
  New-Item -ItemType Directory -Path $pgPassDir -Force | Out-Null
  $pgPassFile = Join-Path $pgPassDir "pgpass.conf"
  $pgPassLines = @(
    "${PgHost}:${PgPort}:*:milkflow_migrator:${migratorPass}",
    "${PgHost}:${PgPort}:*:milkflow_app:${appPass}",
    "${PgHost}:${PgPort}:*:postgres:${pgSuperPass}"
  )
  Set-Content -Path $pgPassFile -Value ($pgPassLines -join "`r`n") -Encoding ASCII
  $who = ("$(whoami)").Trim()
  & icacls $pgPassFile /inheritance:r /grant:r "${who}:F" "SYSTEM:F" | Out-Null
  Write-Host "[OK] Saved ACL-restricted pgpass.conf for automatic backups." -ForegroundColor Green

  # Update server/.env preserving JWT_SECRET and computing BANK_DATA_ENCRYPTION_KEY if missing
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
  $envPath  = Join-Path $repoRoot "server\.env"
  $envMap   = @{}
  $order    = New-Object System.Collections.Generic.List[string]
  if (Test-Path $envPath) {
    foreach ($line in Get-Content $envPath) {
      if ($line -match '^\s*([^#=]+?)=(.*)$') {
        $k = $matches[1].Trim()
        $v = $matches[2].Trim()
        if (-not $envMap.ContainsKey($k)) { $order.Add($k) }
        $envMap[$k] = $v
      }
    }
  }

  # Preserve AES-256-GCM bank key derivation if BANK_DATA_ENCRYPTION_KEY is absent
  if (-not $envMap.ContainsKey("BANK_DATA_ENCRYPTION_KEY") -and $envMap.ContainsKey("JWT_SECRET")) {
    $jwtRaw = ("$($envMap["JWT_SECRET"])").Trim().Trim('"').Trim("'")
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $hashBytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($jwtRaw))
    $hexKey = -join ($hashBytes | ForEach-Object { $_.ToString("x2") })
    $envMap["BANK_DATA_ENCRYPTION_KEY"] = $hexKey
    $order.Add("BANK_DATA_ENCRYPTION_KEY")
  }

  $updates = [ordered]@{
    "PG_STAGING_APP_URL"      = "`"postgresql://milkflow_app:${appPass}@${PgHost}:${PgPort}/milkflow_staging?schema=public`""
    "PG_STAGING_MIGRATOR_URL" = "`"postgresql://milkflow_migrator:${migratorPass}@${PgHost}:${PgPort}/milkflow_staging?schema=public`""
    "PG_PROD_APP_URL"         = "`"postgresql://milkflow_app:${appPass}@${PgHost}:${PgPort}/milkflow?schema=public`""
    "PG_PROD_MIGRATOR_URL"    = "`"postgresql://milkflow_migrator:${migratorPass}@${PgHost}:${PgPort}/milkflow?schema=public`""
    "SQLITE_SOURCE_PATH"      = "`"./prisma/milkvendor.db`""
  }

  foreach ($uk in $updates.Keys) {
    if (-not $envMap.ContainsKey($uk)) { $order.Add($uk) }
    $envMap[$uk] = $updates[$uk]
  }

  $outLines = foreach ($k in $order) { "$k=$($envMap[$k])" }
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($envPath, ($outLines -join "`r`n") + "`r`n", $utf8NoBom)
  Write-Host "[OK] Updated server/.env with staging/prod PostgreSQL URLs (DATABASE_URL kept on SQLite until cutover)." -ForegroundColor Green
}
catch {
  Write-Host "[ERROR] Line $($_.InvocationInfo.ScriptLineNumber): $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
finally {
  $env:PGPASSWORD = $null
  $pgSuperPass = $null
  $migratorPass = $null
  $appPass = $null
}
