/**
 * Everest DPU EIP Import Service
 *
 * Orchestrates: EIP decrypt -> record parse -> validate -> DB insert
 * Prevents duplicates. Gracefully handles missing AES key.
 */

const { decryptEipFile } = require('./eipDecryptor');
const { parseDecryptedRecords, RECORD_STATUS } = require('./eipRecordParser');
const path = require('path');

/**
 * Import records from an EIP file into the database.
 *
 * @param {object} prisma            Prisma client
 * @param {object} params
 *   @param {string|Buffer} params.fileContent   Raw EIP file bytes
 *   @param {string}        params.fileName      e.g. "LOG_010826_M.eip"
 *   @param {string}        params.deviceSerial  e.g. "000000000000010"
 *   @param {string}        params.requestedBy   User ID or name
 * @returns {Promise<object>}  Import summary
 */
async function importEipFile(prisma, { fileContent, fileName, deviceSerial = '000000000000010', requestedBy = 'ADMIN' }) {
  const startTime = Date.now();

  // Step 1: Decrypt
  const decryptResult = decryptEipFile(fileContent, fileName, deviceSerial);

  if (!decryptResult.success) {
    return {
      success: false,
      importedCount: 0,
      rejectedCount: 0,
      totalFetched: 0,
      durationMs: Date.now() - startTime,
      fileName,
      error: decryptResult.error || 'EIP decryption failed',
      hint: 'Set the EVEREST_DPU_AES_KEY environment variable with the AES key from Everest Instruments.',
    };
  }

  // Step 2: Parse decrypted bytes into DTOs
  const { records, summary } = parseDecryptedRecords(decryptResult.records, decryptResult.meta);

  // Step 3: Filter to importable records (skip headers and INVALID records)
  const importable = records.filter(r =>
    r._status !== RECORD_STATUS.INVALID &&
    r.vendorId && r.quantity > 0
  );

  if (importable.length === 0) {
    return {
      success: false,
      importedCount: 0,
      rejectedCount: records.length,
      totalFetched: records.length,
      durationMs: Date.now() - startTime,
      fileName,
      error: 'No importable records after parsing. Field layout may need validation.',
      summary,
    };
  }

  // Step 4: DB import with duplicate prevention
  const vendors = await prisma.user.findMany({ where: { role: 'VENDOR' } });
  const vendorMap = new Map();
  vendors.forEach(v => {
    if (v.userId) vendorMap.set(v.userId.toString().trim().toUpperCase(), v.id);
  });

  // Fetch recent records for duplicate detection
  const recentRecords = await prisma.dailyRecord.findMany({
    take: 5000,
    orderBy: { createdAt: 'desc' },
    select: { vendorId: true, date: true, shift: true, quantity: true },
  });

  let importedCount = 0;
  let rejectedCount = 0;
  let duplicateCount = 0;
  const errors = [];

  for (const dto of importable) {
    const vendorDbId = vendorMap.get((dto.vendorId || '').toUpperCase());

    if (!vendorDbId) {
      rejectedCount++;
      errors.push(`Vendor ID "${dto.vendorId}" not found in database`);
      continue;
    }

    // Duplicate check
    const recordDate = new Date(dto.collectionDate);
    const isDuplicate = recentRecords.some(r =>
      r.vendorId === vendorDbId &&
      r.shift === dto.shift &&
      new Date(r.date).toISOString().split('T')[0] === dto.collectionDate &&
      Math.abs(r.quantity - dto.quantity) < 0.05
    );

    if (isDuplicate) {
      duplicateCount++;
      errors.push(`Duplicate: vendor ${dto.vendorId} on ${dto.collectionDate} (${dto.shift})`);
      continue;
    }

    try {
      await prisma.dailyRecord.create({
        data: {
          vendorId:     vendorDbId,
          quantity:     dto.quantity,
          fat:          dto.fat,
          snf:          dto.snf,
          shift:        dto.shift,
          baseRate:     dto.rate || 40.0,
          qualityBonus: 0,
          totalPrice:   dto.amount || (dto.quantity * (dto.rate || 40.0)),
          date:         recordDate,
        },
      });
      importedCount++;
    } catch (dbErr) {
      rejectedCount++;
      if (dbErr.code === 'P2002') {
        duplicateCount++;
        errors.push(`DB duplicate for vendor ${dto.vendorId}`);
      } else {
        errors.push(`DB error for vendor ${dto.vendorId}: ${dbErr.message}`);
      }
    }
  }

  const durationMs = Date.now() - startTime;

  // Log sync job
  try {
    await prisma.mcuSyncJob.create({
      data: {
        requestedBy,
        syncType:        'PENDRIVE',
        status:          importedCount > 0 ? 'COMPLETED' : 'FAILED',
        recordsReceived: importable.length,
        recordsImported: importedCount,
        rejected:        rejectedCount,
        duplicates:      duplicateCount,
        durationMs,
        errorMessage:    errors.length > 0 ? errors.slice(0, 5).join('; ') : null,
        completedAt:     new Date(),
      },
    });
  } catch (_) {}

  return {
    success:       importedCount > 0,
    totalFetched:  importable.length,
    importedCount,
    rejectedCount,
    duplicateCount,
    durationMs,
    fileName,
    errors,
    summary,
    _warning: 'EIP record field layout is UNVALIDATED — confirm with Everest Instruments before relying on production data.',
  };
}

module.exports = { importEipFile };
