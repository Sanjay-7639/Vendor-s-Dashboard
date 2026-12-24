<#
.SYNOPSIS
  Verifies a PostgreSQL .dump backup file's SHA-256 checksum and archive TOC via pg_restore --list.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)]
  [string]$DumpFile,
  [string]$PgBinDir = "C:\Program Files\PostgreSQL\17\bin"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $DumpFile)) { throw "Backup file not found: $DumpFile" }
$pgRestore = Join-Path $PgBinDir "pg_restore.exe"
if (-not (Test-Path $pgRestore)) { throw "pg_restore.exe not found at $pgRestore" }

$shaFile = "${DumpFile}.sha256"
if (-not (Test-Path $shaFile)) { throw "Checksum file not found: $shaFile" }

$expected = ((Get-Content $shaFile | Select-Object -First 1) -split '\s+')[0].Trim().ToLowerInvariant()
$actual = (Get-FileHash -Path $DumpFile -Algorithm SHA256).Hash.ToLowerInvariant()

if ($expected -ne $actual) {
  throw "SHA-256 MISMATCH! Expected=$expected Actual=$actual"
}
Write-Host "[OK] SHA-256 Checksum Verified: $actual" -ForegroundColor Green

$toc = & $pgRestore --list $DumpFile 2>&1
if ($LASTEXITCODE -ne 0) {
  throw "pg_restore --list failed (archive corrupt): $toc"
}
$tableEntries = ($toc | Select-String -Pattern "TABLE DATA public").Count
Write-Host "[OK] pg_restore TOC readable ($tableEntries TABLE DATA entries)." -ForegroundColor Green
