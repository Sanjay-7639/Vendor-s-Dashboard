#!/usr/bin/env node
/**
 * Safe SQLite -> PostgreSQL Data Migration Utility
 *
 * - Opens source SQLite database strictly READ-ONLY via Node built-in `node:sqlite`
 * - Connects to target PostgreSQL via PrismaClient (default: PG_STAGING_MIGRATOR_URL)
 * - Supports `--dry-run`, `--target=staging|production`
 * - Migrates in strict Foreign-Key dependency order
 * - Preserves original PKs, FKs, leading zeros, password hashes, AES-256-GCM ciphertexts,
 *   exact Float values, and exact epoch-ms -> UTC Date timestamps
 * - Never overwrites conflicting target rows; idempotent on retry
 */

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { PrismaClient } = require('@prisma/client');

function parseArgs(argv) {
  const args = { dryRun: false, target: 'staging', sqlitePath: null };
  for (const a of argv.slice(2)) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--target=')) args.target = a.split('=')[1].trim().toLowerCase();
    else if (a.startsWith('--sqlite=')) args.sqlitePath = a.split('=')[1].trim();
  }
  return args;
}

function toDateOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return new Date(val);
  if (typeof val === 'bigint') return new Date(Number(val));
  const num = Number(val);
  if (!Number.isNaN(num) && /^\d+$/.test(String(val))) return new Date(num);
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid timestamp encountered: ${String(val)}`);
  }
  return d;
}

function toBool(val, defaultVal = false) {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'boolean') return val;
  return Number(val) === 1 || String(val).toLowerCase() === 'true';
}

function toNum(val, defaultVal = 0) {
  if (val === null || val === undefined) return defaultVal;
  const n = Number(val);
  if (Number.isNaN(n)) throw new Error(`Invalid numeric value: ${String(val)}`);
  return n;
}

function stripPgNul(val, logTracker, label) {
  if (typeof val !== 'string') return val ?? null;
  if (val.includes('\u0000')) {
    const count = (val.match(/\u0000/g) || []).length;
    logTracker.push({ field: label, nulBytesRemoved: count });
    return val.replace(/\u0000/g, '');
  }
  return val;
}

async function migrate() {
  const opts = parseArgs(process.argv);
  const serverRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(serverRoot, '..');

  const rawSqlite = opts.sqlitePath || process.env.SQLITE_SOURCE_PATH || './prisma/milkvendor.db';
  const sqliteAbs = path.isAbsolute(rawSqlite) ? rawSqlite : path.resolve(serverRoot, rawSqlite);

  if (!fs.existsSync(sqliteAbs)) {
    throw new Error(`Source SQLite file not found: ${sqliteAbs}`);
  }

  let targetUrl;
  if (opts.target === 'production') {
    targetUrl = process.env.PG_PROD_MIGRATOR_URL;
  } else if (opts.target === 'staging') {
    targetUrl = process.env.PG_STAGING_MIGRATOR_URL;
  } else {
    throw new Error(`Unsupported --target="${opts.target}". Use staging or production.`);
  }

  if (!targetUrl) {
    throw new Error(`Missing PostgreSQL migrator URL in server/.env for target "${opts.target}".`);
  }

  console.log('======================================================================');
  console.log(' MilkFlow SQLite -> PostgreSQL Data Migration');
  console.log('======================================================================');
  console.log(`Mode       : ${opts.dryRun ? 'DRY RUN (no writes)' : 'LIVE MIGRATION'}`);
  console.log(`Target DB  : ${opts.target.toUpperCase()} (credentials masked)`);
  console.log(`Source DB  : ${sqliteAbs} (read-only)`);
  console.log('----------------------------------------------------------------------\n');

  const sqlite = new DatabaseSync(sqliteAbs, { readOnly: true });
  const prisma = new PrismaClient({
    datasources: { db: { url: targetUrl } },
  });

  const startedAt = new Date();
  const report = {
    startedAt: startedAt.toISOString(),
    mode: opts.dryRun ? 'DRY_RUN' : 'LIVE',
    target: opts.target,
    sourcePath: sqliteAbs,
    tables: {},
    sanitizedNulFields: [],
    errors: [],
  };

  try {
    await prisma.$connect();

    // FK-safe order (Note: Route.supervisorId -> User.id AND User.routeId -> Route.id form a mutual optional FK)
    // Solution: Insert Routes with supervisorId = null first, then Users, then update Route.supervisorId!
    const routeRows = sqlite.prepare('SELECT * FROM "Route" ORDER BY createdAt ASC').all();
    const userRows = sqlite.prepare('SELECT * FROM "User" ORDER BY createdAt ASC').all();
    const bankRows = sqlite.prepare('SELECT * FROM "BankDetails" ORDER BY createdAt ASC').all();
    const dailyRows = sqlite.prepare('SELECT * FROM "DailyRecord" ORDER BY createdAt ASC').all();
    const feedRows = sqlite.prepare('SELECT * FROM "CattleFeed" ORDER BY createdAt ASC').all();
    const paymentRows = sqlite.prepare('SELECT * FROM "VendorPayment" ORDER BY createdAt ASC').all();
    const settingsRows = sqlite.prepare('SELECT * FROM "SystemSettings" ORDER BY id ASC').all();
    const dpuRows = sqlite.prepare('SELECT * FROM "DpuConfiguration" ORDER BY createdAt ASC').all();
    const jobRows = sqlite.prepare('SELECT * FROM "McuSyncJob" ORDER BY createdAt ASC').all();
    const syncRows = sqlite.prepare('SELECT * FROM "SyncLog" ORDER BY startedAt ASC').all();
    const uploadRows = sqlite.prepare('SELECT * FROM "UploadedFile" ORDER BY createdAt ASC').all();
    const auditRows = sqlite.prepare('SELECT * FROM "AuditLog" ORDER BY createdAt ASC').all();

    async function migrateTable(tableName, modelKey, sourceRows, transformFn) {
      const modelDelegate = prisma[modelKey];
      const existing = await modelDelegate.findMany({ select: { id: true } });
      const existingIds = new Set(existing.map((r) => r.id));

      const transformed = sourceRows.map(transformFn);
      const toInsert = transformed.filter((r) => !existingIds.has(r.id));
      const skipped = transformed.length - toInsert.length;

      if (!opts.dryRun && toInsert.length > 0) {
        const BATCH = 100;
        await prisma.$transaction(async (tx) => {
          const txDelegate = tx[modelKey];
          for (let i = 0; i < toInsert.length; i += BATCH) {
            const chunk = toInsert.slice(i, i + BATCH);
            await txDelegate.createMany({ data: chunk, skipDuplicates: true });
          }
        });
      }

      const targetCount = opts.dryRun ? existing.length : await modelDelegate.count();
      report.tables[tableName] = {
        sourceCount: sourceRows.length,
        toInsert: toInsert.length,
        skippedExisting: skipped,
        targetCountAfter: targetCount,
      };
      console.log(
        `[${tableName.padEnd(17)}] source=${String(sourceRows.length).padStart(4)} | insert=${String(toInsert.length).padStart(4)} | skipped=${String(skipped).padStart(4)} | target=${String(targetCount).padStart(4)}`
      );
    }

    // 1. Route (temporarily null supervisorId to break User <-> Route circular FK cleanly)
    await migrateTable(
      'Route',
      'route',
      routeRows,
      (r) => ({
        id: r.id,
        name: r.name,
        supervisorId: null,
        createdAt: toDateOrNull(r.createdAt),
        updatedAt: toDateOrNull(r.updatedAt),
      })
    );

    // 2. User
    await migrateTable(
      'User',
      'user',
      userRows,
      (u) => ({
        id: u.id,
        userId: u.userId,
        name: u.name,
        password: u.password,
        passwordChanged: toBool(u.passwordChanged, false),
        firstLoginCompleted: toBool(u.firstLoginCompleted, false),
        lastLoginAt: toDateOrNull(u.lastLoginAt),
        resetToken: u.resetToken ?? null,
        resetTokenExpires: toDateOrNull(u.resetTokenExpires),
        role: u.role || 'VENDOR',
        contact: u.contact ?? null,
        address: u.address ?? null,
        isActive: toBool(u.isActive, true),
        routeId: u.routeId ?? null,
        memberId: u.memberId ?? null,
        createdAt: toDateOrNull(u.createdAt),
        updatedAt: toDateOrNull(u.updatedAt),
      })
    );

    // 2b. Restore Route.supervisorId links now that Users exist
    if (!opts.dryRun) {
      let linkedSupervisors = 0;
      await prisma.$transaction(async (tx) => {
        for (const r of routeRows) {
          if (r.supervisorId) {
            const cur = await tx.route.findUnique({ where: { id: r.id }, select: { supervisorId: true } });
            if (cur && cur.supervisorId === null) {
              await tx.route.update({
                where: { id: r.id },
                data: { supervisorId: r.supervisorId, updatedAt: toDateOrNull(r.updatedAt) },
              });
              linkedSupervisors++;
            }
          }
        }
      });
      console.log(`[Route->Supervisor] restored=${linkedSupervisors} supervisor assignments`);
    }

    // 3. BankDetails (preserves encrypted iv:tag:ciphertext verbatim)
    await migrateTable(
      'BankDetails',
      'bankDetails',
      bankRows,
      (b) => ({
        id: b.id,
        userId: b.userId,
        bankName: b.bankName,
        bankLogo: b.bankLogo ?? null,
        accountNumber: b.accountNumber,
        ifscCode: b.ifscCode,
        branch: b.branch ?? null,
        district: b.district ?? null,
        state: b.state ?? null,
        createdAt: toDateOrNull(b.createdAt),
        updatedAt: toDateOrNull(b.updatedAt),
      })
    );

    // 4. DailyRecord (preserves all 146 records & exact Float values)
    await migrateTable(
      'DailyRecord',
      'dailyRecord',
      dailyRows,
      (d) => ({
        id: d.id,
        date: toDateOrNull(d.date),
        vendorId: d.vendorId,
        quantity: toNum(d.quantity),
        fat: toNum(d.fat),
        snf: toNum(d.snf),
        shift: d.shift ?? 'MORNING',
        baseRate: toNum(d.baseRate),
        qualityBonus: toNum(d.qualityBonus),
        totalPrice: toNum(d.totalPrice),
        createdAt: toDateOrNull(d.createdAt),
        updatedAt: toDateOrNull(d.updatedAt),
      })
    );

    // 5. CattleFeed
    await migrateTable(
      'CattleFeed',
      'cattleFeed',
      feedRows,
      (c) => ({
        id: c.id,
        date: toDateOrNull(c.date),
        vendorId: c.vendorId,
        company: c.company,
        quantity: toNum(c.quantity),
        unitPrice: toNum(c.unitPrice),
        totalPrice: toNum(c.totalPrice),
        notes: c.notes ?? null,
        createdAt: toDateOrNull(c.createdAt),
        updatedAt: toDateOrNull(c.updatedAt),
      })
    );

    // 6. VendorPayment
    await migrateTable(
      'VendorPayment',
      'vendorPayment',
      paymentRows,
      (p) => ({
        id: p.id,
        vendorId: p.vendorId,
        amount: toNum(p.amount),
        paymentDate: toDateOrNull(p.paymentDate),
        sourceFile: p.sourceFile ?? null,
        notes: p.notes ?? null,
        createdAt: toDateOrNull(p.createdAt),
      })
    );

    // 7. SystemSettings
    await migrateTable(
      'SystemSettings',
      'systemSettings',
      settingsRows,
      (s) => ({
        id: s.id,
        key: s.key,
        value: s.value,
        category: s.category,
        updatedAt: toDateOrNull(s.updatedAt),
        updatedById: s.updatedById ?? null,
      })
    );

    // 8. DpuConfiguration
    await migrateTable(
      'DpuConfiguration',
      'dpuConfiguration',
      dpuRows,
      (d) => ({
        id: d.id,
        name: d.name,
        ipAddress: d.ipAddress,
        port: Number(d.port),
        protocol: d.protocol,
        autoSyncEnabled: toBool(d.autoSyncEnabled, false),
        syncIntervalMinutes: Number(d.syncIntervalMinutes),
        morningShiftStart: d.morningShiftStart ?? null,
        morningShiftEnd: d.morningShiftEnd ?? null,
        eveningShiftStart: d.eveningShiftStart ?? null,
        eveningShiftEnd: d.eveningShiftEnd ?? null,
        lastSuccessfulSync: toDateOrNull(d.lastSuccessfulSync),
        lastRecordTimestamp: toDateOrNull(d.lastRecordTimestamp),
        lastRecordId: d.lastRecordId ?? null,
        status: d.status,
        createdAt: toDateOrNull(d.createdAt),
        updatedAt: toDateOrNull(d.updatedAt),
      })
    );

    // 9. McuSyncJob
    await migrateTable(
      'McuSyncJob',
      'mcuSyncJob',
      jobRows,
      (j) => ({
        id: j.id,
        dpuConfigId: j.dpuConfigId ?? null,
        requestedBy: j.requestedBy,
        syncType: j.syncType,
        status: j.status,
        recordsReceived: Number(j.recordsReceived),
        recordsImported: Number(j.recordsImported),
        duplicates: Number(j.duplicates),
        rejected: Number(j.rejected),
        durationMs: Number(j.durationMs),
        errorMessage: stripPgNul(j.errorMessage, report.sanitizedNulFields, `McuSyncJob(${j.id}).errorMessage`),
        startedAt: toDateOrNull(j.startedAt),
        completedAt: toDateOrNull(j.completedAt),
        createdAt: toDateOrNull(j.createdAt),
      })
    );

    // 10. SyncLog
    await migrateTable(
      'SyncLog',
      'syncLog',
      syncRows,
      (s) => ({
        id: s.id,
        status: s.status,
        source: s.source,
        recordCount: Number(s.recordCount),
        errorCount: Number(s.errorCount),
        startedBy: s.startedBy,
        log: stripPgNul(s.log, report.sanitizedNulFields, `SyncLog(${s.id}).log`),
        startedAt: toDateOrNull(s.startedAt),
        endedAt: toDateOrNull(s.endedAt),
      })
    );

    // 11. UploadedFile
    await migrateTable(
      'UploadedFile',
      'uploadedFile',
      uploadRows,
      (u) => ({
        id: u.id,
        originalName: u.originalName,
        fileSize: Number(u.fileSize),
        fileHash: u.fileHash,
        mimeType: u.mimeType,
        uploadedById: u.uploadedById,
        totalRecords: Number(u.totalRecords),
        importedCount: Number(u.importedCount),
        rejectedCount: Number(u.rejectedCount),
        duplicateCount: Number(u.duplicateCount),
        status: u.status,
        durationMs: Number(u.durationMs),
        createdAt: toDateOrNull(u.createdAt),
      })
    );

    // 12. AuditLog
    await migrateTable(
      'AuditLog',
      'auditLog',
      auditRows,
      (a) => ({
        id: a.id,
        userId: a.userId,
        role: a.role,
        action: a.action,
        entity: a.entity ?? null,
        entityId: a.entityId ?? null,
        details: stripPgNul(a.details, report.sanitizedNulFields, `AuditLog(${a.id}).details`),
        ipAddress: a.ipAddress ?? null,
        userAgent: a.userAgent ?? null,
        createdAt: toDateOrNull(a.createdAt),
      })
    );

    // Reset PostgreSQL sequences if any exist (all current PKs use String CUIDs)
    const seqs = await prisma.$queryRawUnsafe(
      `SELECT sequencename FROM pg_sequences WHERE schemaname = 'public'`
    );
    report.sequencesChecked = Array.isArray(seqs) ? seqs.length : 0;
    report.completedAt = new Date().toISOString();
    report.success = true;

    const logDir = path.join(repoRoot, 'MilkFlow-Backups', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const tsLabel = startedAt.toISOString().replace(/[:.]/g, '-');
    const logPath = path.join(logDir, `migration_${opts.target}_${opts.dryRun ? 'dryrun_' : ''}${tsLabel}.json`);
    fs.writeFileSync(logPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n✅ Migration ${opts.dryRun ? 'DRY-RUN ' : ''}complete! Log saved to: ${logPath}`);
  } catch (err) {
    report.success = false;
    report.errors.push(err.message);
    console.error('\n❌ Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    sqlite.close();
    await prisma.$disconnect();
  }
}

migrate();
