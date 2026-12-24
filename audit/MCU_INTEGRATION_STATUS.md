# Everest MCU Integration Status Audit

## 1. Software Readiness vs. Actual Hardware Connectivity

| Aspect | Software Readiness | Actual Hardware / Production Readiness |
|---|---|---|
| **Local TCP Socket Client** | `server/services/mcuTcpClient.js` and `mcu-service/.../TcpClientServiceImpl.java` implemented | **Not connected to real hardware.** Tested only against `MockEverestDpuServer.java`. `0/360` jobs in `milkvendor.db` succeeded. |
| **Everest `.eip` Decryption** | `server/services/eipDecryptor.js` (AES-128-CBC) & `eipRecordParser.js` implemented | **Blocked.** `EVEREST_DPU_AES_KEY` is missing; binary record byte layout is hypothesized/unvalidated; not wired into `mcuController.js`. |
| **USB Pendrive / Local File Import** | `externalDriveService.js`, `dpuParserService.js`, `McuImport.jsx`, `PendriveImportModal.jsx` implemented | Works for plaintext CSV/TXT/XLSX/JSON/XML. Fails automated extraction on real encrypted `.eip` files (shows hex diagnostic or manual entry). |
| **GSM / GPRS Communication** | Settings keys (`gsm_apn`, `gsm_username`, `gsm_password`, `gsm_enabled`) in DB/UI only | **0% implemented.** No GSM modem, AT-command handler, or GPRS server/push endpoint exists. |
| **Wi-Fi Communication** | No dedicated Wi-Fi module; generic IP TCP socket could traverse LAN Wi-Fi if MCU listens on TCP | **Unverified / Not implemented.** Real Everest MCU Wi-Fi support is unknown. |

---

## 2. Direct Answers to MCU Integration Questions

### 1. Is the communication gateway implemented?
**Partially (LAN TCP & File-Upload scaffolding only; NOT a real Everest or GSM/GPRS gateway).**
- Node.js has `server/services/mcuTcpClient.js` (TCP socket client) and `server/services/mcuScheduler.js` (30s polling loop).
- Java `mcu-service` has `TcpClientServiceImpl.java`, `DpuApiController.java`, `DpuImportService.java`, and `MockEverestDpuServer.java` — however, `mcu-service` stores imported IDs only in an in-memory `HashSet` and **never writes to SQLite or PostgreSQL**.
- `server/services/eipImportService.js` exists for decrypted `.eip` files, but is **not imported or called** by `mcuController.js` or `externalDriveService.js`.

### 2. Can the backend receive real MCU data?
- **Via USB Pendrive / Manual File Upload (Plaintext CSV/TXT/XLSX/XML/JSON):** **Yes.**
- **Via Direct Network (TCP/GSM/GPRS) from a Real Everest MCU:** **No.**
  - `mcuTcpClient.js` sends ASCII commands `PING\n` and `READ_ALL_RECORDS\n` and expects `REC|...` / `REC,...` ending in `END`. That protocol was built for `MockEverestDpuServer.java`.
  - Furthermore, `mcuTcpClient.js` line 210 (`prisma.dailyRecord.create`) omits required `baseRate` and `qualityBonus` fields from `schema.prisma`, so even valid parsed records would throw a Prisma validation error on save.
- **Via Real Encrypted `.eip` Files:** **No**, until `EVEREST_DPU_AES_KEY` is provided and `eipRecordParser.js` offsets are confirmed.

### 3. Can Admin and Supervisor initiate synchronization?
- **Backend:** Yes (`POST /api/mcu/fetch` and `POST /api/sync/start` authorize `['ADMIN', 'SUPERVISOR']`).
- **Frontend:** **Admin only** for MCU Hardware Sync (`/admin/sync` in `App.jsx` restricts `roles={['ADMIN']}` and `DashboardLayout.jsx` omits it from the Supervisor sidebar). Supervisors can currently only initiate USB Pendrive / File Import (`/mcu-import` and `PendriveImportModal`).

### 4. Is the actual Everest communication protocol known?
**No — only partially inferred from `.eip` file analysis.**
- Comments in `eipDecryptor.js` and `eipRecordParser.js` document reverse-engineered `.eip` file structure: Base64 lines of AES-128-CBC ciphertext (headers = 32B, LOG = 64B, Rate = 80B, MST = 160B) with hypothesized binary field offsets and hypothesized IV derivation (`SHA-256(deviceSerial + dateStr + shift)`).
- The **AES-128 key** (`EVEREST_DPU_AES_KEY`) is unknown, and the **live network/serial/GPRS wire protocol** of the Everest MCU is **not documented or confirmed**.

### 5. Is GSM/GPRS communication functional?
**No.**
- Only configuration fields (`gsm_apn`, `gsm_username`, `gsm_password`, `gsm_enabled`) exist in `settingsController.js` and `AdminSettings.jsx`.
- No code reads `GSM` settings, opens a serial/AT-command modem, connects via GPRS, or exposes an HTTP/TCP/MQTT webhook for an MCU pushing data over GPRS.

### 6. Is Wi-Fi communication supported by the actual MCU?
**Unknown / Unverified in codebase.**
- No hardware datasheet or Everest model specification exists in the repository.
- Software contains no Wi-Fi discovery/provisioning logic; `DpuConfiguration` assumes an IPv4 address + TCP port (which works over Ethernet or Wi-Fi *only* if the physical Everest unit actually runs a compatible TCP server on the LAN).

### 7. Is live download progress real or simulated?
**Coarse milestone tracking (TCP) + Simulated (legacy `/api/sync`).**
- `mcuTcpClient.js` updates `currentProgress` at fixed stage milestones (`0%` CONNECTING → `15%` CONNECTED → `35%` DOWNLOADING → `55%` PARSING → `75%` VALIDATING → `90%` SAVING → `100%` COMPLETED), polled every 3 seconds by `AdminSync.jsx`.
- Actual download speed (KB/s), transferred bytes, total expected bytes, and independent shift-wise green progress bars are **not implemented**.
- `syncController.js` (`/api/sync/*`) uses a 2-second `setTimeout` simulation and is disconnected from `AdminSync.jsx`.

### 8. Is shift-wise downloading implemented?
**No.**
- `AdminSync.jsx` has no date or shift selector for MCU fetch.
- `mcuTcpClient.js` sends `READ_ALL_RECORDS\n` with no date or shift filter.
- Shift (`MORNING`/`EVENING`) is only parsed *after* download from record payload or `.eip` filename (`LOG_DDMMYY_M.eip`).

### 9. Is automatic vendor mapping functional?
**Partially.**
- Works for plaintext records when `vendorUserId` matches `User.userId` (case-insensitive) or `User.id` (`dpuValidationService.js`, `externalDriveService.js`, `mcuTcpClient.js`).
- **Gaps:** `dpuValidationService` does not fall back to `User.memberId` (whereas `User.userId` can be route-prefixed like `R01-Vendor001`, while DPU machines often store numeric IDs like `1` or `101`). For encrypted `.eip` files, `PendriveImportModal` falls back to manual row-by-row dropdown mapping.

### 10. Is duplicate prevention implemented?
**Partially (application-level only; incomplete in DB & TCP path).**
- `recordController.createRecord` checks same `vendorId + shift + calendar day`.
- `dpuValidationService` & `eipImportService` check `(vendorId, shift, date, quantity ± 0.05)` against the latest 2,000–5,000 records.
- **Defects:** `schema.prisma` has **no `@unique` constraint** on `DailyRecord` and no `machineRecordId` column, so `P2002` error handling in `mcuTcpClient.js`, `mcuController.uploadCommit`, and `externalDriveService.js` never fires. Also `uploadCommit` allows `DUPLICATE`-flagged rows to be committed if selected in `McuImport.jsx`.

### 11. Has the physical MCU been successfully connected?
**No.**
- Empirical evidence from `server/prisma/milkvendor.db`:
  - `DpuConfiguration`: both entries (`127.0.0.1:5000` and `192.168.1.100:5000`) have `lastSuccessfulSync: null` and `lastRecordId: null`.
  - `McuSyncJob`: **360 total jobs** (`325` FAILED AUTO, `18` CONNECTING AUTO, `3` CONNECTING MANUAL, `14` FAILED PENDRIVE, **`0` COMPLETED**).
  - Note also that `127.0.0.1:5000` conflicts with the Node.js Express server itself, which binds port `5000`!
