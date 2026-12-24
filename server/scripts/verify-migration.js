#!/usr/bin/env node
/**
 * Migration Verification Utility: SQLite (read-only) vs PostgreSQL
 * Verifies row counts, PK sets, FK consistency, role counts, vendor codes,
 * password hashes, encrypted bank accounts & decryption, financial totals,
 * date/shift distributions, route vendor counts, and deterministic record checksums.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const { decryptAccountNumber } = require('../utils/crypto');

function parseArgs(argv) {
  const args = { target: 'staging', sqlitePath: null };
  for (const a of argv.slice(2)) {
    if (a.startsWith('--target=')) args.target = a.split('=')[1].trim().toLowerCase();
    else if (a.startsWith('--sqlite=')) args.sqlitePath = a.split('=')[1].trim();
  }
  return args;
}

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

async function verify() {
  const opts = parseArgs(process.argv);
  const serverRoot = path.resolve(__dirname, '..');
  const rawSqlite = opts.sqlitePath || process.env.SQLITE_SOURCE_PATH || './prisma/milkvendor.db';
  const sqliteAbs = path.isAbsolute(rawSqlite) ? rawSqlite : path.resolve(serverRoot, rawSqlite);

  const pgUrl =
    opts.target === 'production' ? process.env.PG_PROD_APP_URL : process.env.PG_STAGING_APP_URL;
  if (!pgUrl) throw new Error(`Missing PG app URL for target=${opts.target}`);

  const sqlite = new DatabaseSync(sqliteAbs, { readOnly: true });
  const prisma = new PrismaClient({ datasources: { db: { url: pgUrl } } });

  const results = { target: opts.target, tables: {}, checks: {}, passed: true };

  try {
    await prisma.$connect();

    const tableSpecs = [
      ['User', 'user'],
      ['Route', 'route'],
      ['DailyRecord', 'dailyRecord'],
      ['BankDetails', 'bankDetails'],
      ['SystemSettings', 'systemSettings'],
      ['DpuConfiguration', 'dpuConfiguration'],
      ['McuSyncJob', 'mcuSyncJob'],
      ['SyncLog', 'syncLog'],
      ['UploadedFile', 'uploadedFile'],
      ['VendorPayment', 'vendorPayment'],
      ['CattleFeed', 'cattleFeed'],
      ['AuditLog', 'auditLog'],
    ];

    for (const [sqlTable, modelKey] of tableSpecs) {
      const sqRows = sqlite.prepare(`SELECT id FROM "${sqlTable}" ORDER BY id ASC`).all();
      const pgRows = await prisma[modelKey].findMany({ select: { id: true }, orderBy: { id: 'asc' } });
      const sqIds = sqRows.map((r) => r.id);
      const pgIds = pgRows.map((r) => r.id);
      const pkHashMatch = sha256(sqIds.join(',')) === sha256(pgIds.join(','));
      const diff = pgIds.length - sqIds.length;
      const ok = diff === 0 && pkHashMatch;
      if (!ok) results.passed = false;
      results.tables[sqlTable] = {
        sqliteCount: sqIds.length,
        postgresCount: pgIds.length,
        difference: diff,
        pkChecksumMatch: pkHashMatch,
        status: ok ? 'VERIFIED' : 'MISMATCH',
      };
    }

    // 1. User role counts, userId codes, and bcrypt password hash checksum
    const sqUsers = sqlite.prepare('SELECT id, userId, password, role, routeId, memberId FROM "User" ORDER BY id ASC').all();
    const pgUsers = await prisma.user.findMany({
      select: { id: true, userId: true, password: true, role: true, routeId: true, memberId: true },
      orderBy: { id: 'asc' },
    });
    const sqUserHash = sha256(sqUsers.map((u) => `${u.id}|${u.userId}|${u.password}|${u.role}|${u.routeId ?? ''}|${u.memberId ?? ''}`).join('\n'));
    const pgUserHash = sha256(pgUsers.map((u) => `${u.id}|${u.userId}|${u.password}|${u.role}|${u.routeId ?? ''}|${u.memberId ?? ''}`).join('\n'));
    results.checks.userFullParity = sqUserHash === pgUserHash;
    if (!results.checks.userFullParity) results.passed = false;

    const countBy = (arr, k) => arr.reduce((m, r) => { m[r[k]] = (m[r[k]] || 0) + 1; return m; }, {});
    results.checks.roleCounts = { sqlite: countBy(sqUsers, 'role'), postgres: countBy(pgUsers, 'role') };

    // 2. BankDetails ciphertext parity + non-empty AES-256-GCM decrypt test (never log decrypted numbers!)
    const sqBanks = sqlite.prepare('SELECT id, userId, accountNumber, ifscCode FROM "BankDetails" ORDER BY id ASC').all();
    const pgBanks = await prisma.bankDetails.findMany({
      select: { id: true, userId: true, accountNumber: true, ifscCode: true },
      orderBy: { id: 'asc' },
    });
    const sqBankHash = sha256(sqBanks.map((b) => `${b.id}|${b.userId}|${b.accountNumber}|${b.ifscCode}`).join('\n'));
    const pgBankHash = sha256(pgBanks.map((b) => `${b.id}|${b.userId}|${b.accountNumber}|${b.ifscCode}`).join('\n'));
    let decryptOk = 0;
    let decryptFail = 0;
    for (const b of pgBanks) {
      if (b.accountNumber && b.accountNumber.includes(':')) {
        try {
          const plain = decryptAccountNumber(b.accountNumber);
          if (plain && plain.length > 0) decryptOk++;
          else decryptFail++;
        } catch (_) {
          decryptFail++;
        }
      }
    }
    results.checks.bankCiphertextParity = sqBankHash === pgBankHash;
    results.checks.bankDecryptionTest = { decryptedOk: decryptOk, decryptFailed: decryptFail };
    if (!results.checks.bankCiphertextParity || decryptFail > 0) results.passed = false;

    // 3. DailyRecord totals, shifts, dates, deterministic checksum
    const sqDaily = sqlite.prepare('SELECT id, vendorId, date, shift, quantity, fat, snf, baseRate, qualityBonus, totalPrice FROM "DailyRecord" ORDER BY id ASC').all();
    const pgDaily = await prisma.dailyRecord.findMany({
      select: { id: true, vendorId: true, date: true, shift: true, quantity: true, fat: true, snf: true, baseRate: true, qualityBonus: true, totalPrice: true },
      orderBy: { id: 'asc' },
    });

    const sumField = (arr, f) => Number(arr.reduce((s, r) => s + Number(r[f] || 0), 0).toFixed(6));
    const sqQty = sumField(sqDaily, 'quantity');
    const pgQty = sumField(pgDaily, 'quantity');
    const sqAmt = sumField(sqDaily, 'totalPrice');
    const pgAmt = sumField(pgDaily, 'totalPrice');

    const sqDailyHash = sha256(
      sqDaily.map((d) => `${d.id}|${d.vendorId}|${new Date(d.date).toISOString()}|${d.shift}|${d.quantity}|${d.fat}|${d.snf}|${d.baseRate}|${d.qualityBonus}|${d.totalPrice}`).join('\n')
    );
    const pgDailyHash = sha256(
      pgDaily.map((d) => `${d.id}|${d.vendorId}|${d.date.toISOString()}|${d.shift}|${d.quantity}|${d.fat}|${d.snf}|${d.baseRate}|${d.qualityBonus}|${d.totalPrice}`).join('\n')
    );

    results.checks.dailyQuantityMatch = { sqlite: sqQty, postgres: pgQty, match: sqQty === pgQty };
    results.checks.dailyAmountMatch = { sqlite: sqAmt, postgres: pgAmt, match: sqAmt === pgAmt };
    results.checks.dailyRecordChecksumMatch = sqDailyHash === pgDailyHash;
    results.checks.shiftCounts = { sqlite: countBy(sqDaily, 'shift'), postgres: countBy(pgDaily, 'shift') };
    if (sqQty !== pgQty || sqAmt !== pgAmt || !results.checks.dailyRecordChecksumMatch) results.passed = false;

    // 4. CattleFeed totals
    const sqFeeds = sqlite.prepare('SELECT id, totalPrice FROM "CattleFeed" ORDER BY id ASC').all();
    const pgFeeds = await prisma.cattleFeed.findMany({ select: { id: true, totalPrice: true }, orderBy: { id: 'asc' } });
    const sqFeedSum = sumField(sqFeeds, 'totalPrice');
    const pgFeedSum = sumField(pgFeeds, 'totalPrice');
    results.checks.cattleFeedMatch = { sqlite: sqFeedSum, postgres: pgFeedSum, match: sqFeedSum === pgFeedSum };
    if (sqFeedSum !== pgFeedSum) results.passed = false;

    // 5. Route-wise vendor counts
    const pgRoutes = await prisma.route.findMany({
      include: { _count: { select: { vendors: true } } },
      orderBy: { name: 'asc' },
    });
    results.checks.routeVendorCounts = pgRoutes.map((r) => ({ name: r.name, vendors: r._count.vendors }));

    console.log(JSON.stringify(results, null, 2));
    if (!results.passed) process.exitCode = 1;
  } finally {
    sqlite.close();
    await prisma.$disconnect();
  }
}

verify().catch((e) => {
  console.error('Verification error:', e.message);
  process.exit(1);
});
