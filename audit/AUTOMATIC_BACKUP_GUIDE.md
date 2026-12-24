# Automatic PostgreSQL Backup System Guide

**Backup Root:** `d:\college projects\personal project\MilkFlow-Backups\` (excluded from Git via `.gitignore`)  
**Authentication:** Passwordless local auth via ACL-restricted `%APPDATA%\postgresql\pgpass.conf` (no plain-text passwords in any script).

---

## 1. Backup Scripts Inventory (`server/scripts/`)

| Script | Purpose | Key Features |
|---|---|---|
| `backup-postgresql.ps1` | Creates compressed custom-format (`pg_dump -Fc -Z 6`) backups | Auto-detects DB from `server/.env`, Windows Mutex concurrency lock, minimum 500 MB free space check, SHA-256 checksum file, schema snapshot in `recovery/`, optional OpenSSL AES-256 encrypted off-site copy, opt-in retention (`-ApplyRetention`) |
| `verify-backup.ps1` | Validates `.dump` integrity | Verifies `.sha256` hash match and runs `pg_restore --list` TOC readability check |
| `restore-postgresql.ps1` | Restores a `.dump` file safely | Refuses to overwrite production `milkflow` unless `-AllowProductionOverwrite` is passed; `-TestRestore` creates temporary `milkflow_restore_test`, restores, checks row counts & financial sums & FKs, and drops test DB |
| `register-backup-task.ps1` | Registers Windows Task Scheduler jobs | Schedules Daily (`23:00`), Weekly (`Sunday 23:30`), and Monthly (`23:45` last-day check) backups |
| `server/utils/backupTrigger.js` | Automatic post-import shift backup | Launches non-blocking `backup-postgresql.ps1 -BackupType shift-wise` after successful `uploadCommit` or `importExternalDrive` when running on PostgreSQL |

---

## 2. Registered Windows Scheduled Tasks

Registered and verified `Ready` via `Get-ScheduledTask -TaskName "MilkFlow_PG_Backup_*"`:
- `MilkFlow_PG_Backup_Daily` — Daily at `23:00` (`-BackupType daily -DatabaseName milkflow`)
- `MilkFlow_PG_Backup_Weekly` — Weekly on Sunday at `23:30` (`-BackupType weekly -DatabaseName milkflow`)
- `MilkFlow_PG_Backup_Monthly_Check` — Daily `23:45` trigger; executes `-BackupType monthly` on the last calendar day of every month (`(Get-Date).AddDays(1).Day -eq 1`).

> [!NOTE]
> **Retention Policy Gate:** Automatic deletion of old backups is **disabled by default**. Backups will accumulate safely (each `.dump` is currently ~67 KB) until you explicitly approve a retention window and pass `-ApplyRetention -RetentionDays <N>`.

---

## 3. Manual Backup & Verification Commands

Run a manual backup anytime:
```powershell
powershell -ExecutionPolicy Bypass -File ".\server\scripts\backup-postgresql.ps1" -BackupType manual -DatabaseName milkflow
```

Verify a backup file:
```powershell
powershell -ExecutionPolicy Bypass -File ".\server\scripts\verify-backup.ps1" -DumpFile ".\MilkFlow-Backups\postgresql\daily\<file>.dump"
```

Run an isolated test restore without touching production:
```powershell
powershell -ExecutionPolicy Bypass -File ".\server\scripts\restore-postgresql.ps1" -DumpFile ".\MilkFlow-Backups\postgresql\daily\<file>.dump" -TestRestore
```

Create an encrypted off-site copy (set passphrase in env var without saving to disk):
```powershell
$env:MILKFLOW_BACKUP_ENC_KEY = "<passphrase>"
powershell -ExecutionPolicy Bypass -File ".\server\scripts\backup-postgresql.ps1" -BackupType manual -DatabaseName milkflow -OffsiteEncryptPassEnvVar "MILKFLOW_BACKUP_ENC_KEY"
$env:MILKFLOW_BACKUP_ENC_KEY = $null
```

---

## 4. WAL Archiving & Point-In-Time Recovery (PITR) Recommendation

For sub-day recovery granularity (beyond daily + post-shift dumps), configure continuous Write-Ahead Log (WAL) archiving in `C:\Program Files\PostgreSQL\17\data\postgresql.conf` (Administrator required):
1. Set `wal_level = replica`, `archive_mode = on`, `archive_command = 'copy "%p" "D:\\college projects\\personal project\\MilkFlow-Backups\\recovery\\wal\\%f"'`.
2. Restart `postgresql-x64-17`.
3. Take a base backup using `pg_basebackup -D "...\MilkFlow-Backups\recovery\base" -Ft -z -P -U postgres`.
4. During PITR recovery, restore the base backup and set `recovery_target_time` in `postgresql.auto.conf` with `restore_command`.
5. Once an external 1 TB HDD or cloud/NAS off-site drive is connected, periodically mirror `MilkFlow-Backups\` to that external medium so single-SSD failure cannot lose backups.
