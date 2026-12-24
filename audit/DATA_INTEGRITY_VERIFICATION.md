# Data Integrity Verification Report

**Active Production Database:** `milkflow` (Self-hosted PostgreSQL 17.12 on `127.0.0.1:5432`)  
**Read-Only Baseline File:** `scratch/milkflow_baseline.json` (captured `2026-12-24T07:08:17.372Z` before optimizations)  
**Verification Method:** Post-optimization read-only row count, primary-key SHA-256 checksum (`ids.join(',')`), and financial aggregate comparison via `verify_endpoints_and_baseline.js`.

---

## 1. Table Counts & Checksum Comparison

| Model | Baseline Count | Final Count | PK SHA-256 Checksum Match |
|---|---:|---:|---|
| `User` | 145 | 145 | **IDENTICAL** (`cdcb4d585cf9305fe367fa566db071b64bb5a6335412083f6922f1d52427eb12`) |
| `Route` | 3 | 3 | **IDENTICAL** (`e1b370c90ba0834607d205ca072492783a3b3d5c281282e7b45b52bc3982b56d`) |
| `DailyRecord` | 106 | 106 | **IDENTICAL** (`732a7b59a2a3c87657b0c34401c3c6943f11a3d6cd458e7640970c0ddecf6496`) |
| `BankDetails` | 138 | 138 | **IDENTICAL** (`15784dfc52a59645318fc5cdbb162e5cdddedce2b0ed001a9c28329f4b9e0458`) |
| `SystemSettings` | 22 | 22 | **IDENTICAL** (`e60267057df084fe8f3b505b2d005eb669b5ac154136a85addfc381e1b9469fe`) |
| `DpuConfiguration` | 2 | 2 | **IDENTICAL** (`07b5f2c2ca8416d0b717fe11120233bddbe97b71cf84a46309c766a0d7ae7c6a`) |
| `McuSyncJob` | 360 | 360 | **IDENTICAL** (`7a3bdbf360108e5747bd97b1bffc51b35fb653047a2cf012468c4b19febe95df`) |
| `SyncLog` | 1 | 1 | **IDENTICAL** (`a44cbecb3374d9da648cf9dbf50a450cc12af2922fc53ba14ba9e36a572a2598`) |
| `UploadedFile` | 0 | 0 | **IDENTICAL** (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) |
| `VendorPayment` | 0 | 0 | **IDENTICAL** (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) |
| `CattleFeed` | 2 | 2 | **IDENTICAL** (`e7802e9bdb61632cc10ad5d23e285a074d66743671c6329dc281e6e42b014592`) |
| `AuditLog` | 44 | 44 | **IDENTICAL** (`f7b2cb703ea9337dcd09a34ae8406fc51441bf40ca1ad25a49989181493bb6c9`) |

---

## 2. Financial Aggregate Verification

| Metric | Baseline | Final Production State | Status |
|---|---:|---:|---|
| Total Milk Quantity (`DailyRecord._sum.quantity`) | `1085.45` L | `1085.45` L | **MATCH** |
| Gross Milk Earnings (`DailyRecord._sum.totalPrice`) | `43345.60250000001` | `43345.60250000001` | **MATCH** |
| Total Cattle Feed Deductions (`CattleFeed._sum.totalPrice`) | `1620` | `1620` | **MATCH** |

**Result:** **Production Integrity 100% UNCHANGED.** Zero records added, deleted, or modified in `milkflow`.
