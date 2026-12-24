# MilkFlow / Vendor's Dairy Management System

Self-hosted Milk Vendor Management System built with React 19, Vite, Tailwind CSS, Node.js, Express 5, Prisma 5.22.0, PostgreSQL 17, and an Everest MCU / DPU Java Spring Boot microservice.

---

## Architecture

| Component | Directory | Technology Stack |
|---|---|---|
| **Frontend** | `client/` | React 19.2.0, Vite 7.3.1, Tailwind CSS 3.4.19, React Router 7, Axios, Lucide React |
| **Backend API** | `server/` | Node.js, Express 5.2.1, Prisma 5.22.0 (`postgresql`), JWT (`jsonwebtoken`), `bcryptjs`, AES-256-GCM bank encryption, `helmet`, `express-rate-limit` |
| **MCU Microservice** | `mcu-service/` | Java / Maven (`pom.xml`) Spring Boot service for Everest MCU/DPU communication |
| **Database** | Self-hosted | PostgreSQL 17 (`127.0.0.1:5432`, roles `milkflow_app` and `milkflow_migrator`) |
| **Audit & Docs** | `audit/` | Architecture, migration, security, verification, and recovery documentation |

---

## Environment Configuration

Copy the `.env.example` templates and set secure local credentials (never commit real `.env` files):

- Root template: `.env.example`
- Backend template: `server/.env.example`
- Frontend template: `client/.env.example`

Required server environment variables in `server/.env`:
- `DATABASE_URL` — PostgreSQL connection string using the non-superuser `milkflow_app` role
- `JWT_SECRET` — Secret used for signing and verifying JWT authentication tokens
- `BANK_DATA_ENCRYPTION_KEY` — 32-byte hex key for AES-256-GCM bank account field-level encryption
- `PORT` — Express server port (default `5000`)

---

## Self-Hosted PostgreSQL Setup & Migration

1. **Provision roles and databases** (`milkflow_migrator`, `milkflow_app`, `milkflow_staging`, `milkflow`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\server\scripts\setup-postgres.ps1
   ```
2. **Apply Prisma migrations**:
   ```powershell
   npx --prefix server prisma validate
   npx --prefix server prisma generate
   npx --prefix server prisma migrate deploy
   ```
3. **Migrate SQLite records to PostgreSQL** (supports `--dry-run` and `--target=staging|production`):
   ```powershell
   node server/scripts/migrate-sqlite-to-postgres.js --target=staging --dry-run
   node server/scripts/migrate-sqlite-to-postgres.js --target=staging
   ```
4. **Verify row counts, checksums, financial totals, and AES-256-GCM bank decryption**:
   ```powershell
   node server/scripts/verify-migration.js --target=staging
   ```

---

## Database Backups & Disaster Recovery

PowerShell scripts in `server/scripts/` manage `pg_dump` custom-format compressed backups (`.dump`), SHA-256 verification, and isolated restore testing:

- **Run manual backup**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\backup-postgresql.ps1 -BackupType manual -DatabaseName milkflow_staging
  ```
- **Verify backup integrity and SHA-256 checksum**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\verify-backup.ps1
  ```
- **Test restore into an isolated verification database (`milkflow_restore_test`)**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\restore-postgresql.ps1 -TestRestore
  ```
- **Register automated Windows Task Scheduler jobs** (`MilkFlow_PG_Backup_Daily`, `MilkFlow_PG_Backup_Weekly`, `MilkFlow_PG_Backup_Monthly_Check`):
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\server\scripts\register-backup-task.ps1
  ```

---

## Development & Verification Commands

- **Install all Node dependencies**:
  ```powershell
  npm run install:all
  ```
- **Start client & server in development mode**:
  ```powershell
  npm run dev
  ```
- **Build frontend production bundle**:
  ```powershell
  npm run build --prefix client
  ```
- **Lint frontend**:
  ```powershell
  npm run lint --prefix client
  ```
- **Run backend & parser verification scripts**:
  ```powershell
  node server/test-postgres-integration.js
  node server/test-suite-master.js
  node server/test-dpu-parser.js
  node server/test-eip-encrypted.js
  node server/test-bulk-vendor-import.js
  ```

---

## Security & Roles

- Exactly three application roles: `ADMIN`, `SUPERVISOR`, and `VENDOR`.
- Strict JWT verification (`jsonwebtoken.verify` with configured secret; no unverified token decode fallback).
- `VENDOR` users are strictly read-only for collection records and bank details (`403` enforced at both route RBAC middleware and controller level).
- Application runtime uses the least-privilege `milkflow_app` PostgreSQL role; schema DDL changes use `milkflow_migrator`.
