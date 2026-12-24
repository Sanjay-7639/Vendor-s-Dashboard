import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as xlsx from 'xlsx';
import { periods, workbook } from '../src/components/Vendor/statement.js';

test('presets follow month length', () => {
  assert.deepEqual(periods('2026-01').map(p=>p.endDate),['2026-01-10','2026-01-20','2026-01-31']);
  assert.equal(periods('2024-02')[2].endDate, '2024-02-29');
  assert.equal(periods('2026-02')[2].endDate, '2026-02-28');
});
test('Excel preserves member IDs, shifts, India dates and net earnings', () => {
  const date = '2026-01-10T18:29:59Z';
  const book = workbook(xlsx, {
    code:'0001', name:'Test', ...periods('2026-01')[0],
    records:['EVENING','MORNING'].map(shift=>({date,shift,fat:4,snf:8.5,quantity:2.5,totalPrice:80.25})),
    feeds:[{date,company:'Feed',quantity:1,unitPrice:35,totalPrice:35}],
  });
  const saved = xlsx.read(xlsx.write(book,{type:'buffer',bookType:'xlsx'}));
  assert.equal(saved.Sheets.Summary.B3.v,'0001');
  assert.equal(saved.Sheets.Summary.B12.v,125.5);
  assert.equal(saved.Sheets['Milk deliveries'].B2.v,'MORNING');
  assert.equal(saved.Sheets['Milk deliveries'].A3.v,'10/01/2026');
  assert.equal(saved.Sheets['Feed deductions'].E2.v,35);
});
