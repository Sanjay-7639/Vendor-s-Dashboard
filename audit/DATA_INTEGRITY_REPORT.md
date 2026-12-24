# Data Integrity Report (Pre-Migration SQLite Baseline)

**Source:** `server/prisma/milkvendor.db` (inspected read-only via `?mode=ro`)  
**Inspection Date:** 2026-12-04

---

## 1. Fresh Row Counts & Baseline Comparison

All 12 Prisma models match the previous audit baseline:

| Model | Baseline | Current SQLite Count | Status |
|---|---:|---:|---|
| `User` | 116 | 116 | Verified (`1` ADMIN, `3` SUPERVISOR, `112` VENDOR) |
| `Route` | 3 | 3 | Verified (`UDUMBIAM`: 90, `101-LATHUVADI`: 0, `J50-LATHUVADI`: 19, unassigned: 3) |
| `DailyRecord` | 146 | 146 | Verified (`71` MORNING, `75` EVENING; `2026-07-01` to `2026-07-28` IST) |
| `BankDetails` | 109 | 109 | Verified (`108` AES-256-GCM `iv:tag:cipher`, `1` empty string) |
| `SystemSettings` | 22 | 22 | Verified |
| `DpuConfiguration` | 2 | 2 | Verified |
| `McuSyncJob` | 360 | 360 | Verified (`325` FAILED AUTO, `21` CONNECTING, `14` FAILED PENDRIVE) |
| `SyncLog` | 1 | 1 | Verified |
| `UploadedFile` | 0 | 0 | Verified |
| `VendorPayment` | 0 | 0 | Verified |
| `CattleFeed` | 2 | 2 | Verified |
| `AuditLog` | 37 | 37 | Verified |

---

## 2. Structural & Referential Integrity Checks

| Check | Result | Findings |
|---|---|---|
| `PRAGMA integrity_check` | **PASS (`ok`)** | Zero B-tree or page corruption |
| `PRAGMA foreign_key_check` | **PASS (0 violations)** | All declared FKs valid |
| `User.routeId` → `Route.id` | **PASS (0 orphans)** | 3 vendors (`vend01`, `vend02`, `vend03` or unassigned) have `NULL` `routeId` |
| `Route.supervisorId` → `User.id` | **PASS (0 orphans)** | All 3 routes point to valid `SUPERVISOR` users |
| `DailyRecord.vendorId` → `User.id` | **PASS (0 orphans)** | All 146 records belong to `VENDOR` role users |
| `BankDetails.userId` → `User.id` | **PASS (0 orphans)** | 1:1 valid |
| `AuditLog.userId` → `User.id` | **PASS (0 orphans)** | All 37 rows valid |
| `CattleFeed.vendorId` → `User.id` | **PASS (0 orphans)** | Both rows valid |
| `McuSyncJob.dpuConfigId` → `DpuConfiguration.id` | **PASS (0 orphans)** | Valid |

---

## 3. Financial & Field Precision Checks

| Metric | SQLite Baseline Value | Consistency Check |
|---|---:|---|
| Total Milk Quantity (`SUM(DailyRecord.quantity)`) | `1470.06` L (`709.86` M + `760.20` E) | 0 rows with `quantity <= 0` |
| Total Milk Amount (`SUM(DailyRecord.totalPrice)`) | `59403.482` (`28646.287` M + `30757.195` E) | **0 rows** differ from `quantity * (baseRate + qualityBonus)` by `> 0.05` |
| Invalid Measurements (`fat < 0`, `snf < 0`, `baseRate < 0`) | **0 rows** | All measurements in valid range |
| Cattle Feed Total (`SUM(CattleFeed.totalPrice)`) | `1620.00` | Consistent |
| Encrypted Bank Accounts | `108` formatted `iv:authTag:ciphertext` | 1 row (`UDUMBIAM-Vendor045`) has `bankName: "Pending"`, `ifscCode: ""`, `accountNumber: ""` (`EMPTY`, not unencrypted plaintext) |

> [!IMPORTANT]
> **Encryption Key Preservation Warning:** `server/.env` currently defines `JWT_SECRET` and does **not** define `BANK_DATA_ENCRYPTION_KEY`. Per `server/utils/crypto.js` line 13, AES-256-GCM bank encryption fell back to `sha256(JWT_SECRET)`. During PostgreSQL cutover, you **must either keep the exact same `JWT_SECRET` or explicitly set `BANK_DATA_ENCRYPTION_KEY` to the SHA-256 hex digest of the current key**; otherwise the 108 encrypted bank account rows will become unreadable.

---

## 4. Non-Unique Business Fields Discovered

1. **`User.memberId` is NOT globally unique:** `19` numeric `memberId` values (`1, 3, 4, 5, 6, 7, 8, 10, 15, 16, 20–28`) exist on **two different routes** (`UDUMBIAM` and `J50-LATHUVADI`), e.g. `UDUMBIAM-Vendor001` and `J50LATHU-Vendor001` both have `memberId = "1"`. **Action:** Do **not** add `@unique` on `User.memberId`; if indexed, use `@@unique([routeId, memberId])` or non-unique `@@index([memberId])`.
2. **`User.contact` is NOT unique:** `3` phone numbers are shared between pairs of users (`UDUMBIAM-Vendor039`/`083`, `UDUMBIAM-Vendor044`/`045`, and `sup01`/`UDUMBIAM-Vendor002`). **Action:** Do **not** add `@unique` on `User.contact`.
3. **Milk Collection Date+Shift Duplicates:** See [DUPLICATE_RECORD_REPORT.md](file:///d:/college%20projects/personal%20project/audit/DUPLICATE_RECORD_REPORT.md) — **30 vendor/day/shift groups (120 rows)** exist for `vend01`, `vend02`, `vend03`!
