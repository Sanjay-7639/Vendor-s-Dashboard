# Performance Comparison Report

Measured on isolated staging server (`milkflow_staging`, PostgreSQL 17.12, Node.js, Windows) and Vite production builds (`client/`).

---

## 1. Frontend Bundle & Code Splitting

| Metric | Before Optimization | After Optimization | Change |
|---|---:|---:|---|
| Vite Build Mode | Single monolith app chunk (`App.jsx` eager imports) | Route-based `React.lazy()` + `<Suspense>` chunks | Initial payload reduced |
| Main Entry JS Bundle | `722.80 kB` | `451.74 kB` (`147.01 kB` gzip) | **-271.06 kB (-37.5%)** |
| Route Chunks Generated | Eagerly bundled | 49 split chunks (`3.84 kB` to `31.56 kB` per page) | Loaded on demand |
| Modules Transformed | `2287` | `2295` | Clean (`✓ built in 10.68s`) |

---

## 2. Backend API Query Optimizations

- **`GET /api/records/dashboard-summary` ([recordController.js](file:///d:/college%20projects/personal%20project/server/controllers/recordController.js)):** Consolidated separate `GET /api/records` + `GET /api/vendors` + `GET /api/vendors/supervisors` + `GET /api/routes` dashboard fetches into a single `Promise.all` Prisma aggregate + `groupBy` endpoint.
- **`GET /api/records/stats`:** Converted from full-table `findMany` + JavaScript loop reduction to parallel database-level `prisma.dailyRecord.aggregate` queries.
- **`GET /api/reports/outstanding` ([reportController.js](file:///d:/college%20projects/personal%20project/server/controllers/reportController.js)):** Replaced N+1 `include: { records: true }` query (and `totalDue: 0` placeholder) with two batched `groupBy` queries (`dailyRecord.groupBy` + `cattleFeed.groupBy` by `vendorId`) plus route scoping for `SUPERVISOR`.

---

## 3. Observed Staging HTTP Latencies (`17/17` Checks Passed)

| Endpoint | Role | HTTP Status | Measured Latency (ms) | Notes |
|---|---|---:|---:|---|
| `GET /api/records/dashboard-summary` | `ADMIN` | `200` | `120.93 ms` | `vendors=112`, `records=146`, `trendDays=14` |
| `GET /api/records/dashboard-summary` | `SUPERVISOR` | `200` | `18.48 ms` | Route-scoped (`vendors=90`, `records=24`, `trendDays=11`) |
| `GET /api/records/dashboard-summary` | `VENDOR` | `200` | `19.19 ms` | Self-scoped (`vendors=1`, `records=40`, `trendDays=5`) |
| `GET /api/records/stats` | `ADMIN` | `200` | `14.28 ms` | DB-level aggregates |
| `GET /api/reports/shift` | `ADMIN` | `200` | `21.35 ms` | Shift report |
| `GET /api/reports/daily` | `ADMIN` | `200` | `29.89 ms` | Morning/evening breakdown |
| `GET /api/reports/10day` | `ADMIN` | `200` | `35.12 ms` | 10-day settlement cycle |
| `GET /api/reports/monthly` | `ADMIN` | `200` | `22.81 ms` | Monthly collection report |
| `GET /api/reports/payment` | `ADMIN` | `200` | `14.13 ms` | Vendor-grouped payment summary |
| `GET /api/reports/collection` | `ADMIN` | `200` | `7.51 ms` | Route-grouped summary |
| `GET /api/reports/outstanding` | `ADMIN` | `200` | `19.69 ms` | `rows=112`, `sampleTotalDue=277.5` |
| `GET /api/reports/outstanding` | `SUPERVISOR` | `200` | `17.63 ms` | Route-scoped (`rows=90`, `sampleTotalDue=5792.17`) |
| `GET /api/reports/outstanding` | `VENDOR` | `403` | `9.71 ms` | Access properly denied |
| `GET /api/reports/ledger/:id` | `ADMIN` | `200` | `11.40 ms` | Running vendor ledger |
| `GET /api/mcu/configs` | `SUPERVISOR` | `200` | `23.37 ms` | DPU config visibility |
| `GET /api/mcu/progress` | `SUPERVISOR` | `200` | `9.80 ms` | Telemetry poll |
| `GET /api/mcu/jobs` | `SUPERVISOR` | `200` | `27.48 ms` | Sync execution history |
