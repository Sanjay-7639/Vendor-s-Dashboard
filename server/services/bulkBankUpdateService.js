/**
 * Bulk Account Information Preview & Comparison Service
 *
 * Parses multi-sheet / multi-section Excel (.xlsx / .xls / .csv) workbooks,
 * decrypts existing BankDetails from PostgreSQL, compares Existing vs Incoming
 * (Name, Account Number, Bank Name, IFSC Code), detects collisions/typos,
 * and NEVER deletes any existing vendor or record.
 */

const XLSX = require('xlsx');
const { decryptAccountNumber } = require('../utils/crypto');
const { IFSC_REGEX, rectifyIfscCode, normalizeBankLabel, lookupIfsc } = require('./ifscService');

function normalizeAccCompare(acc) {
  return (acc || '').toString().replace(/\D/g, '').replace(/^0+/, '');
}

function normalizeText(val) {
  return (val || '').toString().trim().replace(/\s+/g, ' ').toUpperCase();
}

function safeDecryptAccount(raw) {
  if (!raw) return '';
  const str = raw.toString().trim();
  if (!str.includes(':')) return str;
  try {
    return decryptAccountNumber(str);
  } catch (_) {
    return str;
  }
}

/**
 * Resolve a section banner or sheet name to a database Route record.
 */
function resolveRouteFromHint(hintText, routes) {
  if (!hintText || !Array.isArray(routes) || routes.length === 0) return null;
  const upper = hintText.toUpperCase();

  // Check explicit 101 route before general LATHUVADI
  if (/\b101\b/.test(upper)) {
    const r101 = routes.find((r) => r.name.toUpperCase().includes('101'));
    if (r101) return r101;
  }
  if (upper.includes('LATHUVADI') || upper.includes('LATHUVADHI') || upper.includes('J50')) {
    const rJ50 = routes.find((r) => r.name.toUpperCase().includes('J50')) ||
      routes.find((r) => r.name.toUpperCase().includes('LATHU'));
    if (rJ50) return rJ50;
  }
  if (upper.includes('UDUMBIAM') || upper.includes('UDUMBIYAM')) {
    const rUd = routes.find((r) => r.name.toUpperCase().includes('UDUMB'));
    if (rUd) return rUd;
  }

  return routes.find((r) => upper.includes(r.name.toUpperCase())) || null;
}

/**
 * Parse a worksheet matrix (array of arrays) supporting title banners,
 * custom header row offset (e.g. row 4), and mid-sheet section switches
 * (such as "SANJAY DAIRY FORM PAYMENT DETAILS - 101" inside LATHUVADI).
 */
function extractRowsFromSheetMatrix(aoa, sheetName, routes, forcedRoute) {
  const extracted = [];
  let currentHeaderMap = null;
  let currentRoute = forcedRoute || resolveRouteFromHint(sheetName, routes);

  const headerPatterns = {
    sno: ['s.no', 'sno', 'sl no', 'sl.no', 'serial'],
    memberId: ['m.no', 'mno', 'm no', 'member id', 'memberid', 'member no', 'member code', 'vendor id', 'vendor code', 'mid'],
    name: ['member name', 'vendor name', 'farmer name', 'account holder', 'name'],
    account: ['a/c no', 'ac no', 'account number', 'account no', 'bank account number', 'acc no', 'acc number', 'account', 'bank ac'],
    bank: ['bank name', 'bank'],
    ifsc: ['ifsc code', 'ifsc', 'ifs code', 'isfc code'],
  };

  const matchHeaderCol = (cellText, patterns) => {
    const clean = (cellText || '').toString().trim().toLowerCase().replace(/\s+/g, ' ');
    const compact = clean.replace(/[^a-z0-9]/g, '');
    if (!compact) return false;
    return patterns.some((p) => compact === p.replace(/[^a-z0-9]/g, '') || clean === p);
  };

  for (let r = 0; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const nonEmptyCells = row.map((c) => (c ?? '').toString().trim()).filter(Boolean);
    if (nonEmptyCells.length === 0) continue;

    const rowJoined = nonEmptyCells.join(' ');

    // Detect banner lines that switch section route (e.g. "... - 101" or "... - UDUMBIAM")
    if (!forcedRoute && nonEmptyCells.length <= 2 && /PAYMENT DETAILS|DAIRY FORM/i.test(rowJoined)) {
      const detected = resolveRouteFromHint(rowJoined, routes);
      if (detected) currentRoute = detected;
      continue;
    }

    // Detect header row
    const colMap = {};
    row.forEach((cell, cIdx) => {
      const text = (cell ?? '').toString().trim();
      if (!text) return;
      if (colMap.sno === undefined && matchHeaderCol(text, headerPatterns.sno)) colMap.sno = cIdx;
      else if (colMap.memberId === undefined && matchHeaderCol(text, headerPatterns.memberId)) colMap.memberId = cIdx;
      else if (colMap.name === undefined && matchHeaderCol(text, headerPatterns.name)) colMap.name = cIdx;
      else if (colMap.account === undefined && matchHeaderCol(text, headerPatterns.account)) colMap.account = cIdx;
      else if (colMap.bank === undefined && matchHeaderCol(text, headerPatterns.bank)) colMap.bank = cIdx;
      else if (colMap.ifsc === undefined && matchHeaderCol(text, headerPatterns.ifsc)) colMap.ifsc = cIdx;
    });

    if (colMap.name !== undefined || colMap.account !== undefined || (colMap.memberId !== undefined && colMap.ifsc !== undefined)) {
      currentHeaderMap = colMap;
      continue;
    }

    // Skip banner/date/footer/TOTAL rows
    if (/^\s*(DATE\s*:|A\/C\s*NO\s*:|GENRAL\s*STATEMENT)/i.test(rowJoined)) continue;
    if (nonEmptyCells.some((c) => /^TOTAL$/i.test(c))) continue;
    if (!currentHeaderMap) continue;

    const getCell = (key) => {
      const idx = currentHeaderMap[key];
      return idx === undefined ? '' : (row[idx] ?? '').toString().trim();
    };

    const rawSNo = getCell('sno');
    const rawMemberId = getCell('memberId');
    const rawName = getCell('name');
    const rawAccount = getCell('account');
    const rawBank = getCell('bank');
    const rawIfsc = getCell('ifsc');

    // Skip blank data rows
    if (!rawName && !rawAccount && !rawIfsc && !rawBank) continue;

    // Extract clean values preserving leading zeros in account numbers
    const cleanMemberId = rawMemberId ? rawMemberId.replace(/\D/g, '') || rawMemberId.trim() : '';
    const cleanName = rawName.replace(/\s+/g, ' ').trim().toUpperCase();
    const cleanAccount = rawAccount.replace(/\D/g, '');
    const cleanBank = rawBank.replace(/\s+/g, ' ').trim();
    const cleanIfsc = rawIfsc.replace(/\s+/g, '').trim().toUpperCase();

    extracted.push({
      sheetName,
      excelRowNumber: r + 1,
      sNo: rawSNo,
      memberId: cleanMemberId,
      routeId: currentRoute ? currentRoute.id : null,
      routeName: currentRoute ? currentRoute.name : 'Auto / Unmapped',
      name: cleanName,
      accountNumber: cleanAccount,
      bankName: cleanBank,
      ifscCode: cleanIfsc,
    });
  }

  return extracted;
}

/**
 * Parse workbook and build side-by-side Existing vs Newly Updating diff preview.
 */
async function previewBulkBankUpdates(prisma, {
  fileContent,
  fileName = 'bulk_accounts.xlsx',
  routeId = null,
  sheetName = 'ALL',
  matchMode = 'ROUTE_MEMBER_ID',
}) {
  let workbook;
  try {
    if (Buffer.isBuffer(fileContent)) {
      workbook = XLSX.read(fileContent, { type: 'buffer', raw: false });
    } else if (typeof fileContent === 'string') {
      const cleanStr = fileContent.trim();
      const base64Data = cleanStr.startsWith('data:') ? cleanStr.split(',')[1] : cleanStr;
      workbook = XLSX.read(Buffer.from(base64Data, 'base64'), { type: 'buffer', raw: false });
    }
  } catch (_) {
    throw new Error('Failed to read Excel file. Please upload a valid .xlsx, .xls, or .csv file.');
  }

  if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Uploaded workbook contains no sheets.');
  }

  const routes = await prisma.route.findMany({ orderBy: { name: 'asc' } });
  const forcedRoute = routeId ? routes.find((r) => r.id === routeId) || null : null;

  // Skip summary / cross-route rollup sheets like TOTAL PAYMENT and SBI ACC unless explicitly selected
  const targetSheets = sheetName && sheetName !== 'ALL'
    ? workbook.SheetNames.filter((s) => s === sheetName)
    : workbook.SheetNames.filter((s) => !/^(TOTAL\s*PAYMENT|SBI\s*ACC)$/i.test(s.trim()));

  const parsedRows = [];
  for (const sName of targetSheets) {
    const ws = workbook.Sheets[sName];
    if (!ws) continue;
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
    const rowsFromSheet = extractRowsFromSheetMatrix(aoa, sName, routes, forcedRoute);
    parsedRows.push(...rowsFromSheet);
  }

  if (parsedRows.length === 0) {
    throw new Error('No vendor account rows found in the selected sheet(s). Check that columns include M.NO, MEMBER NAME, A/C NO, BANK, and IFSC CODE.');
  }

  const existingVendors = await prisma.user.findMany({
    where: { role: 'VENDOR' },
    include: { bankDetails: true, route: true },
    orderBy: [{ route: { name: 'asc' } }, { userId: 'asc' }],
  });

  // Build fast lookup indexes
  const byRouteMember = new Map();
  const byNormAccount = new Map();
  const byNormName = new Map();

  for (const v of existingVendors) {
    const decAcc = safeDecryptAccount(v.bankDetails?.accountNumber);
    const vWithDec = {
      ...v,
      decryptedAccount: decAcc,
      bankName: (v.bankDetails?.bankName || '').trim(),
      ifscCode: (v.bankDetails?.ifscCode || '').trim().toUpperCase(),
    };

    if (v.routeId && v.memberId) {
      byRouteMember.set(`${v.routeId}:${v.memberId.toString().trim()}`, vWithDec);
    }
    const nAcc = normalizeAccCompare(decAcc);
    if (nAcc) {
      const list = byNormAccount.get(nAcc) || [];
      list.push(vWithDec);
      byNormAccount.set(nAcc, list);
    }
    const nName = normalizeText(v.name);
    if (nName) {
      const list = byNormName.get(`${v.routeId || 'NONE'}:${nName}`) || [];
      list.push(vWithDec);
      byNormName.set(`${v.routeId || 'NONE'}:${nName}`, list);
    }
  }

  const diffRows = [];
  let differentCount = 0;
  let unchangedCount = 0;
  let notInDbCount = 0;
  let skippedCount = 0;
  let nameChangeCount = 0;
  let accountChangeCount = 0;
  let bankOrIfscChangeCount = 0;
  let warningCount = 0;

  const rowIfscMemo = new Map();
  const resolveRowIfsc = async (rawIfsc) => {
    if (!rawIfsc) return null;
    if (!rowIfscMemo.has(rawIfsc)) {
      rowIfscMemo.set(rawIfsc, await lookupIfsc(rawIfsc));
    }
    return rowIfscMemo.get(rawIfsc);
  };

  for (let i = 0; i < parsedRows.length; i++) {
    const row = parsedRows[i];
    const warnings = [];

    if (!row.name && !row.accountNumber) {
      skippedCount++;
      continue;
    }

    const ifscRect = rectifyIfscCode(row.ifscCode);
    let resolvedIfsc = ifscRect.rectified;
    let ifscRectifiedFrom = null;
    let resolvedBankName = normalizeBankLabel(row.bankName, resolvedIfsc);

    if (row.ifscCode) {
      const lookupRes = await resolveRowIfsc(row.ifscCode);
      if (lookupRes && lookupRes.valid) {
        resolvedIfsc = lookupRes.ifsc;
        if (lookupRes.rectifiedFrom) {
          ifscRectifiedFrom = lookupRes.rectifiedFrom;
          warnings.push(`Auto-rectified IFSC "${lookupRes.rectifiedFrom}" -> "${lookupRes.ifsc}" (${lookupRes.bank})`);
        }
        if (lookupRes.bank) {
          resolvedBankName = lookupRes.bank;
        }
      } else {
        warnings.push(lookupRes?.message || `Invalid IFSC format "${row.ifscCode}" (e.g. CNRB0001302 or IDIB0PLB001)`);
      }
    }

    if (row.accountNumber && (row.accountNumber.length < 9 || row.accountNumber.length > 18)) {
      warnings.push(`Unusual account length (${row.accountNumber.length} digits)`);
    }
    if (!row.accountNumber) {
      warnings.push('No A/C NO in Excel row — existing account number will be kept unchanged');
    }

    // Match target DB vendor
    let matched = null;
    let matchedBy = null;

    if (matchMode === 'ACCOUNT_NUMBER' && row.accountNumber) {
      const accMatches = byNormAccount.get(normalizeAccCompare(row.accountNumber)) || [];
      matched = (row.routeId ? accMatches.find((m) => m.routeId === row.routeId) : null) || accMatches[0] || null;
      if (matched) matchedBy = 'ACCOUNT_NUMBER';
    }

    if (!matched && row.routeId && row.memberId) {
      matched = byRouteMember.get(`${row.routeId}:${row.memberId}`) || null;
      if (matched) matchedBy = 'ROUTE_MEMBER_ID';
    }

    if (!matched && matchMode === 'AUTO' && row.accountNumber) {
      const accMatches = byNormAccount.get(normalizeAccCompare(row.accountNumber)) || [];
      matched = (row.routeId ? accMatches.find((m) => m.routeId === row.routeId) : null) || accMatches[0] || null;
      if (matched) matchedBy = 'ACCOUNT_NUMBER';
    }

    if (!matched) {
      notInDbCount++;
      if (row.accountNumber) {
        const accHolder = (byNormAccount.get(normalizeAccCompare(row.accountNumber)) || [])[0];
        if (accHolder) {
          warnings.push(
            `Account ${row.accountNumber} exists on DB ${accHolder.userId} (M.NO ${accHolder.memberId || '-'}, "${accHolder.name}")`
          );
        }
      }
      if (warnings.length > 0) warningCount++;

      diffRows.push({
        key: `${row.sheetName}:${row.excelRowNumber}`,
        sheetName: row.sheetName,
        excelRowNumber: row.excelRowNumber,
        sNo: row.sNo,
        memberId: row.memberId,
        routeName: row.routeName,
        status: 'NOT_IN_DB',
        matchedBy: null,
        existing: null,
        incoming: {
          name: row.name,
          accountNumber: row.accountNumber,
          bankName: resolvedBankName,
          ifscCode: resolvedIfsc,
          ifscRectifiedFrom,
        },
        changes: {
          nameChanged: false,
          accountChanged: false,
          leadingZeroOnly: false,
          bankChanged: false,
          ifscChanged: false,
        },
        warnings,
      });
      continue;
    }

    // Check if Excel account currently belongs to a different memberId in DB
    if (row.accountNumber) {
      const accMatches = byNormAccount.get(normalizeAccCompare(row.accountNumber)) || [];
      const otherHolder = accMatches.find((m) => m.id !== matched.id && m.routeId === matched.routeId);
      if (otherHolder) {
        warnings.push(
          `Account ${row.accountNumber} is currently assigned to DB ${otherHolder.userId} (M.NO ${otherHolder.memberId}, "${otherHolder.name}")`
        );
      }
    }

    const existingName = (matched.name || '').trim();
    const existingAcc = (matched.decryptedAccount || '').trim();
    const existingBank = (matched.bankName || '').trim();
    const existingIfsc = (matched.ifscCode || '').trim().toUpperCase();

    const nameChanged = Boolean(row.name) && normalizeText(existingName) !== normalizeText(row.name);
    const accountChanged = Boolean(row.accountNumber) && existingAcc !== row.accountNumber;
    const leadingZeroOnly = accountChanged && normalizeAccCompare(existingAcc) === normalizeAccCompare(row.accountNumber);
    const bankChanged = Boolean(resolvedBankName) &&
      existingBank.toUpperCase() !== resolvedBankName.toUpperCase() &&
      !(existingBank === 'Pending' && !resolvedBankName);
    const ifscChanged = Boolean(resolvedIfsc) && existingIfsc !== resolvedIfsc;

    const hasDiff = nameChanged || accountChanged || ifscChanged || bankChanged;

    if (nameChanged && accountChanged && existingAcc && normalizeAccCompare(existingAcc) !== normalizeAccCompare(row.accountNumber)) {
      warnings.push(`Both Name ("${existingName}" -> "${row.name}") AND Account differ — verify M.NO alignment before updating`);
    }

    if (warnings.length > 0) warningCount++;

    if (hasDiff) {
      differentCount++;
      if (nameChanged) nameChangeCount++;
      if (accountChanged) accountChangeCount++;
      if (bankChanged || ifscChanged) bankOrIfscChangeCount++;
    } else {
      unchangedCount++;
    }

    diffRows.push({
      key: `${row.sheetName}:${row.excelRowNumber}:${matched.id}`,
      sheetName: row.sheetName,
      excelRowNumber: row.excelRowNumber,
      sNo: row.sNo,
      memberId: row.memberId,
      routeName: matched.route?.name || row.routeName,
      status: hasDiff ? 'DIFFERENT' : 'UNCHANGED',
      matchedBy,
      existing: {
        dbUserId: matched.id,
        userId: matched.userId,
        memberId: matched.memberId || '',
        routeName: matched.route?.name || '',
        name: existingName,
        accountNumber: existingAcc,
        bankName: existingBank,
        ifscCode: existingIfsc,
      },
      incoming: {
        name: row.name,
        accountNumber: row.accountNumber,
        bankName: resolvedBankName,
        ifscCode: resolvedIfsc,
        ifscRectifiedFrom,
      },
      changes: {
        nameChanged,
        accountChanged,
        leadingZeroOnly,
        bankChanged,
        ifscChanged,
      },
      warnings,
    });
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    matchMode,
    rows: diffRows,
    summary: {
      totalScanned: parsedRows.length,
      differentCount,
      unchangedCount,
      notInDbCount,
      skippedCount,
      nameChangeCount,
      accountChangeCount,
      bankOrIfscChangeCount,
      warningCount,
    },
  };
}

module.exports = {
  previewBulkBankUpdates,
  safeDecryptAccount,
};
