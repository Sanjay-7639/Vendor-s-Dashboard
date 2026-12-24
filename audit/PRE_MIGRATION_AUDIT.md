# Pre-Migration Audit Report

**Audit Date:** 2026-12-04  
**Workspace:** `d:\college projects\personal project`  
**Target:** Migration from SQLite (`server/prisma/milkvendor.db`) to self-hosted Windows PostgreSQL

---

## 1. Existing Audit Context Reviewed

Reviewed all 7 Phase-0 audit reports in `audit/`:
- `PROJECT_STATUS.md`, `DEVELOPMENT_PROGRESS.md`, `FEATURE_COMPLETION_MATRIX.md`, `WORKFLOW_STATUS.md`, `MCU_INTEGRATION_STATUS.md`, `PENDING_TASKS.md`, `NEXT_IMPLEMENTATION_PLAN.md`.

Key inherited findings relevant to database migration:
1. `server/middleware/auth.js` (lines 19–23) contains an insecure `jwt.decode(token)` fallback when `jwt.verify()` fails.
2. `server/routes/records.js` & `recordController.js` allow `VENDOR` to `POST /api/records`, and `server/routes/bank.js` allows `VENDOR` to `PUT /api/bank`.
3. `server/controllers/routeController.js` line 70 queries `User.milkRecords` instead of `User.records` (runtime crash).
4. `server/services/mcuTcpClient.js` line 210 omits required `baseRate` & `qualityBonus` on `DailyRecord` creation.
5. `DailyRecord` currently has no DB-level unique constraint (`machineRecordId` or composite key).

---

## 2. Physical Disk & Storage Verification (Windows)

Verified via `Get-PhysicalDisk`, `Get-Volume`, and `Get-Partition` (did **not** assume `C:` or `D:`):

| Physical Disk | Model | Media Type | Bus | Total Size |
|---|---|---|---|---|
| **Disk 0** | `Micron MTFDKCD512QFM-1BD1AABLA` | **SSD** | NVMe | 512.11 GB (476.94 GiB) |

| Drive Letter | Label | File System | Total Size | Free Space | Role Observed |
|---|---|---|---:|---:|---|
| **`C:`** | `Windows-SSD` | NTFS | 218.22 GB | **13.88 GB** | OS & Program Files (low free space — monitor closely) |
| **`D:`** | `College` | NTFS | 107.58 GB | **35.56 GB** | Active Workspace (`d:\college projects\personal project`) |
| **`E:`** | `SANJAY` | NTFS | 183.92 GB | **20.43 GB** | Separate SSD partition (used for pre-migration backup snapshot) |

> [!WARNING]
> **Missing Expected 1 TB HDD:** Only **one** physical disk (512 GB NVMe SSD) is currently attached/mounted on this Windows PC. Neither a separate 250 GB SSD nor a 1 TB HDD is currently visible to Windows. Please connect or specify the exact 1 TB HDD drive letter/path before configuring permanent PostgreSQL backups.

---

## 3. PostgreSQL, pgAdmin & Service Check

| Check | Command | Observed Result |
|---|---|---|
| PostgreSQL Windows Service | `Get-Service *postgres*` | **Not installed** (no service found) |
| PostgreSQL CLI Tools (`psql`, `pg_dump`, `pg_restore`) | `Get-Command psql, pg_dump, pg_restore` | **Not found** |
| PostgreSQL Default Install Dir | `Test-Path "C:\Program Files\PostgreSQL"` | `False` |
| pgAdmin 4 Default Install Dir | `Test-Path "C:\Program Files\pgAdmin 4"` | `False` |
| Non-default Program Files Scan | `Get-ChildItem "C:\Program Files", "C:\Program Files (x86)"` | No PostgreSQL / pgAdmin / SQLite folders |
| Port Availability (`5432`, `5000`, `5173`, `8080`) | `Get-NetTCPConnection` | **All FREE** (no active server/MCU processes writing to DB) |
| Python & `winget` Availability | `python --version`, `winget --version` | Python `3.13.5` (with built-in `sqlite3`), `winget v1.30.310` |

---

## 4. Prisma Schema & Migrations Inspection

- **Schema File:** `server/prisma/schema.prisma` (Prisma `5.22.0`).
- **Existing Migrations:** **None** (`server/prisma/migrations/` does not exist). The SQLite database was previously initialized via `db push` / direct schema sync.
- **Additional Scratch Schemas Found:** `server/prisma/debug.prisma` (old test Postgres URL) and `server/prisma/sqlite.prisma` (old test SQLite schema) — neither is used by the app.
- **Models in `server/prisma/schema.prisma` (12 total):**
  1. `User`
  2. `Route`
  3. `DailyRecord`
  4. `BankDetails`
  5. `AuditLog`
  6. `SystemSettings`
  7. `SyncLog`
  8. `DpuConfiguration`
  9. `McuSyncJob`
  10. `UploadedFile`
  11. `VendorPayment`
  12. `CattleFeed`

---

## 5. Database-Dependent Code & SQLite-Specific Analysis

### Database Access Points
- Central client: `server/utils/prisma.js` (`new PrismaClient()`).
- Controllers (`server/controllers/`): `authController.js`, `auditController.js`, `bankController.js`, `cattleFeedController.js`, `mcuController.js`, `recordController.js`, `reportController.js`, `routeController.js`, `settingsController.js`, `syncController.js`, `vendorController.js`.
- Middleware: `server/middleware/auditLog.js`.
- Services: `bulkVendorImportService.js`, `dpuValidationService.js`, `eipImportService.js`, `externalDriveService.js`, `mcuScheduler.js`, `mcuTcpClient.js`.
- Standalone scripts: `server/seed.js`, `server/test-prisma.js`.

### SQLite-Specific Behaviors & Conversion Considerations
1. **No Raw SQL (`$queryRaw` / `$executeRaw`) Found:** Every backend query uses Prisma Client APIs, making provider portability straightforward.
2. **DateTime Storage in SQLite:** SQLite stores Prisma `DateTime` columns (`DailyRecord.date`, `createdAt`, etc.) as **64-bit epoch milliseconds (`integer`)** (verified: all 146 `DailyRecord.date` rows are `integer` type). PostgreSQL stores `TIMESTAMPTZ` / `TIMESTAMP(3)` natively. Migration script must convert epoch milliseconds accurately to ISO-8601 UTC `Date` objects.
3. **String Case Sensitivity:** SQLite `LIKE` / `contains` in `auditController.js` (`where.action = { contains: action }`) is case-insensitive for ASCII in SQLite, whereas PostgreSQL `contains` is **case-sensitive** unless `mode: 'insensitive'` is added.
4. **Float vs Decimal:** Current SQLite schema uses `Float` (`REAL`) for `quantity`, `fat`, `snf`, `baseRate`, `qualityBonus`, `totalPrice`, `VendorPayment.amount`, and `CattleFeed` amounts. Converting to PostgreSQL `Decimal` requires checking JS arithmetic (`a + r.totalPrice` in `reportController.js` and `recordController.js`) so `Prisma.Decimal` objects are explicitly coerced via `Number(...)` if `Decimal` is adopted.
5. **Cascades & Foreign Keys:** SQLite `PRAGMA foreign_keys` is `0` by default unless enabled per connection; PostgreSQL enforces FK constraints strictly at all times.
6. **Active Background Jobs:** `server/services/mcuScheduler.js` runs a 30s `setInterval` loop when `server/index.js` is running. Currently `server/index.js` is **stopped** (port `5000` is FREE).

---

## 6. Environment Variables & Secret Safety Audit

Checked `server/.env` **key names only** (secret values never inspected or printed):
- `DATABASE_URL` (currently SQLite file path)
- `JWT_SECRET`
- `PORT`
- `NODE_ENV`

Missing from `server/.env`:
- `BANK_DATA_ENCRYPTION_KEY` (currently falls back to `JWT_SECRET` hash in `server/utils/crypto.js`! **CRITICAL:** If `JWT_SECRET` changes or `BANK_DATA_ENCRYPTION_KEY` is added later without keeping the exact same AES key derivation, existing `BankDetails` ciphertext will fail decryption! Must preserve the exact derived key in `.env`!)
- `client/.env`: Does not exist (only `client/.env.example`).

---

## 7. Supabase Dependency Audit

| Location | Usage | Verdict |
|---|---|---|
| `server/package.json` | `@supabase/supabase-js: ^2.110.7` | **Unused in active runtime** (warns on startup because `SUPABASE_URL` is unset) |
| `server/utils/supabase.js` | Initializes `supabase` & `supabaseAdmin` clients with placeholder URLs | **Removable** |
| `server/controllers/authController.js` | Optional `supabase.auth.signInWithPassword` block (skipped when `SUPABASE_URL` unset/placeholder) | **Removable** (bcrypt local DB auth is primary) |
| `server/controllers/vendorController.js` | Best-effort `supabaseAdmin.auth.admin.createUser` (silently fails/ignored without keys) | **Removable** |
| `server/index.js` | CSP header `https://*.supabase.co` | Clean up after removing Supabase |
| `supabase/schema.sql` | Reference PostgreSQL RLS schema | Archive for reference; do **not** use directly (diverges from Prisma schema) |
| `client/` | Only UI text strings in `AdminSync.jsx`, `McuImport.jsx`, `.env.example` (zero `@supabase/supabase-js` package in `client/package.json`) | Update UI labels during cutover |
