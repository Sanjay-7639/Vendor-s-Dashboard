# PostgreSQL Migration Plan

**Target:** Migrate MilkFlow / Vendor's Dairy from SQLite (`server/prisma/milkvendor.db`) to self-hosted PostgreSQL (`milkflow_staging` first, then `milkflow`).

---

## 1. Schema Conversion Analysis (`server/prisma/schema.prisma`)

### Provider & Connection
- Update `datasource db` from `provider = "sqlite"` with hardcoded `url = "file:./milkvendor.db"` to:
  ```prisma
  datasource db {
    provider = "postgresql"
    url      = env("DATABASE_URL")
  }
  ```
- Archive the current SQLite `schema.prisma` snapshot inside `server/prisma/archive-sqlite/schema.sqlite.prisma` (and note no SQLite `migrations/` folder existed).
- Generate a fresh PostgreSQL migration baseline using `prisma migrate dev` (run with `milkflow_migrator` credentials against `milkflow_staging`).

### Data Type & Precision Mapping

| Model / Field | SQLite Type | Recommended PostgreSQL Type | Migration & Code Impact |
|---|---|---|---|
| All `id` (`@id @default(cuid())`) | `TEXT` | `TEXT` (Prisma `String @id @default(cuid())`) | Preserves exact existing CUID primary keys |
| `Boolean` fields (`isActive`, `passwordChanged`, etc.) | `INTEGER` (`0`/`1`) | `BOOLEAN` | Explicit `Boolean(...)` coercion in migration script |
| `DateTime` fields (`date`, `createdAt`, `updatedAt`, `lastLoginAt`, etc.) | `INTEGER` (epoch ms) | `TIMESTAMP(3)` / `TIMESTAMPTZ` | Convert SQLite epoch ms `Number` → JS `Date(ms)` cleanly |
| `DailyRecord` (`quantity`, `fat`, `snf`, `baseRate`, `qualityBonus`, `totalPrice`), `VendorPayment.amount`, `CattleFeed` (`quantity`, `unitPrice`, `totalPrice`) | `REAL` (`Float`) | **Option A:** `@db.Decimal(12, 3)` / `@db.Decimal(12, 2)` <br>**Option B:** `Double Precision` (`Float`) | **Critical note:** Using `Decimal` changes Prisma's JS return type from `number` to `Prisma.Decimal` (which breaks `a + r.totalPrice` unless coerced with `Number(...)` in controllers/tests). Using `Decimal(12, 3)` + auditing all arithmetic sites (or keeping `Float` during Phase 1 cutover and tightening to `Decimal` with explicit `Number()` helpers) preserves exact precision (`59403.482` has 3 decimal places!). **Recommendation:** Use `@db.Decimal(12, 3)` for quantities/rates/amounts and verify every controller arithmetic call in staging tests, OR confirm exact precision requirement. |
| `String` fields (`userId`, `memberId`, `contact`, `accountNumber`, `ifscCode`) | `TEXT` | `TEXT` | Preserves leading zeros, UTF-8, and AES-256-GCM `iv:tag:cipher` strings verbatim |
| `SystemSettings.category`, `User.role`, `DailyRecord.shift` | `TEXT` | `TEXT` (or native PG Enums) | Keeping `String` avoids unnecessary schema breaking changes during Phase 1 migration |
| Case-insensitive search (`auditController.js`) | SQLite `LIKE` | Add `mode: 'insensitive'` in Prisma `contains` filters | Prevents case-sensitivity regression on PostgreSQL |

---

## 2. Sequential Execution Phases

1. **Stage A (Done):** Pre-migration audit, data integrity check, duplicate scan, and verified SQLite backup (`E:\MilkFlow-Backups\pre-migration\2026-12-04_11-19-40\`).
2. **Stage B (Waiting on User Approval):** Install PostgreSQL 17 + pgAdmin 4, harden `postgresql.conf`/`pg_hba.conf`, create `milkflow_migrator`, `milkflow_app`, `milkflow_staging`, and `milkflow`.
3. **Stage C:** Archive SQLite Prisma schema, create PostgreSQL Prisma schema & initial migration against `milkflow_staging`, generate Prisma Client.
4. **Stage D:** Build `server/scripts/migrate-sqlite-to-postgres.js` (read-only SQLite source, `--dry-run` support, FK dependency order: `Route` → `User` → `BankDetails` → `DailyRecord` → `CattleFeed` → `VendorPayment` → `SystemSettings` → `DpuConfiguration` → `McuSyncJob` → `SyncLog` → `UploadedFile` → `AuditLog`, transactional batches, idempotent skip on existing PKs, zero re-encryption of `BankDetails`).
5. **Stage E:** Execute migration against `milkflow_staging`, run full row-count + financial-sum + sample-row checksum verification.
6. **Stage F:** Apply database access security fixes (`auth.js` remove `jwt.decode` fallback, enforce strict `VENDOR` read-only RBAC on `records.js` & `bank.js`, fix `routeController.js` `records` relation, remove unused `@supabase/supabase-js`).
7. **Stage G:** Build Windows PowerShell automatic backup & restore scripts (`backup-postgresql.ps1`, `restore-postgresql.ps1`, `verify-backup.ps1`, `register-backup-task.ps1`), run live restore test into a temporary `milkflow_restore_test` database.
8. **Stage H:** Run full API integration tests & frontend build against `milkflow_staging`.
9. **Stage I (Requires Explicit Cutover Approval):** Suspend writes, take fresh SQLite backup, migrate latest snapshot into `milkflow` production DB, verify 100% parity, switch `server/.env` `DATABASE_URL` to `milkflow`, restart backend, and preserve `server/prisma/milkvendor.db` untouched as rollback snapshot.
