# SQLite Pre-Migration Backup & Verification Report

**Backup Timestamp:** `2026-12-04_11-54-39` (Project Folder — Primary Local Backup) & `2026-12-04_11-19-40` (Secondary `E:\` Copy)  
**Backup Method:** Python 3.13 `sqlite3.Connection.backup()` (SQLite Online Backup API against read-only `?mode=ro` source connection while Node/Java processes are stopped)  
**Source Database:** `d:\college projects\personal project\server\prisma\milkvendor.db` (`303,104` bytes)  
**Primary Backup Location (per user confirmation):** `d:\college projects\personal project\MilkFlow-Backups\pre-migration\2026-12-04_11-54-39\` (excluded from Git via `.gitignore`)  
**Secondary Off-Workspace Copy:** `E:\MilkFlow-Backups\pre-migration\2026-12-04_11-19-40\`

---

## 1. Backup Directory Structure Created

```text
d:\college projects\personal project\MilkFlow-Backups\
  pre-migration\
    2026-12-04_11-54-39\
      database\milkvendor.db
      prisma\{schema.prisma, debug.prisma, sqlite.prisma}
      configuration\
        root.env.example, client.env.example, server.env.example
        root.package.json, server.package.json, client.package.json
        mcu.application.properties, supabase.schema.sql
        protected\server.env   <-- ACL restricted via Windows icacls (owner + SYSTEM only)
      uploaded-files\All_Vendors_Credentials.xlsx
      verification\
        checksums.sha256
        backup_verification.json
        restore_test.db        <-- Isolated restore verification database
  postgresql\{daily, shift-wise, weekly, monthly}\
  recovery\
  logs\
```

---

## 2. Integrity & Checksum Verification

- **Backup `PRAGMA integrity_check`:** `ok`
- **Backup `PRAGMA quick_check`:** `ok`
- **Backup `PRAGMA foreign_key_check`:** `[]` (0 violations)
- **Restored Test DB (`restore_test.db`) `PRAGMA integrity_check`:** `ok`
- **SHA-256 Checksum File:** `E:\MilkFlow-Backups\pre-migration\2026-12-04_11-19-40\verification\checksums.sha256` (14 files hashed; no secret values logged).

### SHA-256 Checksums (Non-Secret File Inventory)

| File | Size (Bytes) | SHA-256 |
|---|---:|---|
| `database\milkvendor.db` | 303,104 | `c3572a8a77f68ea98e144da61e115aa0f90d86356eb7c1c2c21e1ed1b9804c15` |
| `prisma\schema.prisma` | 8,862 | `ee699d0ee1bd3b7c469f835036c39bebf91fd9350d623be78ff065768a37a9fe` |
| `prisma\debug.prisma` | 227 | `936889a8a54405ed5536704508932e485a8d7fabcf29dc4c8b7ab41c63959ba9` |
| `prisma\sqlite.prisma` | 172 | `f2197d1c9fa34c3146b2e448fd630db4247a1c7af3c14551285d513757c9ae21` |
| `uploaded-files\All_Vendors_Credentials.xlsx` | 65,996 | `d244369858f66653274aaaa7816095e41ba446a093ed7ac5bb0e080d81ec9a32` |
| `configuration\protected\server.env` | 137 | `0bbf6df90cb6b30174bc0b7da40ab23f8ee9c0f013cef348c21f79e315c5a1e7` |
| `configuration\supabase.schema.sql` | 12,208 | `b20ac6b04bfeab7d92b2e49296fd4414fcedf61e635f5625d48dcdbd30d41459` |
| `configuration\mcu.application.properties` | 387 | `db7856e50f8317bb6168818d479d1d722063ca59b196963b4c14111c54a0dfad` |

*(Full 14-file manifest saved in `verification\checksums.sha256`.)*

---

## 3. Isolated Restore Verification Results

Restored `database\milkvendor.db` into `verification\restore_test.db` using `sqlite3.Connection.backup()` and verified 100% parity:

| Table | Source Count | Backup Count | Restored Test Count | Match |
|---|---:|---:|---:|---|
| `User` | 116 | 116 | 116 | PASS |
| `Route` | 3 | 3 | 3 | PASS |
| `DailyRecord` | 146 | 146 | 146 | PASS |
| `BankDetails` | 109 | 109 | 109 | PASS |
| `SystemSettings` | 22 | 22 | 22 | PASS |
| `DpuConfiguration` | 2 | 2 | 2 | PASS |
| `McuSyncJob` | 360 | 360 | 360 | PASS |
| `SyncLog` | 1 | 1 | 1 | PASS |
| `UploadedFile` | 0 | 0 | 0 | PASS |
| `VendorPayment` | 0 | 0 | 0 | PASS |
| `CattleFeed` | 2 | 2 | 2 | PASS |
| `AuditLog` | 37 | 37 | 37 | PASS |

- **Milk Quantity Total (`DailyRecord.quantity`):** Source `1470.06` L = Restored `1470.06` L (**EXACT MATCH**)
- **Milk Earnings Total (`DailyRecord.totalPrice`):** Source `59403.482` = Restored `59403.482` (**EXACT MATCH**)
- **Backup Verdict:** **VERIFIED & RESTORABLE**
