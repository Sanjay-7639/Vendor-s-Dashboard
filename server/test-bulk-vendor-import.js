/**
 * Unit Tests for Bulk Vendor Import Service
 */

const { formatVendorCode, extractMemberId } = require('./services/bulkVendorImportService');
const { encryptAccountNumber, decryptAccountNumber } = require('./utils/crypto');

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

function runTests() {
  console.log('====================================================');
  console.log('       Bulk Vendor Import Service Unit Tests');
  console.log('====================================================\n');

  // Test 1: Vendor Code Generation
  console.log('Test Suite 1: Member ID to Vendor Code Formatter');
  assert(formatVendorCode(1) === 'Vendor001', '1 -> Vendor001');
  assert(formatVendorCode(9) === 'Vendor009', '9 -> Vendor009');
  assert(formatVendorCode(10) === 'Vendor010', '10 -> Vendor010');
  assert(formatVendorCode(100) === 'Vendor100', '100 -> Vendor100');
  assert(formatVendorCode('1000') === 'Vendor1000', '1000 -> Vendor1000');
  assert(formatVendorCode('V10') === 'Vendor010', 'V10 -> Vendor010');

  // Route-Differentiated Vendor Codes
  assert(formatVendorCode(1, 'R01') === 'R01-Vendor001', '1 on Route 01 -> R01-Vendor001');
  assert(formatVendorCode(1, 'R02') === 'R02-Vendor001', '1 on Route 02 -> R02-Vendor001');

  // Test 2: Member ID Extraction
  console.log('\nTest Suite 2: Member ID Extraction');
  assert(extractMemberId(1) === '1', 'Extracts 1');
  assert(extractMemberId('Vendor025') === '025', 'Extracts 025 from Vendor025');

  // Test 3: Uppercase Name formatting
  console.log('\nTest Suite 3: Vendor Name Uppercase Transformation');
  const rawName = '   ramesh   kumar  ';
  const cleanName = rawName.trim().toUpperCase();
  assert(cleanName === 'RAMESH   KUMAR', 'Converts name to UPPERCASE');

  // Test 4: Account Number Encryption & Decryption
  console.log('\nTest Suite 4: Bank Account Encryption');
  const plainAccount = '1234567890123';
  const encResult = encryptAccountNumber(plainAccount);
  assert(encResult.masked === 'XXXXXX0123', 'Masks account number (XXXXXX0123)');
  assert(encResult.account_last4 === '0123', 'Extracts last 4 digits (0123)');

  const decrypted = decryptAccountNumber(encResult.encryptedString);
  assert(decrypted === plainAccount, 'Decrypts account number matching original');

  // Test 5: Flexible Column Matching
  console.log('\nTest Suite 5: Flexible Excel Column Matching');
  const XLSX = require('xlsx');
  const { parseAndPreviewBulkVendors } = require('./services/bulkVendorImportService');

  const mockPrisma = {
    user: { findMany: async () => [] }
  };

  const sampleSheetData = [
    { 'Sl. No.': 1, 'Farmer Name': 'Sanjay Kumar', 'A/C Number': '987654321098', 'IFSC Code': 'SBIN0005943', 'Net Amount': 1500.00 },
    { 'Member Code': 2, 'Vendor': 'Ramesh Patel', 'Account No': '112233445566', 'IFSC': 'HDIF0001234', 'Total Payment': 2500.50 }
  ];

  const ws = XLSX.utils.json_to_sheet(sampleSheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Vendors');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  parseAndPreviewBulkVendors(mockPrisma, buf, 'test_vendors.xlsx').then(({ rows }) => {
    assert(rows.length === 2, 'Parses 2 non-standard column rows');
    assert(rows[0].vendorCode === 'Vendor001', 'Auto-maps Sl. No. 1 -> Vendor001');
    assert(rows[0].vendorName === 'SANJAY KUMAR', 'Auto-maps Farmer Name -> SANJAY KUMAR');
    assert(rows[0].maskedAccountNumber === 'XXXXXX1098', 'Auto-maps A/C Number -> XXXXXX1098');

    // Test 6: Automatic Sequential Vendor ID Assignment & Phone Number Extraction
    console.log('\nTest Suite 6: Sequential Vendor ID Auto-Assignment & Phone Extraction');
    const sheetWithoutMemberId = [
      { 'Vendor Name': 'Gayathiri', 'Phone Number': '9876543210', 'Account Number': '987654321696', 'IFSC Code': 'IOBA0000970' },
      { 'Vendor Name': 'Dhanakodi', 'Phone Number': '9123456789', 'Account Number': '987654328926', 'IFSC Code': 'IOBA0000970' },
      { 'Vendor Name': 'Devi',      'Phone Number': '9988776655', 'Account Number': '987654320669', 'IFSC Code': 'IOBA0000970' },
    ];

    const ws2 = XLSX.utils.json_to_sheet(sheetWithoutMemberId);
    const wb2 = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb2, ws2, 'Sheet1');
    const buf2 = XLSX.write(wb2, { type: 'buffer', bookType: 'xlsx' });

    return parseAndPreviewBulkVendors(mockPrisma, buf2, 'no_member_id.xlsx');
  }).then(async ({ rows }) => {
    assert(rows[0].vendorCode === 'Vendor001' && rows[0].memberId === '1', 'Row 1 auto-assigned Vendor001 (Member ID 1)');
    assert(rows[0].contact === '9876543210', 'Extracts phone number 9876543210 for Row 1');
    assert(rows[1].vendorCode === 'Vendor002' && rows[1].memberId === '2', 'Row 2 auto-assigned Vendor002 (Member ID 2)');
    assert(rows[1].contact === '9123456789', 'Extracts phone number 9123456789 for Row 2');
    assert(rows[2].vendorCode === 'Vendor003' && rows[2].memberId === '3', 'Row 3 auto-assigned Vendor003 (Member ID 3)');

    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('123456', 10);
    const match = await bcrypt.compare('123456', hash);
    assert(match === true, 'Default password 123456 hashes and verifies cleanly');

    // Test 7: Missing Details Treated as Warnings (Allowing Import)
    console.log('\nTest Suite 7: Missing Info Non-Blocking Warnings');
    const sheetWithMissingInfo = [
      { 'Vendor Name': 'Ramesh' }, // No Account, No IFSC, No Phone
    ];

    const ws3 = XLSX.utils.json_to_sheet(sheetWithMissingInfo);
    const wb3 = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb3, ws3, 'Sheet1');
    const buf3 = XLSX.write(wb3, { type: 'buffer', bookType: 'xlsx' });

    return parseAndPreviewBulkVendors(mockPrisma, buf3, 'missing_info.xlsx');
  }).then(({ rows }) => {
    assert(rows[0].status === 'NEW_VENDOR', 'Row with missing account/IFSC is marked NEW_VENDOR (Ready to Import)');
    assert(rows[0].warnings.includes('Missing Bank Account Number'), 'Notes Missing Bank Account Number');
    assert(rows[0].warnings.includes('Missing IFSC Code'), 'Notes Missing IFSC Code');
    assert(rows[0].warnings.includes('Missing Phone Number'), 'Notes Missing Phone Number');

    console.log('\n====================================================');
    console.log(` Summary: ${passedTests}/${totalTests} Tests Passed (${Math.round((passedTests/totalTests)*100)}%)`);
    console.log('====================================================\n');
  });
}

runTests();
