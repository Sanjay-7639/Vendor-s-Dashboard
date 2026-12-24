# Safe Database Cutover & Rollback Plan

**Current Active Application Database:** `server/prisma/milkvendor.db` (SQLite — **UNTOUCHED**)  
**Staging PostgreSQL Database:** `milkflow_staging` (Migrated & Verified 28/28)  
**Production PostgreSQL Database:** `milkflow` (Provisioned, awaiting explicit cutover approval)

---

## 1. Pre-Cutover Checklist (Must Complete Before Switching `DATABASE_URL`)

1. Receive explicit user approval to switch active `DATABASE_URL` to PostgreSQL `milkflow`.
2. Suspend application writes (stop any running Node `server/index.js` or `mcuScheduler`).
3. Take a fresh, timestamped consistent SQLite backup into `MilkFlow-Backups\pre-migration\` and verify checksum + `PRAGMA integrity_check`.
4. Run `npx prisma migrate deploy` against `PG_PROD_MIGRATOR_URL` (`milkflow`).
5. Run `node server/scripts/migrate-sqlite-to-postgres.js --target=production`.
6. Run `node server/scripts/verify-migration.js --target=production` (confirm `passed: true`, zero row count differences, exact financial sums, 108/108 bank decryption).
7. Take an initial `pg_dump` backup of `milkflow` via `backup-postgresql.ps1 -BackupType manual -DatabaseName milkflow`.
8. Update `server/.env` `DATABASE_URL` to `PG_PROD_APP_URL` (`milkflow_app`), start `server/index.js`, and verify live login + read/write smoke tests.
9. Preserve `server/prisma/milkvendor.db` untouched as a read-only rollback snapshot (never delete).

---

## 2. Emergency Rollback Procedure (If Cutover Fails)

### Step 1: Halt Writes Immediately
- Stop the Node.js backend (`Stop-Process -Name node` for the API server, or stop the service/terminal) so no partial writes occur on either database.

### Step 2: Account for Any Post-Cutover PostgreSQL Records
Before switching back to SQLite, check whether any new records were created in PostgreSQL `milkflow` after cutover:
```sql
-- Run against PostgreSQL `milkflow` comparing timestamps after cutover timestamp T_CUTOVER:
SELECT 'User' AS tbl, COUNT(*) FROM "User" WHERE "createdAt" > '<T_CUTOVER>'
UNION ALL SELECT 'DailyRecord', COUNT(*) FROM "DailyRecord" WHERE "createdAt" > '<T_CUTOVER>'
UNION ALL SELECT 'CattleFeed', COUNT(*) FROM "CattleFeed" WHERE "createdAt" > '<T_CUTOVER>'
UNION ALL SELECT 'VendorPayment', COUNT(*) FROM "VendorPayment" WHERE "createdAt" > '<T_CUTOVER>'
UNION ALL SELECT 'AuditLog', COUNT(*) FROM "AuditLog" WHERE "createdAt" > '<T_CUTOVER>';
```
- If counts are `0`, SQLite (`server/prisma/milkvendor.db`) is 100% in sync with PostgreSQL.
- If counts are `> 0`, export those delta rows to JSON/CSV (`pg_dump` + selective export) before rolling back so zero post-cutover business entries are lost.

### Step 3: Revert Prisma & `.env` to SQLite Snapshot
1. Restore the archived SQLite schema:
   ```powershell
   Copy-Item "server\prisma\archive-sqlite\schema.sqlite.prisma" "server\prisma\schema.prisma" -Force
   ```
2. Regenerate Prisma Client for SQLite:
   ```powershell
   Push-Location server; npx prisma generate; Pop-Location
   ```
3. Restore `DATABASE_URL="file:./prisma/milkvendor.db"` in `server/.env` (keeping `BANK_DATA_ENCRYPTION_KEY` and `JWT_SECRET` unchanged).
4. Replay any exported post-cutover delta records (if any) into SQLite, verify counts & sums, and restart `node server/index.js`.
5. Keep the failed PostgreSQL `milkflow` database intact for root-cause inspection before re-attempting cutover.
