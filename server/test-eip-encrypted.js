const assert = require('assert');
const { detectAndParse } = require('./services/dpuParserService');

console.log('Testing Encrypted EIP File Parser and Vendor-Number Assignment...');

// Sample Base64 encrypted lines (simulating an EIP file from Everest DPU)
const sampleEipContent = `
ze89f3a8b2c1d4e5f6a7b8c9d0e1f2a3
ab12cd34ef5678901234567890abcdef
ff00112233445566778899aabbccddeeff
`;

const res = detectAndParse(sampleEipContent, 'LOG_010826_M.eip');

assert.strictEqual(res.parserUsed, 'EIP-Encrypted', 'Detects EIP-Encrypted parser status');
assert.strictEqual(res.isEncrypted, true, 'Flags response as isEncrypted');
assert.strictEqual(res.records.length, 3, 'Generates 3 record placeholders for 3 Base64 lines');

// Verify Record 1, 2, 3 vendor numbers and filename date/shift
assert.strictEqual(res.records[0].recordNumber, 1, 'Record 1 has recordNumber 1');
assert.strictEqual(res.records[0].vendorUserId, '1', 'Record 1 vendorUserId defaults to sequential number "1"');
assert.strictEqual(res.records[0].dateStr, '2026-08-01', 'Parses date 2026-08-01 from filename LOG_010826_M.eip');
assert.strictEqual(res.records[0].shift, 'MORNING', 'Parses MORNING shift from filename');

assert.strictEqual(res.records[1].recordNumber, 2, 'Record 2 has recordNumber 2');
assert.strictEqual(res.records[1].vendorUserId, '2', 'Record 2 vendorUserId defaults to sequential number "2"');

assert.strictEqual(res.records[2].recordNumber, 3, 'Record 3 has recordNumber 3');
assert.strictEqual(res.records[2].vendorUserId, '3', 'Record 3 vendorUserId defaults to sequential number "3"');

console.log('✅ ALL EIP ENCRYPTED PARSER TESTS PASSED SUCCESSFULLY!');
