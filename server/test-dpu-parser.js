/**
 * Unit Test Script for Universal DPU File Parsers & Validation Engine
 */

const { detectAndParse, parseCsv, parseTxt, parseJson, parseXml } = require('./services/dpuParserService');
const { validateAndPreview, calculateFileHash } = require('./services/dpuValidationService');

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('   Universal DPU File Parser & Validation Unit Tests');
  console.log('====================================================\n');

  // Test 1: CSV Parser with Headers
  console.log('Test Suite 1: CSV Parser');
  const sampleCsv = `VendorId,Quantity,Fat,SNF,Shift,Date,Amount
V001,12.5,4.2,8.6,MORNING,2026-07-27,550.00
V002,20.0,3.8,8.5,EVENING,2026-07-27,840.00`;
  const csvRes = parseCsv(sampleCsv);
  assert(csvRes.length === 2, 'Extracts 2 CSV records');
  assert(csvRes[0].vendorUserId === 'V001' && csvRes[0].quantity === 12.5, 'Parses Vendor V001 with quantity 12.5');
  assert(csvRes[1].shift === 'EVENING', 'Parses EVENING shift');

  // Test 2: TXT Everest DPU Pipe Format
  console.log('\nTest Suite 2: TXT Everest DPU Pipe Parser');
  const sampleTxt = `REC|R101|V001|2026-07-27|MORNING|15.0|4.5|8.7|42.0|630.0
REC|R102|V003|2026-07-27|EVENING|18.5|4.0|8.6|40.0|740.0`;
  const txtRes = parseTxt(sampleTxt);
  assert(txtRes.length === 2, 'Extracts 2 Everest DPU pipe records');
  assert(txtRes[0].machineRecordId === 'R101' && txtRes[0].vendorUserId === 'V001', 'Parses machine record R101 for vendor V001');

  // Test 3: JSON Record Parser
  console.log('\nTest Suite 3: JSON Parser');
  const sampleJson = JSON.stringify([
    { machineRecordId: 'J01', vendorUserId: 'V001', quantity: 25.0, fat: 4.1, snf: 8.5, shift: 'MORNING', dateStr: '2026-07-27' },
    { machineRecordId: 'J02', vendorUserId: 'V002', quantity: 10.0, fat: 3.9, snf: 8.5, shift: 'EVENING', dateStr: '2026-07-27' },
  ]);
  const jsonRes = parseJson(sampleJson);
  assert(jsonRes.length === 2, 'Extracts 2 JSON records');
  assert(jsonRes[0].quantity === 25.0, 'Parses quantity 25.0 from JSON');

  // Test 4: XML Record Parser
  console.log('\nTest Suite 4: XML Parser');
  const sampleXml = `
  <records>
    <record>
      <vendorId>V001</vendorId>
      <qty>14.2</qty>
      <fat>4.3</fat>
      <snf>8.6</snf>
      <shift>MORNING</shift>
      <date>2026-07-27</date>
    </record>
  </records>`;
  const xmlRes = parseXml(sampleXml);
  assert(xmlRes.length === 1, 'Extracts 1 XML record');
  assert(xmlRes[0].vendorUserId === 'V001' && xmlRes[0].quantity === 14.2, 'Parses XML record for V001 with 14.2L');

  // Test 5: Universal Detector & File Hash
  console.log('\nTest Suite 5: Universal Format Dispatcher & Hash');
  const detected = detectAndParse(sampleCsv, 'dpu_export.csv', 'text/csv');
  assert(detected.parserUsed === 'CSV' && detected.records.length === 2, 'Auto-detects CSV file extension');

  // Test 6: Indian & DPU Date Parsing
  console.log('\nTest Suite 6: Automatic Date Assignment');
  const dmyCsv = `VendorId,Quantity,Fat,SNF,Shift,Date
V001,15.0,4.2,8.5,MORNING,27/07/2026
V001,18.0,4.0,8.6,EVENING,28-07-2026`;
  const dmyParsed = parseCsv(dmyCsv);
  assert(dmyParsed[0].dateStr === '27/07/2026', 'Extracts 27/07/2026 date string');
  assert(dmyParsed[1].dateStr === '28-07-2026', 'Extracts 28-07-2026 date string');

  const { rows } = await validateAndPreview({
    user: { findMany: async () => [{ id: 'db_v1', userId: 'V001', name: 'Vendor 1' }] },
    dailyRecord: { findMany: async () => [] },
    systemSettings: { findUnique: async () => null },
  }, dmyParsed);

  assert(rows[0].date.startsWith('2026-07-27'), 'Automatically assigns 27/07/2026 to 2026-07-27');
  assert(rows[1].date.startsWith('2026-07-28'), 'Automatically assigns 28-07-2026 to 2026-07-28');

  console.log('\n====================================================');
  console.log(` Summary: ${passedTests}/${totalTests} Tests Passed (${Math.round((passedTests/totalTests)*100)}%)`);
  console.log('====================================================\n');
}

runTests().catch(console.error);
