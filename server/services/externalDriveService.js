const fs = require('fs');
const path = require('path');

// ── Helper to calculate pricing from system settings ──────────────────────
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

// ── Scan Connected External Drives / Pendrives (Windows, Linux, macOS) ──────
const scanConnectedDrives = async () => {
  const detectedFiles = [];
  const checkedPaths = [];

  // Common Windows drive letters
  const windowsDrives = ['D:', 'E:', 'F:', 'G:', 'H:', 'I:', 'J:', 'K:', 'U:'];
  // Common Unix mount locations
  const unixMounts = ['/media', '/mnt', '/Volumes'];

  const isWindows = process.platform === 'win32';
  const targetDirs = [];

  if (isWindows) {
    for (const drive of windowsDrives) {
      const rootPath = `${drive}\\`;
      if (fs.existsSync(rootPath)) {
        targetDirs.push({ drive, path: rootPath });
      }
    }
  } else {
    for (const mountRoot of unixMounts) {
      if (fs.existsSync(mountRoot)) {
        try {
          const subdirs = fs.readdirSync(mountRoot);
          for (const sub of subdirs) {
            targetDirs.push({ drive: sub, path: path.join(mountRoot, sub) });
          }
        } catch (_) {}
      }
    }
  }

  // Extensions common for milk analyzer / DPU record exports (.eip = Everest/MDRIVE analyzer format)
  const validExts = ['.txt', '.csv', '.dat', '.json', '.xlsx', '.tsv', '.eip'];
  const commonFolders = ['', 'DPU', 'EVEREST', 'COLLECTION', 'MILK_DATA', 'RECORDS', 'Log', 'LOG', 'DATA', 'EXPORT'];

  for (const item of targetDirs) {
    checkedPaths.push(item.path);

    // Build scan directories: root + predefined common folders
    const dirsToScan = [];
    for (const folder of commonFolders) {
      const searchDir = folder ? path.join(item.path, folder) : item.path;
      dirsToScan.push({ dir: searchDir, label: folder || 'Root' });
    }

    // Also scan one level of numeric device-ID subdirectories (e.g. F:\00000000000010\Log)
    // MDRIVE / DPU analyzers often create folders named after their device serial numbers
    try {
      const rootEntries = fs.readdirSync(item.path);
      for (const entry of rootEntries) {
        if (/^\d{8,}$/.test(entry)) { // purely numeric, 8+ digits = device ID folder
          const deviceDir = path.join(item.path, entry);
          try {
            if (fs.statSync(deviceDir).isDirectory()) {
              // Scan device root + its Log/Data subfolders
              dirsToScan.push({ dir: deviceDir, label: entry });
              for (const sub of ['Log', 'LOG', 'DATA', 'EXPORT', 'RECORDS']) {
                dirsToScan.push({ dir: path.join(deviceDir, sub), label: `${entry}/${sub}` });
              }
            }
          } catch (_) {}
        }
      }
    } catch (_) {}

    for (const { dir: searchDir, label } of dirsToScan) {
      if (!fs.existsSync(searchDir)) continue;
      try {
        const files = fs.readdirSync(searchDir);
        for (const file of files) {
          const ext = path.extname(file).toLowerCase();
          if (validExts.includes(ext)) {
            const fullPath = path.join(searchDir, file);
            try {
              const stat = fs.statSync(fullPath);
              if (stat.isFile() && stat.size > 0 && stat.size < 50 * 1024 * 1024) { // Under 50MB
                detectedFiles.push({
                  drive: item.drive,
                  fileName: file,
                  filePath: fullPath,
                  sizeBytes: stat.size,
                  modifiedAt: stat.mtime,
                  folderName: label,
                });
              }
            } catch (_) {}
          }
        }
      } catch (_) {}
    }
  }

  return {
    scannedPaths: checkedPaths,
    detectedCount: detectedFiles.length,
    files: detectedFiles,
  };
};

const { detectAndParse } = require('./dpuParserService');

// ── Parse Raw External Drive Record File Content ───────────────────────────
const parseRawRecords = (content, fileName = '') => {
  if (!content) return [];
  const { records } = detectAndParse(content, fileName);
  return records;
};

// ── Execute Pendrive Data Import ───────────────────────────────────────────
const processExternalDriveImport = async (prisma, { fileContent, filePath, fileName, requestedBy = 'ADMIN' }) => {
  const startTime = Date.now();
  let contentToParse = fileContent;
  // derivedFileName is resolved from filePath when fileName is absent
  const derivedFileName = fileName || (filePath ? path.basename(filePath) : 'pendrive_data.txt');

  // Read file from path if provided and content is empty
  if (!contentToParse && filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found at specified drive path: ${filePath}`);
    }

    const ext = path.extname(filePath).toLowerCase();
    const binaryExts = ['.eip', '.dat', '.bin'];

    if (binaryExts.includes(ext)) {
      // For known binary/proprietary DPU formats, read raw bytes and pass as Buffer.
      // latin1 encoding preserves all 256 byte values 1-to-1, so the XOR/binary
      // strategies in dpuParserService can work correctly on real byte data.
      const rawBuf = fs.readFileSync(filePath);
      // Attempt 1: pass as Buffer so detectAndParse can use binary strategies
      const bufResult = parseRawRecords(rawBuf, derivedFileName);
      if (bufResult.length > 0) {
        contentToParse = rawBuf; // use buffer path below
      } else {
        // Attempt 2: re-read as latin1 string (byte-preserving) for text strategies
        contentToParse = fs.readFileSync(filePath, 'latin1');
      }
    } else {
      contentToParse = fs.readFileSync(filePath, 'utf-8');
    }
  }

  if (!contentToParse || (typeof contentToParse === 'string' && !contentToParse.trim())) {
    throw new Error('No data or empty file provided for external drive import.');
  }

  // Create McuSyncJob log
  let syncJob = null;
  try {
    syncJob = await prisma.mcuSyncJob.create({
      data: {
        requestedBy: requestedBy || 'ADMIN',
        syncType: 'PENDRIVE',
        status: 'PARSING',
      },
    });
  } catch (_) {}

  const parsedRecords = parseRawRecords(contentToParse, derivedFileName);
  if (parsedRecords.length === 0) {
    const durationMs = Date.now() - startTime;
    if (syncJob) {
      await prisma.mcuSyncJob.update({
        where: { id: syncJob.id },
        data: {
          status: 'FAILED',
          errorMessage: 'No valid collection records detected in file.',
          durationMs,
          completedAt: new Date(),
        },
      }).catch(() => {});
    }
    return {
      totalFetched: 0,
      importedCount: 0,
      rejectedCount: 0,
      duplicateCount: 0,
      durationMs,
      fileName: fileName || path.basename(filePath || 'pendrive_data.txt'),
      errors: ['No valid records found in file. Supported formats: DPU pipe/comma delimited, CSV with headers, or JSON.'],
    };
  }

  // Handle Encrypted EIP files (.eip) where field values are encrypted
  if (parsedRecords.length > 0 && parsedRecords[0].isEncrypted) {
    const durationMs = Date.now() - startTime;
    if (syncJob) {
      await prisma.mcuSyncJob.update({
        where: { id: syncJob.id },
        data: {
          status: 'PARSED',
          recordsReceived: parsedRecords.length,
          durationMs,
        },
      }).catch(() => {});
    }
    return {
      isEncrypted: true,
      totalFetched: parsedRecords.length,
      importedCount: 0,
      rejectedCount: 0,
      duplicateCount: 0,
      durationMs,
      fileName: fileName || (filePath ? path.basename(filePath) : 'External Pendrive File'),
      records: parsedRecords,
      errors: [],
      message: 'Encrypted Everest DPU (.eip) file detected. Assign record numbers to database vendors and CRT values.',
    };
  }

  // Fetch vendors for validation
  const vendors = await prisma.user.findMany({ where: { role: 'VENDOR' } });
  const vendorMap = new Map();
  vendors.forEach(v => {
    if (v.userId) vendorMap.set(v.userId.toString().trim().toUpperCase(), v.id);
    vendorMap.set(v.id.toString(), v.id);
  });

  let importedCount = 0;
  let rejectedCount = 0;
  let duplicateCount = 0;
  const errors = [];
  const importedRecords = [];

  for (let r of parsedRecords) {
    const vIdUpper = (r.vendorUserId || '').toString().trim().toUpperCase();
    const vendorDbId = vendorMap.get(vIdUpper);

    if (!vendorDbId) {
      rejectedCount++;
      errors.push(`Vendor ID "${r.vendorUserId}" not found in database.`);
      continue;
    }

    if (r.quantity <= 0 || r.fat < 0 || r.snf < 0) {
      rejectedCount++;
      errors.push(`Invalid measurements for vendor ${r.vendorUserId} (Qty: ${r.quantity}, Fat: ${r.fat}, SNF: ${r.snf}).`);
      continue;
    }

    // Determine pricing
    let totalPrice = r.amount;
    let baseRate = r.rate || 40.0;
    let qualityBonus = 0;

    if (!totalPrice || totalPrice <= 0) {
      const calc = await calcPricing(prisma, r.quantity, r.fat);
      baseRate = calc.baseRate;
      qualityBonus = calc.qualityBonus;
      totalPrice = calc.totalPrice;
    }

    // Determine shift
    const cleanShift = r.shift && r.shift.includes('EV') ? 'EVENING' : 'MORNING';

    // Parse date
    let recordDate = new Date();
    if (r.dateStr) {
      const parsedD = new Date(r.dateStr);
      if (!isNaN(parsedD.getTime())) {
        recordDate = parsedD;
      }
    }

    try {
      const created = await prisma.dailyRecord.create({
        data: {
          vendorId: vendorDbId,
          quantity: r.quantity,
          fat: r.fat,
          snf: r.snf,
          shift: cleanShift,
          baseRate: baseRate,
          qualityBonus: qualityBonus,
          totalPrice: totalPrice,
          date: recordDate,
        },
      });

      importedCount++;
      importedRecords.push(created);
    } catch (dbErr) {
      rejectedCount++;
      if (dbErr.code === 'P2002') {
        duplicateCount++;
        errors.push(`Duplicate record for vendor ${r.vendorUserId}`);
      } else {
        errors.push(`Error saving record for ${r.vendorUserId}: ${dbErr.message}`);
      }
    }
  }

  const durationMs = Date.now() - startTime;
  const finalStatus = importedCount > 0 ? 'COMPLETED' : 'FAILED';

  if (syncJob) {
    await prisma.mcuSyncJob.update({
      where: { id: syncJob.id },
      data: {
        status: finalStatus,
        recordsReceived: parsedRecords.length,
        recordsImported: importedCount,
        rejected: rejectedCount,
        duplicates: duplicateCount,
        durationMs,
        errorMessage: errors.length > 0 ? errors.slice(0, 5).join('; ') : null,
        completedAt: new Date(),
      },
    }).catch(() => {});
  }

  return {
    totalFetched: parsedRecords.length,
    importedCount,
    rejectedCount,
    duplicateCount,
    durationMs,
    fileName: fileName || (filePath ? path.basename(filePath) : 'External Pendrive File'),
    errors,
  };
};

module.exports = {
  scanConnectedDrives,
  parseRawRecords,
  processExternalDriveImport,
};
