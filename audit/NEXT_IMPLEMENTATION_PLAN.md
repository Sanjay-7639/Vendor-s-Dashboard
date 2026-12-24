# Next Implementation Plan & Production Roadmap

## 1. Strategic Approach

The existing **Vendor, Supervisor, Route, Cattle Feed, Bank/IFSC, and Universal File Parser** modules are well-structured and should **NOT** be rebuilt. Instead, development should focus on:
1. **Immediate Hardening & Bug Fixes** (closing security/RBAC holes and fixing broken endpoints).
2. **Software-Complete Reporting, 10-Day Settlement, Payment Management & Sync UI** (all developable immediately without waiting on MCU hardware).
3. **Hardware-Gated MCU / GSM / `.eip` Integration** (completed cleanly once protocol specs and AES key are supplied).
4. **Testing, Lint Cleanup & Production Deployment** (followed by Bill Printing once the final bill format is provided).

---

## 2. Recommended Execution Sequence

### Stage 1: Critical Fixes & Hygiene (Immediate — 2 to 3 Days)
*No user input or hardware required.*
1. **Security Fix (`server/middleware/auth.js`, `authController.js`):** Remove `jwt.decode` fallback so invalid/expired tokens always return `401`. Unify JWT secret handling.
2. **Strict Read-Only Vendor RBAC (`server/routes/records.js`, `recordController.js`, `routes/bank.js`):** Remove `VENDOR` from `POST /api/records` and restrict `PUT /api/bank` to `ADMIN`/`SUPERVISOR`.
3. **Fix Broken Code & Drift:**
   - Fix `User.milkRecords` → `User.records` in `server/controllers/routeController.js`.
   - Unify pricing calculation keys across `recordController.js`, `dpuValidationService.js`, `externalDriveService.js`, `PendriveImportModal.jsx`, and `AdminSettings.jsx`.
   - Fix `mcuTcpClient.js` line 210 (`baseRate` & `qualityBonus` omitted on `DailyRecord` create).
   - Remove hardcoded `http://localhost:5000` URLs in `AdminDashboard.jsx`, `AdminReports.jsx`, `McuImport.jsx`, and `BulkVendorImport.jsx`.
   - Resolve port `5000` collision between `server/index.js` and `mcu-service/MockEverestDpuServer.java` (e.g., move mock DPU port to `5001`).

### Stage 2: Parallel Feature Completion (Immediate — 1 to 2 Weeks)
Can be developed in **two parallel workstreams**:

- **Workstream A — Payments, 10-Day Settlements & Full Reports UI:**
  1. Add DB unique constraint / `machineRecordId` to `DailyRecord` (`schema.prisma`).
  2. Build `paymentController.js` + `/api/payments` routes using the existing `VendorPayment` model, plus `SettlementReport` model and automatic 10-day settlement cron job (1st–10th, 11th–20th, 21st–end of month, deducting cattle feed & prior advances).
  3. Upgrade `AdminReports.jsx` (and Supervisor report access) to wire all `/api/reports/*` endpoints: Shift (Morning/Evening), Daily, 10-Day Settlement, Monthly, Payment, Route Collection, Individual Vendor Ledger, and structured CSV/Excel exports.

- **Workstream B — Synchronization Center & Progress Telemetry Upgrade:**
  1. Enable `/admin/sync` (or `/mcu-sync`) for **both Admin and Supervisor** in `App.jsx` and `DashboardLayout.jsx`.
  2. Add Date + Shift (`MORNING` / `EVENING` / `BOTH`) selection controls and **independent green progress bars per shift** displaying live download speed, transferred bytes, and total bytes.
  3. Upgrade backend progress stream (SSE or rich `/api/mcu/progress` per-shift state) and retire the simulated `syncController.js` stub.
  4. Wire `eipImportService.js` into `mcuController.js` and improve `memberId` / route-scoped Vendor ID mapping.

### Stage 3: MCU Hardware, GSM/GPRS & `.eip` Integration (Hardware-Dependent — 1 to 2 Weeks)
*Starts as soon as Everest MCU specs/keys are provided.*
1. Configure `EVEREST_DPU_AES_KEY` and verify `eipRecordParser.js` 64B/160B/80B binary byte offsets against a real sample decrypted record.
2. Implement the actual **Everest MCU live communication gateway** (GSM/GPRS push/pull server or AT-command modem, plus LAN TCP/Wi-Fi if supported by the physical device).
3. Test end-to-end live download from the physical MCU through validation, deduplication, auto vendor mapping, and dashboard updates.

### Stage 4: Testing, Bill Printing & Production Deployment (1 Week)
1. Fix all 66 frontend ESLint errors & 6 warnings.
2. Add Supertest API integration tests (Auth, RBAC, Records, Reports, 10-Day Settlement, MCU Import) and Playwright/React smoke tests.
3. **Bill Printing (when format is provided):** Implement the exact A4/thermal bill layout in `PrintableVendorStatement.jsx` (and ESC/POS if thermal printing is required).
4. Finalize DB strategy (SQLite vs Supabase PostgreSQL), populate production `.env`, enable automated backups, and deploy.

---

## 3. Information & Assets Required From You

To unblock P0/P1/P2 hardware and specification items, please provide:

1. **Everest MCU / DPU Hardware Details:**
   - Exact Everest DPU model number & user/communication manual.
   - Supported connectivity interfaces on your physical machine (GSM/GPRS SIM module, Ethernet RJ45, Wi-Fi, RS-232 serial, or USB pendrive only).
   - Whether the MCU pushes data to a server IP/URL over GPRS, or listens for incoming TCP/AT commands.
2. **Everest `.eip` Encryption & Sample Data:**
   - The 16-byte AES-128 key (`EVEREST_DPU_AES_KEY`) from Everest Instruments (or a pair of encrypted `.eip` + matching plaintext export from Everest PC software so byte offsets can be verified).
3. **10-Day Settlement Business Rules:**
   - Confirm exact 10-day cycle boundaries (e.g., Days `1–10`, `11–20`, `21–End of Month`) and whether Cattle Feed deductions are subtracted automatically on every 10-day settlement.
4. **Bill Printing Format:**
   - Sample image, PDF, or layout specification of the printed vendor bill (A4 vs 80mm/58mm thermal receipt, required columns, headers, and signatures).
5. **Production Deployment Target:**
   - Whether production will run **on-premise/local PC** (SQLite + local LAN) or **cloud** (Supabase PostgreSQL + hosted backend/frontend), and whether GSM/GPRS requires a public static IP/domain.

---

## 4. Estimated Remaining Effort Summary

| Workstream | Estimated Effort | Can Start Now? |
|---|---:|---|
| Stage 1: Security, RBAC & Bug Fixes | 2–3 days | Yes |
| Stage 2A: Payments, 10-Day Settlement & Reports UI | 6–8 days | Yes |
| Stage 2B: Sync Center UI, Shift Progress & Telemetry | 3–4 days | Yes |
| Stage 4 (Partial): ESLint Cleanup & Integration Tests | 4–5 days | Yes |
| Stage 3: Real MCU / GSM / `.eip` Hardware Integration | 5–10 days | Blocked on Hardware/Specs |
| Stage 4 (Final): Bill Printing & Cloud/Prod Deployment | 4–6 days | Blocked on Bill Format & Hosting Choice |
| **Total Estimated Remaining Effort** | **~4–6 weeks** (1 developer, ~2.5–3.5 weeks with parallel workstreams) | — |
