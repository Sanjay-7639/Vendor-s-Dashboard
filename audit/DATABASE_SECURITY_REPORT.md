# Database Access Security & Hardening Report

**Audit & Remediation Date:** 2026-12-04 (Re-verified 2026-12-24 after PostgreSQL 17.12-2 reinstall)

---

## 1. Security Fixes Implemented

| Issue Identified in Audit | Remediation Applied | Files Modified | Verification Result (2026-12-24) |
|---|---|---|---|
| **Critical JWT Signature Bypass:** `jwt.verify()` errors fell back to `jwt.decode()`, accepting forged/expired tokens | Removed `jwt.decode` fallback; strictly requires `jwt.verify(token, getJwtSecret())` and validates `id` + role in `{ADMIN, SUPERVISOR, VENDOR}` | `server/middleware/auth.js`, `server/controllers/authController.js` | **VERIFIED** (`test-postgres-integration.js`: invalid-sig, `alg:none`, and expired JWTs all return `401`) |
| **Inconsistent JWT Secret Fallbacks:** `auth.js` and `authController.js` had different fallback strings | Unified behind `getJwtSecret()` requiring `process.env.JWT_SECRET` (`>= 16` chars) | `server/middleware/auth.js`, `server/controllers/authController.js` | **VERIFIED** |
| **Vendor Write Access on Milk Records:** `VENDOR` role could `POST /api/records` | Restricted `POST /api/records` route to `['ADMIN', 'SUPERVISOR']` and added `403` guard inside `createRecord` | `server/routes/records.js`, `server/controllers/recordController.js` | **VERIFIED** (`VENDOR` `POST /api/records` returns `403`) |
| **Vendor Write Access on Bank Details:** `VENDOR` role could `PUT /api/bank` | Restricted `PUT /api/bank` to `['ADMIN', 'SUPERVISOR']` and added `403` guard inside `upsertBankDetails` | `server/routes/bank.js`, `server/controllers/bankController.js` | **VERIFIED** (`VENDOR` `PUT /api/bank` returns `403`) |
| **Least-Privilege PostgreSQL Roles:** App user needed isolation from schema DDL | Separated `milkflow_migrator` (`NOSUPERUSER`, schema owner) from `milkflow_app` (`SELECT/INSERT/UPDATE/DELETE` only, `NOCREATEDB`, `NOCREATEROLE`, `NOSUPERUSER`) | `server/scripts/setup-postgres.ps1` | **VERIFIED** (`milkflow_app` `CREATE TABLE` rejected with `permission denied`) |
| **AES-256-GCM Encryption Key Stability:** `BANK_DATA_ENCRYPTION_KEY` was previously unset and derived from `JWT_SECRET` | Explicitly computed and stored preserved `BANK_DATA_ENCRYPTION_KEY` in `server/.env` without altering ciphertexts | `server/scripts/setup-postgres.ps1`, `server/.env` | **VERIFIED** (`108/108` bank accounts decrypt cleanly) |
| **Credential Protection:** Secrets in `.env` and `pgpass.conf` | `MilkFlow-Backups/` added to `.gitignore`; `pgpass.conf` & backup `protected/server.env` ACL-restricted via `icacls`; no secrets printed | `.gitignore`, `server/scripts/setup-postgres.ps1` | **VERIFIED** |

---

## 2. Role Boundaries Preserved

Exactly **three roles** are enforced across Prisma, Express middleware, and React routes:
- **`ADMIN`** — Full administrative privileges
- **`SUPERVISOR`** — Route-scoped milk collection, vendor creation/updates, bank updates, file import
- **`VENDOR`** — Strictly **read-only** access scoped to `req.user.id` (`vendorScope` blocks cross-vendor `params.vendorId` and `query.vendorId` with `403`)

---

## 3. PostgreSQL Network Binding Notice

- **Windows Firewall:** No inbound Allow rule exposes port `5432` to external networks.
- **`postgresql.conf` Listen Address:** PostgreSQL 17's installer binds `0.0.0.0:5432` and `::5432` by default. Because modifying `C:\Program Files\PostgreSQL\17\data\postgresql.conf` and restarting `postgresql-x64-17` requires Administrator privileges, run this optional hardening command in an **Administrator PowerShell**:
  ```powershell
  (Get-Content "C:\Program Files\PostgreSQL\17\data\postgresql.conf") -replace "^#?listen_addresses\s*=.*", "listen_addresses = '127.0.0.1'" | Set-Content "C:\Program Files\PostgreSQL\17\data\postgresql.conf"
  Restart-Service postgresql-x64-17
  ```
