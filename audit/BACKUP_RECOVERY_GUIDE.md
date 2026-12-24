# Backup & Disaster Recovery Operations Guide

**Updated:** 2026-12-24  
**Backup Location:** `d:\college projects\personal project\MilkFlow-Backups\` (with secondary pre-migration SQLite snapshot at `E:\MilkFlow-Backups\pre-migration\2026-12-04_11-19-40\`; move `MilkFlow-Backups/` to external 1 TB HDD when attached)  
**PostgreSQL Tools:** `pg_dump.exe` (`-Fc` custom archive) & `pg_restore.exe` (`17.12`)

---

## 1. Automated Backup Scripts (`server/scripts/`)

| Script | Purpose |
|---|---|
| `backup-postgresql.ps1` | Executes lock-guarded `pg_dump -Fc` + schema-only `.sql` backup, free disk space check, SHA-256 `.sha256` sidecar, and dated logs (`MilkFlow-Backups/logs/backup_YYYY-MM-DD.log`). Requires `-BackupType` (`daily`/`shift`/`weekly`/`monthly`/`manual`) and `-DatabaseName`. No automatic deletion until retention policy is approved. |
| `verify-backup.ps1` | Verifies `.dump.sha256` checksum match and validates `pg_restore --list` archive table-of-contents readability. |
| `restore-postgresql.ps1` | Restores a `.dump` into an isolated `milkflow_restore_test` database (`-TestRestore`), verifies row counts, financial totals, and foreign-key integrity, and prevents accidental `milkflow` overwrites without `-AllowProductionOverwrite`. |
| `register-backup-task.ps1` | Registers Windows Task Scheduler jobs (`MilkFlow_PG_Backup_Daily` at 11:00 PM, `MilkFlow_PG_Backup_Weekly` on Sundays, `MilkFlow_PG_Backup_Monthly_Check`). |
| `server/utils/backupTrigger.js` | Node helper invoked after successful shift/MCU imports in `server/controllers/mcuController.js` to trigger shift-wise `pg_dump` backups asynchronously. |

---

## 2. Common Operations

- **Manual backup:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\backup-postgresql.ps1 -BackupType manual -DatabaseName milkflow_staging
  ```
- **Verify backup checksum & archive:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\verify-backup.ps1 -DumpFile "<path-to-file.dump>"
  ```
- **Non-destructive restoration test:**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\restore-postgresql.ps1 -DumpFile "<path-to-file.dump>" -TestRestore
  ```

---

## 3. Scheduled Tasks Verified Ready (`2026-12-24`)

- `MilkFlow_PG_Backup_Daily`: `Ready`
- `MilkFlow_PG_Backup_Weekly`: `Ready`
- `MilkFlow_PG_Backup_Monthly_Check`: `Ready`

*(Note: Once production cutover to `milkflow` is approved, update `register-backup-task.ps1` / scheduled task arguments and `backupTrigger.js` default database to target `milkflow` instead of `milkflow_staging` if currently targeting staging.)*

---

## 4. Additional Protection Options (WAL Archiving & Encrypted Off-Site)

- **WAL Archiving / PITR:** Enable `wal_level = replica`, `archive_mode = on`, and `archive_command` in `C:\Program Files\PostgreSQL\17\data\postgresql.conf` pointing to a dedicated WAL archive folder on the 1 TB HDD when attached.
- **Encrypted Off-Site Copies:** Encrypt `.dump` + `.sha256` files with GPG or AES-256 (`7z a -p -mhe=on`) before uploading to offline USB storage or private encrypted cloud storage (keep `BANK_DATA_ENCRYPTION_KEY` stored separately from `.dump` files).
