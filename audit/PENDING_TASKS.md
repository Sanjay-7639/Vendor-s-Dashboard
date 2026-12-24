# Prioritized Pending Tasks & Blockers

Each task is categorized by priority (`P0`–`P3`) and tagged as **Immediate** (can be started right away with no user/hardware input) or **Requires User Input / Hardware**.

---

## P0 — Critical Blockers (Security, Broken Functionality & Core Hardware Gaps)

### 1. Remove `jwt.decode` Signature-Bypass Fallback in Auth Middleware
- **Affected Module:** Authentication & RBAC (`server/middleware/auth.js`, `server/controllers/authController.js`)
- **Current Status:** BROKEN / SECURITY VULNERABILITY (`jwt.verify` failure falls back to unverified `jwt.decode(token)`)
- **Required Implementation:** Remove `jwt.decode(token)` fallback; reject invalid/expired tokens with `401`; unify fallback JWT secret or require `JWT_SECRET` env var.
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 2 hours
- **Expected Outcome:** Forged or expired tokens are strictly rejected with HTTP 401.

### 2. Enforce Strictly Read-Only Access for Vendor Role
- **Affected Module:** RBAC, Milk Records, Bank Details (`server/routes/records.js`, `server/controllers/recordController.js`, `server/routes/bank.js`)
- **Current Status:** PARTIALLY IMPLEMENTED (Vendors can `POST /api/records` and `PUT /api/bank` at API level)
- **Required Implementation:** Restrict `POST /api/records` to `['ADMIN', 'SUPERVISOR']`, apply `vendorScope` consistently, and restrict `PUT /api/bank` to `['ADMIN', 'SUPERVISOR']` (or admin-only per UI notice).
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 2–3 hours
- **Expected Outcome:** `VENDOR` role has strictly read-only access to own records and bank info across API & UI.

### 3. Obtain Everest MCU Protocol Specification, Firmware AES Key & Connectivity Mode
- **Affected Module:** Everest MCU Communication, `.eip` Decryption, GSM/GPRS (`server/services/eipDecryptor.js`, `eipRecordParser.js`, `mcuTcpClient.js`)
- **Current Status:** BLOCKED
- **Required Implementation:** Confirm exact Everest DPU model, whether it supports GSM/GPRS push/pull, Wi-Fi, or Ethernet TCP, obtain the live wire protocol + `EVEREST_DPU_AES_KEY` (16-byte AES-128 key) and sample decrypted `.eip` output to validate byte offsets.
- **Dependencies:** **Requires User Input / Hardware Documentation**
- **Estimated Effort:** External dependency + 5–10 days integration once received
- **Expected Outcome:** Verified communication with physical Everest MCU and accurate `.eip` decryption.

### 4. Implement GSM/GPRS Gateway & Wire Live MCU Data Ingestion
- **Affected Module:** GSM/GPRS Connectivity & MCU Gateway (`server/services/`)
- **Current Status:** NOT STARTED / BLOCKED
- **Required Implementation:** Implement GPRS TCP/HTTP/MQTT receiver (if MCU pushes over GPRS) or GSM modem/TCP dial-in client (if system polls MCU), wire `eipImportService.js` into `mcuController.js`, fix `mcuTcpClient.js` missing `baseRate`/`qualityBonus` in `prisma.dailyRecord.create()`, and resolve port `5000` conflict with `mcu-service`.
- **Dependencies:** P0 #3 (MCU protocol & GSM capability confirmation) — **Requires User Input / Hardware**
- **Estimated Effort:** 4–7 days
- **Expected Outcome:** End-to-end live ingestion from Everest MCU into database.

### 5. Add Database-Level Duplicate Prevention & `machineRecordId` Tracking
- **Affected Module:** Database Schema & Ingestion (`server/prisma/schema.prisma`, `mcuTcpClient.js`, `dpuValidationService.js`)
- **Current Status:** PARTIALLY IMPLEMENTED (app-level check only; no DB unique constraint)
- **Required Implementation:** Add `machineRecordId String? @unique` (or composite unique `(vendorId, dateNormalized, shift)` / source tracking) in `DailyRecord`, migrate SQLite + `supabase/schema.sql`, and enforce duplicate rejection on all ingest paths (`uploadCommit`, `externalDriveService`, `mcuTcpClient`).
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 1 day
- **Expected Outcome:** Duplicate milk collection entries are impossible at both API and DB layers.

---

## P1 — Essential Functionality (Required Core Features)

### 6. Grant Supervisors Access & Upgrade MCU Synchronization Center
- **Affected Module:** MCU Synchronization Center, Live Download Progress, Shift-Wise Fetching (`client/src/App.jsx`, `DashboardLayout.jsx`, `AdminSync.jsx`, `mcuController.js`, `mcuTcpClient.js`)
- **Current Status:** PARTIALLY IMPLEMENTED
- **Required Implementation:**
  - Allow `SUPERVISOR` access to `/admin/sync` (or `/mcu-sync`) in `App.jsx` & `DashboardLayout.jsx`.
  - Add **Date** and **Shift (Morning / Evening / Both)** selectors to Synchronization Center.
  - Render **independent green progress bars per shift** displaying live download speed (KB/s), transferred size, total size, and percentage via streamed/chunked progress telemetry (or SSE/WebSocket).
  - Remove or merge unused simulated `syncController.js` (`/api/sync/*`).
- **Dependencies:** P0 #4 for real byte-level MCU telemetry; UI + progress tracking architecture can start **Immediately**
- **Estimated Effort:** 3–4 days
- **Expected Outcome:** Admin and Supervisor share a full-featured shift-wise sync dashboard.

### 7. Build Payment Management & Automatic 10-Day Settlement Engine
- **Affected Module:** Payment Management, Automatic 10-Day Reports (`server/prisma/schema.prisma`, `server/controllers/`, `client/src/components/`)
- **Current Status:** NOT STARTED / PARTIALLY IMPLEMENTED (`VendorPayment` has 0 rows; `10day` is manual query only)
- **Required Implementation:**
  - Create `SettlementReport` model (or cycle records for 1–10, 11–20, 21–end of month) and `paymentController` + `/api/payments` routes.
  - Add automatic scheduler job to generate 10-day settlement reports (Gross Milk Earnings − Cattle Feed Deductions − Prior Payments = Net Payable).
  - Build Admin/Supervisor Payment & 10-Day Settlement UI + Vendor read-only settlement view.
- **Dependencies:** Confirmation of exact 10-day cycle dates (e.g., 1–10, 11–20, 21–end) & cattle-feed deduction netting rules (can build standard cycle **Immediately**, confirm rules with user)
- **Estimated Effort:** 4–5 days
- **Expected Outcome:** Automated 10-day settlements and accurate vendor payment balances (replacing `totalDue: 0` placeholder).

### 8. Wire Shift, Daily, Payment, Monthly, and Individual Reports in Frontend
- **Affected Module:** Reports & Analytics (`client/src/components/Admin/AdminReports.jsx`, `server/controllers/reportController.js`)
- **Current Status:** PARTIALLY IMPLEMENTED (Backend endpoints exist; frontend doesn't call them)
- **Required Implementation:** Add report tabs in `AdminReports.jsx` (Shift Morning/Evening, Daily, 10-Day, Monthly, Payment, Route Collection, Individual Vendor Ledger) calling `reportService.js`, plus route-scoping for Supervisor access to reports.
- **Dependencies:** P1 #7 (for net payment figures) — **Immediate**
- **Estimated Effort:** 3 days
- **Expected Outcome:** All backend report types are usable and exportable in the UI.

### 9. Fix Broken `getRouteSummary` & Unify Milk Pricing Settings
- **Affected Module:** Route Management, Milk Collection Records, System Settings (`server/controllers/routeController.js`, `recordController.js`, `dpuValidationService.js`, `AdminSettings.jsx`)
- **Current Status:** BROKEN (`getRouteSummary` uses `milkRecords` instead of `records`; pricing keys diverge)
- **Required Implementation:** Change `milkRecords` → `records` in `routeController.js` line 70; standardize rate calculation across `recordController.js`, `dpuValidationService.js`, `externalDriveService.js`, `PendriveImportModal.jsx`, and `AdminSettings.jsx`.
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 0.5–1 day
- **Expected Outcome:** Route summary analytics return real data and milk rate edits in Settings apply everywhere consistently.

### 10. Clean Up `Vendor` ID Mapping for Route-Prefixed Codes (`R01-Vendor001` vs `memberId`)
- **Affected Module:** Automatic Vendor ID Mapping (`server/services/dpuValidationService.js`, `mcuTcpClient.js`, `externalDriveService.js`)
- **Current Status:** PARTIALLY IMPLEMENTED
- **Required Implementation:** Support matching by `userId`, `memberId` (scoped by DPU/route when multiple routes share `1, 2, 3`), and flag ambiguous numeric IDs before DB insert.
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 1 day
- **Expected Outcome:** Accurate zero-ambiguity auto-mapping across multi-route dairies.

---

## P2 — Important Improvements (Quality, Testing, Deployment & Deferred Bill Printing)

### 11. Finalize Official Bill Printing Format & Thermal Printer Integration
- **Affected Module:** Bill Printing (`client/src/components/Vendor/PrintableVendorStatement.jsx`, `AdminSettings.jsx`)
- **Current Status:** DEFERRED
- **Required Implementation:** Implement exact bill template and optional 58mm/80mm thermal ESC/POS print layout once user supplies the required format.
- **Dependencies:** **Requires User Input** (bill format template)
- **Estimated Effort:** 2–3 days
- **Expected Outcome:** Production-ready dairy settlement bill printing.

### 12. Fix Frontend ESLint Errors & Remove Hardcoded `localhost:5000` URLs
- **Affected Module:** Frontend & Deployment (`client/src/components/**`)
- **Current Status:** PARTIALLY IMPLEMENTED (66 ESLint errors; 4 components hardcode `http://localhost:5000`)
- **Required Implementation:** Route all API calls through `client/src/services/api.js` (`VITE_API_BASE_URL`), fix all 66 ESLint errors and 6 warnings, and configure code-splitting for the 697 kB bundle.
- **Dependencies:** None — **Immediate**
- **Estimated Effort:** 1–2 days
- **Expected Outcome:** Clean `npm run lint`, environment-agnostic builds, and ready for staging deployment.

### 13. Build Real Backend Integration & Frontend E2E Test Suite
- **Affected Module:** Testing (`server/`, `client/`)
- **Current Status:** PARTIALLY IMPLEMENTED (`npm test` fails; existing tests use mocks)
- **Required Implementation:** Add Supertest/Node test runner tests against an isolated test SQLite DB for auth, RBAC, duplicate detection, pricing, reports, and 10-day settlements; add Vitest/Playwright smoke tests for the 3 role dashboards.
- **Dependencies:** P0 #1, P0 #2, P0 #5, P1 #9 — **Immediate**
- **Estimated Effort:** 3–4 days
- **Expected Outcome:** Verifiable automated regression safety net.

### 14. Production Database & Deployment Hardening
- **Affected Module:** Database Integration & Deployment (`server/.env`, `supabase/schema.sql`, `mcu-service/`)
- **Current Status:** NOT STARTED
- **Required Implementation:** Decide primary DB strategy (managed PostgreSQL/Supabase via Prisma vs SQLite local), populate `.env` secrets, add automated DB backups (`BACKUP` settings), configure reverse proxy/PM2/Docker, and eliminate `server` vs `mcu-service` port `5000` conflict.
- **Dependencies:** Hosting & DB choice — **Requires User Input** (hosting preference)
- **Estimated Effort:** 2–3 days
- **Expected Outcome:** Reproducible production deployment.

---

## P3 — Optional Enhancements

### 15. Wire Remaining Passive System Settings (`SECURITY`, `BACKUP`, `REPORT`)
- **Affected Module:** System Settings (`server/controllers/settingsController.js`)
- **Current Status:** PARTIALLY IMPLEMENTED
- **Required Implementation:** Connect `jwt_expiry_hours`, `max_login_attempts` lockout, automated backup scheduler, and dynamic report header/footer/logo in `PrintableVendorStatement` & exports.
- **Dependencies:** P1 #8, P2 #14 — **Immediate**
- **Estimated Effort:** 2–3 days
- **Expected Outcome:** Every setting tab actively governs runtime behavior.

### 16. Implement Forgot-Password UI & Secure Token Delivery
- **Affected Module:** Authentication (`client/src/components/Login/Login.jsx`, `server/controllers/authController.js`)
- **Current Status:** PARTIALLY IMPLEMENTED (backend returns `resetToken` directly in HTTP response)
- **Required Implementation:** Stop returning `resetToken` directly in unauthenticated HTTP responses (send via SMS/WhatsApp/Admin approval queue) and add Reset Password UI flow.
- **Dependencies:** SMS/OTP provider if self-service — **Requires User Input** if SMS gateway used
- **Estimated Effort:** 1–2 days
- **Expected Outcome:** Secure self-service or supervisor-assisted password recovery.
