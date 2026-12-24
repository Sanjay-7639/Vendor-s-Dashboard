const test = require('node:test');
const assert = require('node:assert/strict');
const { dateRange, cycleEnd } = require('../utils/statementDates');

test('three settlement periods cover every month including leap February', () => {
  for (const [month,last] of [['2026-01',31],['2026-02',28],['2024-02',29],['2026-04',30]]) {
    for (const [start,end] of [['01',10],['11',20],['21',last]]) {
      assert.equal(cycleEnd(month + '-' + start), month + '-' + end);
    }
  }
});
test('include opening midnight and final evening in India, exclude the following day', () => {
  const {gte,lt} = dateRange('2026-01-01','2026-01-10');
  assert.equal(gte.toISOString(), '2025-12-31T18:30:00.000Z');
  assert.equal(lt.toISOString(), '2026-01-10T18:30:00.000Z');
  assert.ok(new Date('2026-01-10T23:59:59.999+05:30') < lt);
  assert.equal(dateRange('2026-02-28','2026-03-01').lt.toISOString(),'2026-03-01T18:30:00.000Z');
});
test('invalid or reversed dates never yield a query', () => {
  for (const d of ['2026-02-29','2026-01-11',undefined,'', ['2026-01-01']]) {
    assert.equal(dateRange(d,'2026-01-10'),null);
  }
});
