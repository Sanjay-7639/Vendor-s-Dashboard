/**
 * Live PostgreSQL Staging API Integration & Security Regression Suite
 * Boots Express (`server/index.js`) against `PG_STAGING_APP_URL` on ephemeral port 5055
 * and runs real HTTP + PostgreSQL verification without mocking.
 */

const path = require('path');
const { spawn } = require('child_process');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const { PrismaClient } = require('@prisma/client');

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;
const results = [];
let passed = 0;
let failed = 0;

function check(cond, name, details = '') {
  if (cond) {
    passed++;
    results.push({ name, status: 'PASSED', details });
    console.log(`  ✅ [PASS] ${name}${details ? ' (' + details + ')' : ''}`);
  } else {
    failed++;
    results.push({ name, status: 'FAILED', details });
    console.error(`  ❌ [FAIL] ${name}${details ? ' (' + details + ')' : ''}`);
  }
}

async function req(urlPath, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {}
  return { status: res.status, data };
}

async function waitForServer(maxMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/auth/me`);
      if (r.status === 401) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server failed to become ready on port ' + PORT);
}

async function run() {
  const stagingUrl = process.env.PG_STAGING_APP_URL;
  if (!stagingUrl) throw new Error('PG_STAGING_APP_URL missing in server/.env');

  const child = spawn('node', ['index.js'], {
    cwd: __dirname,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      DATABASE_URL: stagingUrl,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

  const prisma = new PrismaClient({ datasources: { db: { url: stagingUrl } } });

  try {
    await waitForServer();
    await prisma.$connect();
    console.log('\n=== PostgreSQL Staging Integration & Security Regression Suite ===\n');

    // 1. Least-Privilege Check: milkflow_app cannot execute DDL (CREATE TABLE)
    let ddlBlocked = false;
    try {
      await prisma.$executeRawUnsafe('CREATE TABLE _sec_test_ddl (id int)');
    } catch (e) {
      ddlBlocked = /permission denied/i.test(e.message);
    }
    check(ddlBlocked, 'Least privilege: milkflow_app cannot CREATE TABLE in public schema');

    // 2. Authentication Security Regression Tests
    const noTok = await req('/vendors');
    check(noTok.status === 401, 'Rejects unauthenticated request with 401');

    const forgedJwt = jwt.sign({ id: 'fake', role: 'ADMIN', userId: 'admin01' }, 'wrong_secret_1234567890');
    const forgedRes = await req('/vendors', { token: forgedJwt });
    check(forgedRes.status === 401, 'Rejects forged/invalid-signature JWT (jwt.decode bypass removed)');

    const unsignedPayload = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' +
      Buffer.from(JSON.stringify({ id: 'fake', role: 'ADMIN' })).toString('base64url') + '.';
    const algNoneRes = await req('/vendors', { token: unsignedPayload });
    check(algNoneRes.status === 401, 'Rejects alg:none unsigned JWT');

    const expiredJwt = jwt.sign({ id: 'fake', role: 'ADMIN', userId: 'admin01' }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const expiredRes = await req('/vendors', { token: expiredJwt });
    check(expiredRes.status === 401, 'Rejects expired JWT');

    // 3. Real User Logins (existing PostgreSQL bcrypt hashes)
    const adminLogin = await req('/auth/login', { method: 'POST', body: { userId: 'admin01', password: 'password123' } });
    check(adminLogin.status === 200 && adminLogin.data?.token, 'Admin login (admin01) succeeds against PostgreSQL bcrypt hash');
    const adminToken = adminLogin.data?.token;

    const supLogin = await req('/auth/login', { method: 'POST', body: { userId: 'sup01', password: 'password123' } });
    check(supLogin.status === 200 && supLogin.data?.token, 'Supervisor login (sup01) succeeds against PostgreSQL bcrypt hash');
    const supToken = supLogin.data?.token;

    const vendLogin = await req('/auth/login', { method: 'POST', body: { userId: 'vend01', password: 'password123' } });
    check(vendLogin.status === 200 && vendLogin.data?.token, 'Vendor login (vend01) succeeds against PostgreSQL bcrypt hash');
    const vendToken = vendLogin.data?.token;
    const vendId = vendLogin.data?.user?.id;

    // Find another vendor ID for IDOR tests
    const otherVendor = await prisma.user.findFirst({ where: { role: 'VENDOR', NOT: { id: vendId } }, select: { id: true, userId: true } });

    // 4. Vendor Read-Only & Isolation Security Tests
    const vendCreateRec = await req('/records', {
      method: 'POST',
      token: vendToken,
      body: { vendorId: vendId, quantity: 10, fat: 4.0, snf: 8.5, shift: 'MORNING' },
    });
    check(vendCreateRec.status === 403, 'Vendor strictly blocked from POST /api/records (403)');

    const vendPutBank = await req('/bank', {
      method: 'PUT',
      token: vendToken,
      body: { bankName: 'Test Bank', accountNumber: '1234567890', ifscCode: 'SBIN0005943' },
    });
    check(vendPutBank.status === 403, 'Vendor strictly blocked from PUT /api/bank (403)');

    const vendIdorPath = await req(`/records/vendor/${otherVendor.id}`, { token: vendToken });
    check(vendIdorPath.status === 403, 'Vendor blocked from reading another vendor via path param (403 IDOR)');

    const vendIdorQuery = await req(`/records?vendorId=${otherVendor.id}`, { token: vendToken });
    check(vendIdorQuery.status === 403, 'Vendor blocked from reading another vendor via query param (403 IDOR)');

    const vendOwnRecs = await req('/records', { token: vendToken });
    check(
      vendOwnRecs.status === 200 &&
        Array.isArray(vendOwnRecs.data) &&
        vendOwnRecs.data.every((r) => r.vendorId === vendId),
      'Vendor GET /api/records returns strictly own records',
      `count=${vendOwnRecs.data?.length}`
    );

    const vendAdminOnly = await req('/audit', { token: vendToken });
    check(vendAdminOnly.status === 403, 'Vendor blocked from /api/audit (403)');

    // 5. Core API Integration against PostgreSQL Staging
    const vendorsRes = await req('/vendors', { token: adminToken });
    check(vendorsRes.status === 200 && vendorsRes.data?.length === 112, 'GET /api/vendors returns all 112 vendors', `count=${vendorsRes.data?.length}`);

    const supsRes = await req('/vendors/supervisors', { token: adminToken });
    check(supsRes.status === 200 && supsRes.data?.length === 3, 'GET /api/vendors/supervisors returns 3 supervisors');

    const routesRes = await req('/routes', { token: adminToken });
    check(routesRes.status === 200 && routesRes.data?.length === 3, 'GET /api/routes returns 3 routes');

    const routeSummaryRes = await req('/routes/summary', { token: adminToken });
    check(routeSummaryRes.status === 200 && Array.isArray(routeSummaryRes.data) && routeSummaryRes.data.length === 3, 'GET /api/routes/summary works on PostgreSQL (records relation fix)');

    // Check bank decryption via API on a vendor with encrypted bank details
    const bankedVendor = await prisma.bankDetails.findFirst({ where: { NOT: { accountNumber: '' } }, select: { userId: true } });
    const bankRes = await req(`/bank/${bankedVendor.userId}`, { token: adminToken });
    check(bankRes.status === 200 && bankRes.data?.accountNumber && !String(bankRes.data.accountNumber).includes(':'), 'AES-256-GCM bank account decryption works on PostgreSQL');

    const feedRes = await req('/cattle-feed', { token: adminToken });
    check(feedRes.status === 200 && feedRes.data?.length === 2, 'GET /api/cattle-feed returns 2 entries');

    const shiftRep = await req('/reports/shift?date=2026-07-28&shift=MORNING', { token: adminToken });
    check(shiftRep.status === 200 && Array.isArray(shiftRep.data?.records), 'GET /api/reports/shift returns shift report');

    const tenDayRep = await req('/reports/10day?startDate=2026-07-20', { token: adminToken });
    check(tenDayRep.status === 200 && Array.isArray(tenDayRep.data?.records), 'GET /api/reports/10day returns 10-day report');

    const auditRes = await req('/audit?action=vendor', { token: adminToken });
    check(auditRes.status === 200 && Array.isArray(auditRes.data?.logs) && auditRes.data.logs.length > 0, 'GET /api/audit supports case-insensitive search on PostgreSQL', `count=${auditRes.data?.logs?.length}`);

    const settingsRes = await req('/settings/RATES', { token: adminToken });
    check(settingsRes.status === 200 && settingsRes.data?.milk_rate_fat, 'GET /api/settings/RATES returns settings');

    // Authorized Supervisor Milk Record Create -> Read -> Update -> Delete (leaves baseline clean)
    const supVendors = await req('/vendors', { token: supToken });
    check(supVendors.status === 200 && Array.isArray(supVendors.data) && supVendors.data.length > 0, 'Supervisor GET /api/vendors returns route-scoped vendors', `count=${supVendors.data?.length}`);

    const targetSupVendor = supVendors.data[0];
    const testDate = '2026-01-15T06:30:00.000Z';
    const createdRec = await req('/records', {
      method: 'POST',
      token: supToken,
      body: { vendorId: targetSupVendor.id, quantity: 10, fat: 4.0, snf: 8.0, shift: 'MORNING', date: testDate },
    });
    check(createdRec.status === 201 && createdRec.data?.id, 'Supervisor authorized POST /api/records creates record in PostgreSQL');

    if (createdRec.data?.id) {
      const updatedRec = await req(`/records/${createdRec.data.id}`, {
        method: 'PUT',
        token: adminToken,
        body: { quantity: 12, fat: 4.2, snf: 8.2 },
      });
      check(updatedRec.status === 200 && updatedRec.data?.quantity === 12, 'Admin PUT /api/records/:id updates record in PostgreSQL');

      const deletedRec = await req(`/records/${createdRec.data.id}`, { method: 'DELETE', token: adminToken });
      check(deletedRec.status === 200, 'Admin DELETE /api/records/:id cleans up test record');
      await prisma.auditLog.deleteMany({ where: { entity: 'DailyRecord', entityId: createdRec.data.id } });
    }

    console.log(`\n=== SUMMARY: ${passed}/${passed + failed} Integration & Security Tests Passed ===\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
    child.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('Integration suite crashed:', err);
  process.exit(1);
});
