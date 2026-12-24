# Disaster Recovery Guide (MilkFlow / Vendor's Dairy)

**Verified Restore Test Evidence (2026-12-04):**
- Backup File: `MilkFlow-Backups\postgresql\daily\milkflow_staging_manual_2026-12-04_12-09-57.dump` (`67,111` bytes, SHA-256 `f4e7d002bcc0aa47cea241c9d1968d14208617529b1935b5fd2f452055459f66`)
- Isolated Restore Target: `milkflow_restore_test`
- **Actual Restoration Time:** **`283 ms`**
- **Verified Restored Counts:** `User=116`, `Route=3`, `DailyRecord=146`, `BankDetails=109`, `CattleFeed=2`, `SystemSettings=22`, `McuSyncJob=360`, `AuditLog=37`
- **Verified Financial Sums:** `total_qty = 1470.060000 L`, `total_price = 59403.482000` | **FK Violations:** `0`

---

## Recovery Playbooks by Failure Scenario

### 1. SSD Failure (Operating System / PostgreSQL Cluster Lost)
1. Replace SSD, reinstall Windows + PostgreSQL 17 (`17.12+`) + Node.js (`v24+`).
2. Restore project code and `MilkFlow-Backups\` from off-site copy (USB/cloud copy — **note:** keep a periodic copy off this laptop SSD since both `D:` and `E:` currently reside on the same physical SSD!).
3. Re-run `.\server\scripts\setup-postgres.ps1`, restore `JWT_SECRET` & `BANK_DATA_ENCRYPTION_KEY` from `MilkFlow-Backups\pre-migration\<ts>\configuration\protected\server.env`.
4. Restore latest `.dump` via `.\server\scripts\restore-postgresql.ps1 -DumpFile <latest.dump> -TargetDatabase milkflow -AllowProductionOverwrite`.

### 2. Backup Storage / HDD Failure
1. Application remains live on SSD PostgreSQL (`milkflow`).
2. Attach new backup drive/folder, verify disk space (`>= 500 MB`), run immediate `backup-postgresql.ps1 -BackupType manual`, and verify via `verify-backup.ps1`.

### 3. Accidental Record Deletion (`DailyRecord` / `User` / `CattleFeed`)
1. Immediately stop writes (`Stop-Process` on Node backend if running).
2. Restore the most recent pre-deletion `.dump` into an **isolated recovery DB** (`-TargetDatabase milkflow_recovery -TestRestore -KeepTestDb` — **never** overwrite production!).
3. Inspect deleted rows in `milkflow_recovery`, export only the missing rows (CSV/`INSERT`), re-insert into `milkflow` via parameterized script, verify totals, then drop `milkflow_recovery`.

### 4. PostgreSQL Database Corruption
1. Stop Node backend (`5000`).
2. Take an emergency raw copy of `C:\Program Files\PostgreSQL\17\data` if readable.
3. Verify latest backup with `verify-backup.ps1`.
4. Recreate clean database `milkflow` owned by `milkflow_migrator` and restore verified `.dump` using `restore-postgresql.ps1 -TargetDatabase milkflow -AllowProductionOverwrite`.
5. Run `node server/scripts/verify-migration.js` / financial sum checks before restarting backend.

### 5. Windows Reinstallation
1. Before wiping Windows, copy `d:\college projects\personal project\` (including `MilkFlow-Backups\`, `server\.env`) and `%APPDATA%\postgresql\pgpass.conf` to external USB storage.
2. After reinstalling Windows, install PostgreSQL 17, Node.js, and Git.
3. Run `setup-postgres.ps1`, restore `JWT_SECRET` and `BANK_DATA_ENCRYPTION_KEY` into `server\.env` (critical for decrypting `BankDetails`!), restore `.dump`, and re-run `register-backup-task.ps1`.

### 6. PostgreSQL Service Failure (`postgresql-x64-17` Won't Start)
1. Check Windows Event Viewer (`Application` log) and `C:\Program Files\PostgreSQL\17\data\log\*.log`.
2. Verify service status: `Get-Service postgresql-x64-17`; attempt `Start-Service postgresql-x64-17`.
3. Check port `5432` conflicts (`Get-NetTCPConnection -LocalPort 5432`) and `C:` free disk space (`12.93 GB` free currently — keep `> 2 GB` free!).
4. If cluster files are unrecoverable, recreate cluster and restore latest `.dump` per Scenario 1/4.

### 7. Migration Failure (During Cutover or Future `prisma migrate deploy`)
1. Stop further writes immediately.
2. Check migration logs in `MilkFlow-Backups\logs\`.
3. Since `milkflow_staging` and pre-migration SQLite snapshots are untouched, follow [ROLLBACK_PLAN.md](file:///d:/college%20projects/personal%20project/audit/ROLLBACK_PLAN.md) or restore the pre-migration `.dump` taken right before `prisma migrate deploy`.

### 8. Loss of Application Configuration / Encryption Keys
1. Locate `MilkFlow-Backups\pre-migration\<ts>\configuration\protected\server.env` (protected by Windows ACL).
2. Restore `JWT_SECRET` and `BANK_DATA_ENCRYPTION_KEY` into `server\.env`. *(Without `BANK_DATA_ENCRYPTION_KEY`, the 108 encrypted `BankDetails.accountNumber` ciphertexts cannot be decrypted.)*
3. Recreate PostgreSQL roles/passwords if needed via `setup-postgres.ps1`.
