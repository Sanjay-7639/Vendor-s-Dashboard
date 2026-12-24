# PostgreSQL Migration Report (Production Cutover Complete)

**Cutover & Verification Date:** 2026-12-24  
**Database Engine:** PostgreSQL 17.12 (`postgresql-x64-17` Windows Service, `Running`, `Automatic`, `127.0.0.1:5432`)  
**Active Production Database:** `milkflow` (PostgreSQL 17.12, UTF-8, role `milkflow_app`)  
**Protected SQLite Rollback Snapshots:**  
- `MilkFlow-Backups/recovery/milkvendor_pre_cutover_2026-12-24.db` (`303,104` bytes, `PRAGMA integrity_check = ok`, SHA-256 `c3572a8a77f68ea98e144da61e115aa0f90d86356eb7c1c2c21e1ed1b9804c15`)
- `E:\MilkFlow-Backups\pre-migration\2026-12-04_11-19-40\database\milkvendor.db`

---

## 1. Original SQLite vs. Production PostgreSQL (`milkflow`) Counts

| Table | SQLite Count | PostgreSQL (`milkflow`) Count | Difference | Verification Status |
|---|---:|---:|---:|---|
| `User` | 116 | 116 | 0 | **VERIFIED** (PK SHA-256 match) |
| `Route` | 3 | 3 | 0 | **VERIFIED** (PK SHA-256 match) |
| `DailyRecord` | 146 | 146 | 0 | **VERIFIED** (PK SHA-256 match) |
| `BankDetails` | 109 | 109 | 0 | **VERIFIED** (PK SHA-256 match) |
| `SystemSettings` | 22 | 22 | 0 | **VERIFIED** (PK SHA-256 match) |
| `DpuConfiguration` | 2 | 2 | 0 | **VERIFIED** (PK SHA-256 match) |
| `McuSyncJob` | 360 | 360 | 0 | **VERIFIED** (PK SHA-256 match) |
| `SyncLog` | 1 | 1 | 0 | **VERIFIED** (PK SHA-256 match) |
| `UploadedFile` | 0 | 0 | 0 | **VERIFIED** |
| `VendorPayment` | 0 | 0 | 0 | **VERIFIED** |
| `CattleFeed` | 2 | 2 | 0 | **VERIFIED** (PK SHA-256 match) |
| `AuditLog` | 37 | 37 | 0 | **VERIFIED** (PK SHA-256 match) |

`node server/scripts/verify-migration.js --target=production` returned **`"passed": true`** (`EXIT_VERIFY_PROD=0`).

---

## 2. Cutover Execution Summary

1. **Prisma Deployment & Migration:** Applied `20261204000000_init_postgresql` to `milkflow` via `milkflow_migrator`, ran `--dry-run` and live `--target=production` migration in strict foreign-key dependency order preserving all PKs, FKs, leading zeros, bcrypt hashes, AES-256-GCM bank ciphertexts, Float precision, and timestamps.
2. **Environment Cutover:** Switched `server/.env` `DATABASE_URL` to `PG_PROD_APP_URL` (`milkflow_app` @ `127.0.0.1:5432/milkflow`) and pointed `SQLITE_SOURCE_PATH` to the protected pre-cutover snapshot in `MilkFlow-Backups/recovery/`.
3. **Production Backup & Restoration Test:**
   - `MilkFlow-Backups/postgresql/daily/milkflow_manual_2026-12-24_11-55-39.dump` (`67,081` bytes, `431 ms`, SHA-256 `9f02462b2ce49ea8de0d53f1e3d694c6a9a4269dee6dbfd4deb934aa73251239`)
   - Isolated restore into `milkflow_restore_test`: **`446 ms`**, `0` broken FKs, exact financial totals (`1470.06` L / `59403.482`), cleaned up automatically.
   - Windows Scheduled Tasks re-registered explicitly for `milkflow`.
4. **Remaining Non-DB Project Blockers:** Physical Everest MCU hardware connectivity and final bill printing template remain external hardware/requirement items outside database migration.
