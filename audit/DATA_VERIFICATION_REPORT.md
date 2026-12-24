# Data Verification Report (SQLite vs. Production PostgreSQL `milkflow`)

**Verified On:** 2026-12-24 (`node server/scripts/verify-migration.js --target=production`)  
**Source Snapshot:** Pre-cutover SQLite snapshot (`303,104` bytes, `PRAGMA integrity_check = ok`, SHA-256 `c3572a8a77f68ea98e144da61e115aa0f90d86356eb7c1c2c21e1ed1b9804c15`)  
**Target:** Production `milkflow` on `127.0.0.1:5432`

---

## 1. Record-Level & Cryptographic Parity Checks (`"passed": true`)

| Verification Check | SQLite Result | PostgreSQL (`milkflow`) Result | Status |
|---|---|---|---|
| **All 12 tables row count & PK SHA-256** | `116+3+146+109+22+2+360+1+0+0+2+37` | Exact match (`0` difference on all 12 tables) | **PASS** |
| **`User` full field parity** (IDs, roles, vendor codes, bcrypt password hashes) | `1` ADMIN, `3` SUPERVISOR, `112` VENDOR | `1` ADMIN, `3` SUPERVISOR, `112` VENDOR | **PASS** (`userFullParity: true`) |
| **`BankDetails` ciphertext parity** (`iv:tag:cipher` intact) | `109` rows | `109` rows | **PASS** (`bankCiphertextParity: true`) |
| **Live AES-256-GCM bank account decryption** | — | `108` decrypted OK, `0` failed (`1` `Pending` placeholder) | **PASS** |
| **`DailyRecord` deterministic row checksum** | `146` rows | `146` rows | **PASS** (`dailyRecordChecksumMatch: true`) |
| **`DailyRecord` total milk quantity** | `1470.06` L | `1470.06` L | **PASS** (`match: true`) |
| **`DailyRecord` total milk amount** | `59403.482` | `59403.482` | **PASS** (`match: true`) |
| **Shift distribution (`MORNING` / `EVENING`)** | `71` MORNING / `75` EVENING | `71` MORNING / `75` EVENING | **PASS** |
| **`CattleFeed` total deduction amount** | `1620` (`2` rows) | `1620` (`2` rows) | **PASS** (`match: true`) |
| **`Route` vendor counts** | `101-LATHUVADI`: `0`, `J50-LATHUVADI`: `19`, `UDUMBIAM`: `90` | `101-LATHUVADI`: `0`, `J50-LATHUVADI`: `19`, `UDUMBIAM`: `90` | **PASS** |
| **Foreign key integrity (`milkflow_restore_test`)** | `0` violations | `0` broken `DailyRecord -> User` FKs | **PASS** |
