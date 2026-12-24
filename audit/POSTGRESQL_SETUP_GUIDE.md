# PostgreSQL Installation & Hardening Guide (Windows)

**Status:** **PENDING USER APPROVAL & CREDENTIALS** (PostgreSQL and pgAdmin are not currently installed on this Windows PC.)

---

## 1. Recommended Version & Official Links

- **Recommended Version:** **PostgreSQL 16 (LTS)** or **PostgreSQL 17 (`17.12-2`)** — both are fully compatible with **Prisma `5.22.0`** and supported long-term on Windows x64.
- **Official EnterpriseDB (EDB) Windows Installer:**  
  https://www.enterprisedb.com/downloads/postgres-postgresql-downloads  
  *(Select **Windows x86-64** for PostgreSQL 16.x or 17.x — includes PostgreSQL Server, pgAdmin 4, Stack Builder, and Command Line Tools `psql`/`pg_dump`/`pg_restore`.)*
- **Alternative via `winget` (verified available `v1.30.310`):**
  - Server: `winget install --id PostgreSQL.PostgreSQL.17 -e`
  - pgAdmin 4: `winget install --id PostgreSQL.pgAdmin -e`

---

## 2. Storage Plan (Verified Drives)

- **Active PostgreSQL Data Directory (SSD):** Place data cluster on an **SSD partition** with adequate free space:
  - `C:\Program Files\PostgreSQL\17\data` (`C:` has `13.88 GB` free) OR **`D:\PostgreSQL\17\data`** (`D:` is also on the NVMe SSD and has **`35.56 GB` free** — **recommended** so Windows `C:` does not run low on space).
- **Backup Storage (1 TB HDD):** Currently **no 1 TB HDD is attached**. Temporary pre-migration backup is on `E:\MilkFlow-Backups\` (`20.43 GB` free). Once your 1 TB HDD is mounted, point `backup-postgresql.ps1` to `<HDD_DRIVE>:\MilkFlow-Backups\postgresql\`.

---

## 3. Installer Options Explained

During the EDB Windows Installer wizard:
1. **Installation Directory:** `C:\Program Files\PostgreSQL\17` (binaries take ~700 MB).
2. **Select Components:** Keep **PostgreSQL Server**, **pgAdmin 4**, and **Command Line Tools** checked. (Stack Builder is optional — can uncheck.)
3. **Data Directory:** Set to `D:\PostgreSQL\17\data` (SSD with 35.56 GB free) or keep default if freeing space on `C:`.
4. **Superuser (`postgres`) Password:** Enter a strong unique password you supply (store in password manager; never commit to repo).
5. **Port:** `5432` (verified currently **FREE**).
6. **Locale:** `English, United States` / `C.UTF-8` or `Default locale` with **UTF-8** encoding.
7. **Windows Service:** Installer registers `postgresql-x64-17` with **Automatic** startup.

---

## 4. Database & Least-Privilege User Setup SQL

After PostgreSQL is installed, run the following SQL as `postgres` (substituting your own strong passwords — never use placeholders in production):

```sql
-- 1. Create schema-migration role (owns schema/tables, NO superuser)
CREATE ROLE milkflow_migrator WITH LOGIN PASSWORD '<STRONG_MIGRATOR_PASSWORD>' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- 2. Create runtime application role (DML only: SELECT/INSERT/UPDATE/DELETE, NO DDL/superuser)
CREATE ROLE milkflow_app WITH LOGIN PASSWORD '<STRONG_APP_PASSWORD>' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- 3. Create UTF-8 databases (isolated staging + production)
CREATE DATABASE milkflow_staging OWNER milkflow_migrator ENCODING 'UTF8';
CREATE DATABASE milkflow OWNER milkflow_migrator ENCODING 'UTF8';

-- 4. Grant least-privilege runtime permissions inside BOTH databases (run inside milkflow_staging and milkflow):
\c milkflow_staging
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO milkflow_app;
GRANT ALL ON SCHEMA public TO milkflow_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO milkflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO milkflow_app;

\c milkflow
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO milkflow_app;
GRANT ALL ON SCHEMA public TO milkflow_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO milkflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE milkflow_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO milkflow_app;
```

*(Optionally create a read-only `milkflow_backup` role or grant `pg_read_all_data` for `pg_dump`.)*

---

## 5. Network, `postgresql.conf`, `pg_hba.conf` & Windows Firewall Hardening

1. **`postgresql.conf`:**
   - `listen_addresses = '127.0.0.1'` (binds **localhost only** — never `'*'` unless explicitly required on an isolated LAN)
   - `port = 5432`
   - `password_encryption = scram-sha-256`
2. **`pg_hba.conf`:**
   - Keep only loopback `127.0.0.1/32` and `::1/128` with `scram-sha-256` authentication. Remove `trust` or `0.0.0.0/0` rules.
3. **Windows Firewall:**
   - Do **NOT** create an inbound Allow rule for TCP port `5432` on Public or Private profiles, ensuring external hosts cannot reach PostgreSQL.

---

## 6. Approval Required Before Proceeding

Please confirm:
1. **Do you approve installing PostgreSQL 17 (and pgAdmin 4)** on this machine (or will you run the EDB installer yourself)?
2. **Which SSD folder** should hold the PostgreSQL data directory (`D:\PostgreSQL\17\data` recommended vs `C:\Program Files\PostgreSQL\17\data`)?
3. **Please provide (or confirm you will enter locally into `.env` / prompt)** strong passwords for `postgres`, `milkflow_migrator`, and `milkflow_app` (and confirm whether you want us to generate strong random app/migrator passwords directly into `server/.env` without printing them).
