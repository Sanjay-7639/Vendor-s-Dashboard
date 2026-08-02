/**
 * DPU Validation & Duplicate Detection Engine
 * Validates parsed DPU collection records against active database vendors,
 * range thresholds, date/shift rules, and duplicate checks.
 */

const crypto = require('crypto');

// Helper to fetch system pricing rates
const getSystemRate = async (prisma, key, fallback) => {
  try {
    const s = await prisma.systemSettings.findUnique({ where: { key } });
    return s ? parseFloat(s.value) : fallback;
  } catch (_) {
    return fallback;
  }
};

const calcPricing = async (prisma, quantity, fat) => {
  const baseRate = await getSystemRate(prisma, 'milk_rate_fat', 40.0);
  const bonusPerFat = await getSystemRate(prisma, 'quality_bonus_per_fat', 5.0);
  const fatThreshold = await getSystemRate(prisma, 'fat_threshold', 3.5);
  const qualityBonus = fat > fatThreshold ? (fat - fatThreshold) * bonusPerFat : 0;
  const totalPrice = quantity * (baseRate + qualityBonus);
  return { baseRate, qualityBonus, totalPrice };
};

/**
 * Validates array of parsed record DTOs and checks for duplicates in the DB.
 */
async function validateAndPreview(prisma, parsedRecords) {
  if (!Array.isArray(parsedRecords) || parsedRecords.length === 0) {
    return {
      rows: [],
      summary: { totalRows: 0, validCount: 0, invalidCount: 0, duplicateCount: 0, totalQuantity: 0, totalAmount: 0 },
    };
  }

  // 1. Fetch vendors for validation map
  const vendors = await prisma.user.findMany({ where: { role: 'VENDOR' } });
  const vendorMap = new Map();
  vendors.forEach(v => {
    if (v.userId) vendorMap.set(v.userId.toString().trim().toUpperCase(), v);
    vendorMap.set(v.id.toString(), v);
  });

  // 2. Fetch recent DailyRecords for duplicate detection
  const recentRecords = await prisma.dailyRecord.findMany({
    take: 2000,
    orderBy: { createdAt: 'desc' },
    select: { id: true, vendorId: true, date: true, shift: true, quantity: true, fat: true, totalPrice: true },
  });

  const previewRows = [];
  let validCount = 0;
  let invalidCount = 0;
  let duplicateCount = 0;
  let sumQuantity = 0;
  let sumAmount = 0;

  for (let i = 0; i < parsedRecords.length; i++) {
    const r = parsedRecords[i];
    const errors = [];
    const warnings = [];

    // Clean Vendor ID
    const rawVendorId = (r.vendorUserId || '').toString().trim();
    const vendorObj = vendorMap.get(rawVendorId.toUpperCase());
    const vendorDbId = vendorObj ? vendorObj.id : null;
    const vendorName = vendorObj ? vendorObj.name : 'Unknown Vendor';

    if (!rawVendorId) {
      errors.push('Vendor ID is missing');
    } else if (!vendorObj) {
      errors.push(`Vendor ID "${rawVendorId}" does not exist in database`);
    }

    // Range checks
    if (isNaN(r.quantity) || r.quantity <= 0) {
      errors.push(`Invalid Milk Quantity (${r.quantity} L). Must be greater than 0.`);
    }
    if (isNaN(r.fat) || r.fat < 0) {
      errors.push(`Invalid Fat % (${r.fat}). Must be >= 0.`);
    }
    if (isNaN(r.snf) || r.snf < 0) {
      errors.push(`Invalid SNF % (${r.snf}). Must be >= 0.`);
    }

/**
 * Flexible Date Parser
 * Handles ISO, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, YYYYMMDD, DDMMYYYY, and timestamp formats.
 */
function parseFlexiDate(dateStr) {
  if (!dateStr) return null;
  const str = dateStr.toString().trim();
  if (!str) return null;

  // 1. Check DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (with optional time)
  const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const hour = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
    const min = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const sec = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;

    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month, day, hour, min, sec));
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 2. Check DD/MM/YY or DD-MM-YY
  const dmyShortMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
  if (dmyShortMatch) {
    const day = parseInt(dmyShortMatch[1], 10);
    const month = parseInt(dmyShortMatch[2], 10) - 1;
    const year = 2000 + parseInt(dmyShortMatch[3], 10);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month, day));
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 3. Check YYYY-MM-DD or YYYY/MM/DD (ISO style with time)
  const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const hour = ymdMatch[4] ? parseInt(ymdMatch[4], 10) : 0;
    const min = ymdMatch[5] ? parseInt(ymdMatch[5], 10) : 0;
    const sec = ymdMatch[6] ? parseInt(ymdMatch[6], 10) : 0;

    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month, day, hour, min, sec));
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 4. Check Raw DPU Integer: YYYYMMDD or DDMMYYYY
  if (/^\d{8}$/.test(str)) {
    if (str.startsWith('20')) {
      const year = parseInt(str.substring(0, 4), 10);
      const month = parseInt(str.substring(4, 6), 10) - 1;
      const day = parseInt(str.substring(6, 8), 10);
      if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        return new Date(Date.UTC(year, month, day));
      }
    } else {
      const day = parseInt(str.substring(0, 2), 10);
      const month = parseInt(str.substring(2, 4), 10) - 1;
      const year = parseInt(str.substring(4, 8), 10);
      if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        return new Date(Date.UTC(year, month, day));
      }
    }
  }

  // Fallback to standard JavaScript Date parser
  const stdDate = new Date(str);
  if (!isNaN(stdDate.getTime())) {
    return stdDate;
  }

  return null;
}

    // Shift check
    const shift = (r.shift || 'MORNING').toUpperCase().includes('EV') ? 'EVENING' : 'MORNING';

    // Date parsing - Flexi Date Parser
    let recordDate = new Date();
    if (r.dateStr) {
      const parsedD = parseFlexiDate(r.dateStr);
      if (parsedD && !isNaN(parsedD.getTime())) {
        recordDate = parsedD;
      } else {
        warnings.push(`Could not parse date "${r.dateStr}". Assigned to current date.`);
      }
    }

    // Pricing calculation
    let baseRate = r.rate || 40.0;
    let qualityBonus = 0;
    let totalPrice = r.amount;

    if (!totalPrice || totalPrice <= 0) {
      const pricing = await calcPricing(prisma, r.quantity || 0, r.fat || 0);
      baseRate = pricing.baseRate;
      qualityBonus = pricing.qualityBonus;
      totalPrice = pricing.totalPrice;
    }

    // Duplicate detection check
    let isDuplicate = false;
    if (vendorDbId && r.quantity > 0) {
      const dateDayStr = recordDate.toISOString().split('T')[0];
      const match = recentRecords.find(dbR => {
        if (dbR.vendorId !== vendorDbId) return false;
        if (dbR.shift !== shift) return false;
        const dbDateDayStr = new Date(dbR.date).toISOString().split('T')[0];
        if (dbDateDayStr !== dateDayStr) return false;
        // Same quantity within 0.05 margin
        return Math.abs(dbR.quantity - r.quantity) < 0.05;
      });

      if (match) {
        isDuplicate = true;
        warnings.push(`Duplicate collection record detected for vendor ${rawVendorId} on ${dateDayStr} (${shift} shift, ${r.quantity}L).`);
      }
    }

    // Status assignment
    let status = 'VALID';
    if (errors.length > 0) {
      status = 'INVALID';
      invalidCount++;
    } else if (isDuplicate) {
      status = 'DUPLICATE';
      duplicateCount++;
      validCount++; // Can still be explicitly imported if user chooses
    } else {
      status = 'VALID';
      validCount++;
    }

    if (errors.length === 0) {
      sumQuantity += r.quantity;
      sumAmount += totalPrice;
    }

    previewRows.push({
      rowIndex: i + 1,
      machineRecordId: r.machineRecordId || null,
      rawVendorId,
      vendorDbId,
      vendorName,
      date: recordDate.toISOString(),
      shift,
      quantity: r.quantity,
      fat: r.fat,
      snf: r.snf,
      baseRate,
      qualityBonus,
      totalPrice,
      status,
      errors,
      warnings,
    });
  }

  return {
    rows: previewRows,
    summary: {
      totalRows: parsedRecords.length,
      validCount,
      invalidCount,
      duplicateCount,
      totalQuantity: parseFloat(sumQuantity.toFixed(2)),
      totalAmount: parseFloat(sumAmount.toFixed(2)),
    },
  };
}

/**
 * Calculates SHA-256 hash of file content buffer for file metadata logging
 */
function calculateFileHash(bufferOrContent) {
  const hash = crypto.createHash('sha256');
  if (typeof bufferOrContent === 'string') {
    hash.update(bufferOrContent, 'utf-8');
  } else {
    hash.update(bufferOrContent);
  }
  return hash.digest('hex');
}

module.exports = {
  validateAndPreview,
  calculateFileHash,
};
