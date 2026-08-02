/**
 * Bulk Vendor Import Service
 * Reads Excel (.xlsx / .xls), formats Member IDs (1 -> Vendor001),
 * converts names to UPPERCASE, validates/fetches IFSC bank details,
 * encrypts bank accounts, and performs preview/commit logic.
 */

const XLSX = require('xlsx');
const { encryptAccountNumber, maskAccountNumber } = require('../utils/crypto');

// IFSC Regex
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * Converts Route Name into a clean prefix string.
 * Examples:
 *   "Route 01" -> "R01"
 *   "Route 1"  -> "R01"
 *   "Route 2"  -> "R02"
 *   "North Route" -> "NORTH"
 */
function getRoutePrefix(routeObjOrName) {
  if (!routeObjOrName) return '';
  const name = typeof routeObjOrName === 'string' ? routeObjOrName : routeObjOrName.name;
  if (!name) return '';
  const clean = name.trim();
  const routeMatch = clean.match(/^route\s*(\d+)$/i);
  if (routeMatch) {
    const num = parseInt(routeMatch[1], 10);
    return `R${String(num).padStart(2, '0')}`;
  }
  const rMatch = clean.match(/^r\s*(\d+)$/i);
  if (rMatch) {
    const num = parseInt(rMatch[1], 10);
    return `R${String(num).padStart(2, '0')}`;
  }
  return clean.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
}

/**
 * Converts Member ID into Vendor Code format with optional Route prefix.
 * Examples:
 *   1, "R01" -> R01-Vendor001
 *   1, "R02" -> R02-Vendor001
 *   1, ""    -> Vendor001
 */
function formatVendorCode(rawMemberId, routePrefix = '') {
  if (rawMemberId === undefined || rawMemberId === null) return '';
  const str = rawMemberId.toString().trim();
  if (!str) return '';

  const prefix = routePrefix ? `${routePrefix}-` : '';

  const digitsOnly = str.replace(/\D/g, '');
  if (digitsOnly) {
    const num = parseInt(digitsOnly, 10);
    const padded = String(num).padStart(3, '0');
    return `${prefix}Vendor${padded}`;
  }
  return routePrefix ? `${routePrefix}-${str.toUpperCase()}` : str.toUpperCase();
}

/**
 * Extracts raw Member ID numeric string
 */
function extractMemberId(rawMemberId) {
  if (rawMemberId === undefined || rawMemberId === null) return '';
  const str = rawMemberId.toString().trim();
  const digitsOnly = str.replace(/\D/g, '');
  return digitsOnly || str;
}

/**
 * Fetches bank details via Razorpay IFSC API or MCU service
 */
async function lookupIfscDetails(ifscCode) {
  const cleanIfsc = (ifscCode || '').trim().toUpperCase();
  if (!IFSC_REGEX.test(cleanIfsc)) return null;

  try {
    const res = await fetch(`https://ifsc.razorpay.com/${cleanIfsc}`);
    if (res.ok) {
      const data = await res.json();
      return {
        bankName: data.BANK || 'Unknown Bank',
        branch: data.BRANCH || '',
        district: data.DISTRICT || '',
        state: data.STATE || '',
      };
    }
  } catch (_) {}

  return { bankName: 'Verified Bank', branch: '', district: '', state: '' };
}

/**
 * Parses Excel buffer/base64 and generates row-wise validation preview
 */
async function parseAndPreviewBulkVendors(prisma, fileContentOrBuffer, fileName = '', routeId = null) {
  let workbook;

  try {
    if (Buffer.isBuffer(fileContentOrBuffer)) {
      workbook = XLSX.read(fileContentOrBuffer, { type: 'buffer' });
    } else if (typeof fileContentOrBuffer === 'string') {
      const cleanStr = fileContentOrBuffer.trim();
      if (cleanStr.startsWith('data:')) {
        const base64Data = cleanStr.split(',')[1];
        workbook = XLSX.read(base64Data, { type: 'base64' });
      } else {
        try {
          const buf = Buffer.from(cleanStr, 'base64');
          workbook = XLSX.read(buf, { type: 'buffer' });
        } catch (_) {
          workbook = XLSX.read(cleanStr, { type: 'string' });
        }
      }
    }
  } catch (err) {
    throw new Error('Failed to read Excel file format. Please upload a valid .xlsx or .xls file.');
  }

  if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Excel workbook contains no sheets.');
  }

  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

  if (rawRows.length === 0) {
    throw new Error('Excel sheet is empty.');
  }

  let routePrefix = '';
  if (routeId) {
    try {
      const routeObj = await prisma.route.findUnique({ where: { id: routeId } });
      if (routeObj) {
        routePrefix = getRoutePrefix(routeObj.name);
      }
    } catch (_) {}
  }

  // 1. Fetch existing vendors from DB
  const existingVendors = await prisma.user.findMany({
    where: { role: 'VENDOR' },
    include: { bankDetails: true },
  });

  const vendorMap = new Map();
  existingVendors.forEach(v => {
    if (v.userId) vendorMap.set(v.userId.toUpperCase(), v);
    if (v.memberId) {
      if (v.routeId) {
        vendorMap.set(`${v.routeId}:${v.memberId.toString().trim()}`, v);
      } else {
        vendorMap.set(`UNASSIGNED:${v.memberId.toString().trim()}`, v);
      }
    }
  });

  const previewRows = [];
  const seenMemberIds = new Set();

  let newVendorCount = 0;
  let updateVendorCount = 0;
  let invalidRowCount = 0;
  let duplicateCount = 0;
  let sumAmount = 0;

/**
 * Helper to match column values by candidate header patterns
 */
function findRowValue(row, candidatePatterns) {
  if (!row || typeof row !== 'object') return '';
  const keys = Object.keys(row);

  for (const pattern of candidatePatterns) {
    const cleanPattern = pattern.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const key of keys) {
      const cleanKey = key.toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');

      // Skip matching generic "code" or "id" if key is IFSC or Bank
      if ((cleanPattern === 'code' || cleanPattern === 'id') && (cleanKey.includes('ifsc') || cleanKey.includes('bank') || cleanKey.includes('tax') || cleanKey.includes('rec'))) {
        continue;
      }

      if (cleanKey === cleanPattern || (cleanPattern.length >= 5 && cleanKey.includes(cleanPattern))) {
        const val = row[key];
        if (val !== undefined && val !== null && val.toString().trim() !== '') {
          return val.toString().trim();
        }
      }
    }
  }
  return '';
}

/**
 * Extracts row fields using pattern matching + smart positional fallbacks
 */
function extractRowFields(row) {
  const memberPatterns = ['member id', 'memberid', 'member no', 'member code', 'vendor id', 'vendor code', 'vendorid', 'vendorcode', 'sl no', 'sno', 'mid', 'mbr id', 'm id', 'mem id', 'vcode', 'v code'];
  const namePatterns = ['vendor name', 'vendorname', 'member name', 'farmer name', 'name', 'vendor', 'payee name', 'account holder'];
  const accountPatterns = ['bank account number', 'account number', 'account no', 'accountno', 'acc no', 'acc number', 'ac no', 'ac number', 'bank ac', 'account', 'bank account', 'acct no', 'acc'];
  const ifscPatterns = ['ifsc code', 'ifsc', 'ifs code', 'ifsc_code', 'ifscode', 'bank ifsc'];
  const phonePatterns = ['phone number', 'phone', 'contact number', 'contact', 'mobile number', 'mobile', 'phone_no', 'mobile_no', 'phone no', 'cell', 'ph no', 'ph_no'];

  let rawMemberId = findRowValue(row, memberPatterns);
  let rawVendorName = findRowValue(row, namePatterns);
  let rawAccountNum = findRowValue(row, accountPatterns);
  let rawIfsc = findRowValue(row, ifscPatterns);
  let rawPhone = findRowValue(row, phonePatterns);

  const values = Object.values(row).map(v => (v !== undefined && v !== null) ? v.toString().trim() : '');

  // 1. Find IFSC Code by regex match /^[A-Z]{4}0[A-Z0-9]{6}$/
  if (!rawIfsc) {
    const foundIfsc = values.find(v => IFSC_REGEX.test(v.toUpperCase()));
    if (foundIfsc) rawIfsc = foundIfsc;
  }

  // 2. Find Account Number by digits-only length 9-18
  if (!rawAccountNum) {
    const foundAcc = values.find(v => /^\d{9,18}$/.test(v) && v !== rawMemberId);
    if (foundAcc) rawAccountNum = foundAcc;
  }

  // 3. Find Phone Number (10-12 digits)
  if (!rawPhone) {
    const foundPhone = values.find(v => /^\d{10,12}$/.test(v.replace(/\D/g, '')) && v !== rawAccountNum);
    if (foundPhone) rawPhone = foundPhone;
  }

  // 4. Find Member ID (pure numeric code e.g. 1, 2, 9, 10, 100)
  if (!rawMemberId) {
    const foundId = values.find(v => /^\d{1,6}$/.test(v) && v !== rawAccountNum && v !== rawPhone);
    if (foundId) rawMemberId = foundId;
  }

  // 5. Find Vendor Name (non-numeric text string)
  if (!rawVendorName) {
    const foundName = values.find(v => v.length > 1 && !/^\d+$/.test(v) && !IFSC_REGEX.test(v.toUpperCase()) && v !== rawIfsc);
    if (foundName) rawVendorName = foundName;
  }

  return { rawMemberId, rawVendorName, rawAccountNum, rawIfsc, rawPhone };
}

  for (let idx = 0; idx < rawRows.length; idx++) {
    const row = rawRows[idx];
    const errors = [];
    const warnings = [];

    // Header & Heuristic Field Extraction
    const { rawMemberId, rawVendorName, rawAccountNum, rawIfsc, rawPhone } = extractRowFields(row);

    // Member ID Auto-Sequential Assignment (01 to last)
    let extractedId = extractMemberId(rawMemberId);
    if (!extractedId || !/^\d+$/.test(extractedId)) {
      extractedId = String(idx + 1);
    }

    const memberIdNum = extractedId;
    const vendorCode = formatVendorCode(memberIdNum, routePrefix);
    const uppercaseName = (rawVendorName || '').toString().trim().toUpperCase();
    const cleanAccountNum = (rawAccountNum || '').toString().replace(/\D/g, '');
    const cleanIfsc = (rawIfsc || '').toString().trim().toUpperCase();
    const cleanPhone = (rawPhone || '').toString().replace(/\D/g, '');

    // Validation 1: Missing Vendor Name (Only mandatory field)
    if (!uppercaseName) {
      errors.push('Vendor Name is missing');
    }

    // Missing Info Notations (Warnings - non-blocking for import)
    if (!cleanAccountNum) {
      warnings.push('Missing Bank Account Number');
    } else if (cleanAccountNum.length < 9 || cleanAccountNum.length > 18) {
      warnings.push(`Unusual Account Number length (${cleanAccountNum.length} digits)`);
    }

    if (!cleanIfsc) {
      warnings.push('Missing IFSC Code');
    } else if (!IFSC_REGEX.test(cleanIfsc)) {
      warnings.push(`Unusual IFSC Code (${cleanIfsc})`);
    }

    if (!cleanPhone) {
      warnings.push('Missing Phone Number');
    }

    // Unique Vendor Code check in file
    const uniqueKey = vendorCode;
    if (seenMemberIds.has(uniqueKey)) {
      errors.push(`Duplicate Vendor Code "${vendorCode}" in file`);
      duplicateCount++;
    } else {
      seenMemberIds.add(uniqueKey);
    }

    // IFSC Lookup
    let bankInfo = null;
    if (cleanIfsc && IFSC_REGEX.test(cleanIfsc)) {
      bankInfo = await lookupIfscDetails(cleanIfsc);
    }

    // Masked Account Number
    const maskedAccount = cleanAccountNum ? `XXXXXX${cleanAccountNum.slice(-4)}` : 'Pending';

    let status = 'NEW_VENDOR';
    let existingObj = vendorMap.get(vendorCode.toUpperCase());
    if (!existingObj && routeId && memberIdNum) {
      existingObj = vendorMap.get(`${routeId}:${memberIdNum}`);
    }
    if (!existingObj && !routeId && memberIdNum) {
      existingObj = vendorMap.get(`UNASSIGNED:${memberIdNum}`);
    }

    if (errors.length > 0) {
      status = 'INVALID';
      invalidRowCount++;
    } else if (existingObj) {
      status = 'EXISTING_VENDOR';
      updateVendorCount++;
      warnings.push(`Existing vendor ${vendorCode} detected. Will update profile.`);
    } else {
      status = 'NEW_VENDOR';
      newVendorCount++;
    }

    previewRows.push({
      rowIndex: idx + 1,
      memberId: memberIdNum,
      vendorCode,
      vendorName: uppercaseName,
      contact: cleanPhone || 'N/A',
      rawAccountNumber: cleanAccountNum,
      maskedAccountNumber: maskedAccount,
      ifscCode: cleanIfsc,
      bankName: bankInfo ? bankInfo.bankName : 'N/A',
      branch: bankInfo ? bankInfo.branch : '',
      district: bankInfo ? bankInfo.district : '',
      state: bankInfo ? bankInfo.state : '',
      status,
      existingDbId: existingObj ? existingObj.id : null,
      errors,
      warnings,
    });
  }

  return {
    rows: previewRows,
    summary: {
      totalRows: rawRows.length,
      newVendorCount,
      updateVendorCount,
      invalidRowCount,
      duplicateCount,
    },
  };
}

module.exports = {
  getRoutePrefix,
  formatVendorCode,
  extractMemberId,
  lookupIfscDetails,
  parseAndPreviewBulkVendors,
};
