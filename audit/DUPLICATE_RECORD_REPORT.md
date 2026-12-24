# Duplicate Record Report (Pre-Migration)

**Inspection Date:** 2026-12-04  
**Source:** `server/prisma/milkvendor.db`

---

## 1. Milk Collection (`DailyRecord`) Duplicate Analysis

Checked `DailyRecord` (146 total rows) for duplicates across three definitions:

| Duplicate Rule | Matching Groups | Total Rows Involved | Excess Rows |
|---|---:|---:|---:|
| **Exact Match** (`vendorId + exact timestamp + shift + quantity`) | **0** | 0 | 0 |
| **Same Vendor + UTC Calendar Day + Shift** | **30** | **120** | **90** |
| **Same Vendor + IST Calendar Day + Shift** | **30** | **120** | **90** |

### Root Cause of the 120 Overlapping Rows

Every single one of the 30 duplicate groups belongs to the 3 seeded test vendors (`vend01`, `vend02`, `vend03`) between **`2026-07-24` and `2026-07-28` (IST)**:
- Each of `vend01`, `vend02`, and `vend03` has **4 records per day per shift** (`3 vendors × 5 days × 2 shifts = 30 groups × 4 records = 120 rows`), with randomized quantities (e.g., `vend01` on `2026-07-24 EVENING`: `11.89 L`, `9.70 L`, `11.44 L`, `5.95 L`).
- **Evidence:** `server/seed.js` lines 81–103 loops over `[vend1, vend2, vend3]` for the last 5 days and calls `prisma.dailyRecord.create()` unconditionally, so running `node seed.js` 4 times created 4 independent sets of records for those dates!
- The remaining **26 rows** (`146 - 120 = 26`) in `DailyRecord` have **zero** same-vendor/same-day/same-shift duplicates.

---

## 2. Vendor & User Duplicate Analysis

| Field | Duplicate Count | Details |
|---|---:|---|
| `User.userId` | **0** | Enforced by `User_userId_key` unique index (116 unique values) |
| `User.memberId` | **19 values (38 rows)** | Shared across routes (`UDUMBIAM` vs `J50-LATHUVADI`) for member numbers `1, 3–8, 10, 15, 16, 20–28` |
| `User.contact` | **3 values (6 rows)** | Shared phones: `75******01` (`UDUMBIAM-Vendor039`, `083`), `94******33` (`UDUMBIAM-Vendor044`, `045`), `95******27` (`sup01`, `UDUMBIAM-Vendor002`) |

---

## 3. Impact on PostgreSQL Schema & Migration

1. **Migration of Existing Data:** Because `DailyRecord.id` is unique across all 146 rows, migrating the existing table as-is into PostgreSQL will succeed **if no new `(vendorId, collectionDate, shift)` unique constraint is applied yet**.
2. **Blocking Question Before Adding a Composite Unique Constraint:**
   - Do business rules strictly forbid a vendor from delivering **twice in the same shift on the same day** (e.g., two cans / two weighings in one morning shift), OR can a vendor legitimately have multiple deliveries per shift?
   - Note that `recordController.createRecord` currently blocks >1 record per vendor per calendar day per shift (`409 Duplicate Record Error`), whereas `dpuValidationService.js` only flags a duplicate if `quantity` is also within `±0.05 L`.
   - If you want a strict `1 record per vendor per date per shift` database constraint in PostgreSQL, we **must first decide what to do with the 90 duplicate seeded rows on `vend01`/`vend02`/`vend03`** (keep untouched without DB constraint, or archive/clean test seed duplicates after your explicit approval).
   - **No records have been modified or deleted.**
