const test = require('node:test');
const assert = require('node:assert/strict');

// Run with node --test in its own worker. No database connection or real writes.
const queries = [];
const capture = async ({where}) => { queries.push(where); return []; };
const prisma = {
  route: { findMany: async () => [{id:'r1'}] },
  dailyRecord: {
    findMany: capture, findUnique: async args => { await capture(args); return null; },
    delete: async args => { await capture(args); throw Object.assign(new Error(), {code:'P2025'}); },
  },
};
function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename:id, loaded:true, exports };
}
stub('../utils/prisma', prisma);
stub('../middleware/auditLog', { createAuditLog: async () => {} });
const reports = require('../controllers/reportController');
const records = require('../controllers/recordController');
const req = { user:{role:'SUPERVISOR',id:'s1'}, vendorId:'v2', params:{vendorId:'v2',id:'test'}, body:{} };
const res = { json(data){ return data; }, status(code){ this.code = code; return this; } };

test('vendor filter cannot replace the supervisor route restriction', async () => {
  for (const handler of [records.getVendorRecords, reports.getPaymentReport]) {
    await handler({...req,query:{}},res);
    assert.deepEqual(queries.pop(),{vendorId:'v2', vendor:{routeId:{in:['r1']}}});
  }
});
test('supervisor edit and deletion use scoped record keys', async () => {
  for (const handler of [records.updateRecord,records.deleteRecord]) {
    await handler(req,res);
    assert.equal(res.code,404);
    assert.deepEqual(queries.pop(),{id:'test',vendor:{route:{supervisorId:'s1'}}});
  }
});
test('daily, shift, weekly, monthly and cycle reports include the last evening in India', async () => {
  for (const [handler,query,last] of [
    [reports.getDailyReport,{date:'2026-01-10'},10],
    [reports.getShiftReport,{date:'2026-01-10',shift:'EVENING'},10],
    [reports.getWeeklyReport,{startDate:'2026-01-04'},10],
    [reports.getMonthlyReport,{year:'2026',month:'1'},31],
    [reports.get10DayReport,{startDate:'2026-01-21'},31],
    [reports.getPaymentReport,{startDate:'2026-01-01',endDate:'2026-01-10'},10],
  ]) {
    await handler({...req,query},res);
    assert.equal(queries.pop().date.lt.toISOString(), '2026-01-' + last + 'T18:30:00.000Z');
  }
});
