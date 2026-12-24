# Database Migration Report (Staging Verification)

**Migration Date:** 2026-12-04  
**Source Database:** `server/prisma/milkvendor.db` (SQLite, read-only via `node:sqlite`)  
**Target Staging Database:** `milkflow_staging` (PostgreSQL 17.12 on `127.0.0.1:5432`, UTF-8)  
**Production Database (`milkflow`):** Provisioned & awaiting explicit user cutover approval

---

## 1. Schema & Provider Migration Summary

- Archived original SQLite schema to `server/prisma/archive-sqlite/schema.sqlite.prisma`.
- Archived `supabase/schema.sql` copy to `server/prisma/archive-supabase/schema.sql`.
- Updated `server/prisma/schema.prisma` to `provider = "postgresql"`, `url = env("DATABASE_URL")`, preserving all 12 models, CUID primary keys, `Float` (`DOUBLE PRECISION`) numeric types (preserving exact values & JSON formats per user confirmation), and added non-breaking query indexes (`User(role, memberId, routeId)`, `DailyRecord(vendorId+date, date+shift)`).
- Generated PostgreSQL baseline migration `server/prisma/migrations/20261204000000_init_postgresql/migration.sql` (`16,950` bytes) and applied via `npx prisma migrate deploy` using `milkflow_migrator`.

---

## 2. Migration Execution & NUL-Byte Sanitization Disclosure

Executed `node server/scripts/migrate-sqlite-to-postgres.js --target=staging`:
- **Dry-Run (`--dry-run`):** Verified read-only extraction of all 12 tables cleanly.
- **Live Staging Run 1:** Tables 1–8 (`Route`, `User`, `BankDetails`, `DailyRecord`, `CattleFeed`, `VendorPayment`, `SystemSettings`, `DpuConfiguration`) migrated cleanly; `McuSyncJob` failed with PostgreSQL error `22021` (`invalid byte sequence for encoding "UTF8": 0x00`) due to NUL bytes inside 2 historical failed binary `.eip` `errorMessage` strings (`cms2prmhr000011vzsnv62i0w` and `cms2psepr000411vz457oz9id`, 5 NUL bytes each).
- **Safe Sanitization & Idempotent Resume:** Updated `migrate-sqlite-to-postgres.js` (`stripPgNul`) to strip `0x00` solely from diagnostic log text fields (`McuSyncJob.errorMessage`, `SyncLog.log`, `AuditLog.details`) and log every sanitized field in `MilkFlow-Backups/logs/`. Re-ran `migrate-sqlite-to-postgres.js --target=staging`, which safely skipped the 8 already-migrated tables and completed `McuSyncJob`, `SyncLog`, `UploadedFile`, and `AuditLog`. Zero business/financial fields were altered.
- **Idempotency Re-Check:** Subsequent `--dry-run` confirmed `insert = 0` and `skipped = <all>` across all 12 tables.

---

## 3. SQLite vs. PostgreSQL Verification Table (`milkflow_staging`)

Verified via `node server/scripts/verify-migration.js --target=staging`:

| Table | SQLite count | PostgreSQL count | Difference | Verification status |
|---|---:|---:|---:|---|
| `User` | 116 | 116 | 0 | VERIFIED (PK SHA-256 + full row hash match) |
| `Route` | 3 | 3 | 0 | VERIFIED (PK SHA-256 match) |
| `DailyRecord` | 146 | 146 | 0 | VERIFIED (PK SHA-256 + full row hash match) |
| `BankDetails` | 109 | 109 | 0 | VERIFIED (PK SHA-256 + ciphertext hash match) |
| `SystemSettings` | 22 | 22 | 0 | VERIFIED (PK SHA-256 match) |
| `DpuConfiguration` | 2 | 2 | 0 | VERIFIED (PK SHA-256 match) |
| `McuSyncJob` | 360 | 360 | 0 | VERIFIED (PK SHA-256 match) |
| `SyncLog` | 1 | 1 | 0 | VERIFIED (PK SHA-256 match) |
| `UploadedFile` | 0 | 0 | 0 | VERIFIED |
| `VendorPayment` | 0 | 0 | 0 | VERIFIED |
| `CattleFeed` | 2 | 2 | 0 | VERIFIED (PK SHA-256 match) |
| `AuditLog` | 37 | 37 | 0 | VERIFIED (PK SHA-256 match) |

---

## 4. Deep Consistency & Financial Verification

| Verification Check | SQLite Baseline | PostgreSQL Staging | Match |
|---|---|---|---|
| User Roles (`ADMIN` / `SUPERVISOR` / `VENDOR`) | `1 / 3 / 112` | `1 / 3 / 112` | **EXACT MATCH** |
| User Full Row SHA-256 (`id, userId, password, role, routeId, memberId`) | Matched | Matched | **EXACT MATCH** |
| Route Vendor Counts (`101-LATHUVADI` / `J50-LATHUVADI` / `UDUMBIAM`) | `0 / 19 / 90` | `0 / 19 / 90` | **EXACT MATCH** |
| Encrypted Bank Ciphertext SHA-256 | Matched | Matched | **EXACT MATCH** |
| AES-256-GCM Bank Decryption Test (`BANK_DATA_ENCRYPTION_KEY`) | `108` valid encrypted | `108` decrypted (`0` failed) | **100% PASS** |
| `DailyRecord` Shift Counts (`MORNING` / `EVENING`) | `71 / 75` | `71 / 75` | **EXACT MATCH** |
| `DailyRecord` Total Milk Quantity (`SUM(quantity)`) | `1470.06` L | `1470.06` L | **EXACT MATCH** |
| `DailyRecord` Total Amount (`SUM(totalPrice)`) | `59403.482` | `59403.482` | **EXACT MATCH** |
| `DailyRecord` Full Row SHA-256 (incl. timestamps & floats) | Matched | Matched | **EXACT MATCH** |
| `CattleFeed` Total Deduction (`SUM(totalPrice)`) | `1620` | `1620` | **EXACT MATCH** |
