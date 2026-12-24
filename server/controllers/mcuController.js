const prisma = require('../utils/prisma');
const { getProgress, testConnection, executeDpuImport } = require('../services/mcuTcpClient');

// Get all DPU Configurations
const getDpuConfigs = async (req, res) => {
  try {
    let configs = await prisma.dpuConfiguration.findMany({
      orderBy: { createdAt: 'asc' },
    });
    if (configs.length === 0) {
      const defaultConfig = await prisma.dpuConfiguration.create({
        data: {
          name: 'Everest DPU Main',
          ipAddress: '127.0.0.1',
          port: 5000,
          protocol: 'TCP',
          autoSyncEnabled: false,
          syncIntervalMinutes: 5,
        },
      });
      configs = [defaultConfig];
    }
    res.json(configs);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching DPU configurations', error: error.message });
  }
};

// Create new DPU Configuration (ADMIN only)
const createDpuConfig = async (req, res) => {
  try {
    const { name, ipAddress, port, protocol, autoSyncEnabled, syncIntervalMinutes, morningShiftStart, morningShiftEnd, eveningShiftStart, eveningShiftEnd } = req.body;
    const config = await prisma.dpuConfiguration.create({
      data: {
        name: name || 'Everest DPU',
        ipAddress: ipAddress || '192.168.1.100',
        port: parseInt(port) || 5000,
        protocol: protocol || 'TCP',
        autoSyncEnabled: Boolean(autoSyncEnabled),
        syncIntervalMinutes: parseInt(syncIntervalMinutes) || 5,
        morningShiftStart,
        morningShiftEnd,
        eveningShiftStart,
        eveningShiftEnd,
      },
    });
    res.status(201).json(config);
  } catch (error) {
    res.status(500).json({ message: 'Error creating DPU configuration', error: error.message });
  }
};

// Update DPU Configuration (ADMIN only)
const updateDpuConfig = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, ipAddress, port, protocol, autoSyncEnabled, syncIntervalMinutes, morningShiftStart, morningShiftEnd, eveningShiftStart, eveningShiftEnd } = req.body;
    
    const updated = await prisma.dpuConfiguration.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(ipAddress && { ipAddress }),
        ...(port && { port: parseInt(port) }),
        ...(protocol && { protocol }),
        ...(autoSyncEnabled !== undefined && { autoSyncEnabled: Boolean(autoSyncEnabled) }),
        ...(syncIntervalMinutes && { syncIntervalMinutes: parseInt(syncIntervalMinutes) }),
        ...(morningShiftStart && { morningShiftStart }),
        ...(morningShiftEnd && { morningShiftEnd }),
        ...(eveningShiftStart && { eveningShiftStart }),
        ...(eveningShiftEnd && { eveningShiftEnd }),
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error updating DPU configuration', error: error.message });
  }
};

// Test Connection to a specific DPU
const testDpuConnection = async (req, res) => {
  try {
    const { id } = req.params;
    const dpu = await prisma.dpuConfiguration.findUnique({ where: { id } });
    const host = dpu ? dpu.ipAddress : req.body.ipAddress || '127.0.0.1';
    const port = dpu ? dpu.port : req.body.port || 5000;

    const result = await testConnection(host, port, 5000);
    if (result.success) {
      res.json({ connected: true, message: `Ping success to DPU [${host}:${port}]`, details: result });
    } else {
      res.status(500).json({ connected: false, message: `Ping failed to DPU [${host}:${port}]: ${result.error}`, details: result });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error testing DPU connection', error: error.message });
  }
};

// Query McuSyncJob history
const getSyncJobHistory = async (req, res) => {
  try {
    const jobs = await prisma.mcuSyncJob.findMany({
      take: 25,
      orderBy: { startedAt: 'desc' },
    });
    res.json(jobs);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching sync job history', error: error.message });
  }
};

// Status check
const getStatus = async (req, res) => {
  try {
    const configs = await prisma.dpuConfiguration.findMany();
    const primary = configs[0] || { ipAddress: '127.0.0.1', port: 5000 };
    const conn = await testConnection(primary.ipAddress, primary.port);
    res.json({
      connected: conn.success,
      configs,
      details: conn,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error checking MCU status', error: error.message });
  }
};

const getProgressStatus = (req, res) => {
  res.json(getProgress());
};

const { scanConnectedDrives, processExternalDriveImport } = require('../services/externalDriveService');
const { createAuditLog } = require('../middleware/auditLog');
const { detectAndParse } = require('../services/dpuParserService');
const { validateAndPreview, calculateFileHash } = require('../services/dpuValidationService');
const { triggerShiftBackup } = require('../utils/backupTrigger');

// Manual fetch trigger
const fetchRecords = async (req, res) => {
  try {
    const { dpuId } = req.body;
    let dpu = null;
    if (dpuId) {
      dpu = await prisma.dpuConfiguration.findUnique({ where: { id: dpuId } });
    }
    const summary = await executeDpuImport(prisma, dpu, 'MANUAL', req.user?.id || 'ADMIN');
    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: 'Error executing DPU fetch', error: error.message });
  }
};

// Scan USB Pendrive / External Storage Drives
const scanExternalDrives = async (req, res) => {
  try {
    const scanResult = await scanConnectedDrives();
    res.json(scanResult);
  } catch (error) {
    res.status(500).json({ message: 'Error scanning external drives', error: error.message });
  }
};

// Import Data from USB Pendrive / External Storage File
const importExternalDrive = async (req, res) => {
  try {
    const { fileContent, filePath, fileName } = req.body;
    const requestedBy = req.user?.userId || req.user?.name || 'ADMIN';
    const summary = await processExternalDriveImport(prisma, { fileContent, filePath, fileName, requestedBy });

    if (summary.importedCount > 0) {
      await createAuditLog(req, 'PENDRIVE_IMPORT', 'DailyRecord', null, {
        importedCount: summary.importedCount,
        rejectedCount: summary.rejectedCount,
        fileName: summary.fileName,
      });
      triggerShiftBackup('pendrive-import');
    }

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: 'Error importing data from external drive', error: error.message });
  }
};

// Universal Upload Preview Endpoint
const uploadPreview = async (req, res) => {
  try {
    const { fileContent, fileName, mimeType, fileSize } = req.body;
    if (!fileContent) {
      return res.status(400).json({ message: 'No file content provided for preview.' });
    }

    // Security Whitelist & Executable Rejection — .eip is a valid DPU milk analyzer format
    const ext = (fileName || '').split('.').pop().toLowerCase();
    const disallowedExts = ['exe', 'bat', 'sh', 'php', 'js', 'vbs', 'cmd', 'py', 'dll', 'jar'];
    if (disallowedExts.includes(ext)) {
      return res.status(400).json({ message: `Security Risk: Extension .${ext} is not allowed.` });
    }

    // 50MB Max Size
    if (fileSize && fileSize > 50 * 1024 * 1024) {
      return res.status(400).json({ message: 'File size exceeds maximum permitted limit of 50MB.' });
    }

    const fileHash = calculateFileHash(fileContent);
    const { parserUsed, records, isEncrypted } = detectAndParse(fileContent, fileName || 'upload.txt', mimeType || '');

    if (records.length === 0) {
      return res.json({
        parserUsed,
        fileHash,
        fileName: fileName || 'upload.txt',
        fileSize: fileSize || fileContent.length,
        rows: [],
        summary: { totalRows: 0, validCount: 0, invalidCount: 0, duplicateCount: 0, totalQuantity: 0, totalAmount: 0 },
        message: 'No valid records could be extracted from this file format.',
      });
    }

    if (isEncrypted || records[0].isEncrypted) {
      return res.json({
        parserUsed,
        isEncrypted: true,
        fileHash,
        fileName: fileName || 'upload.txt',
        fileSize: fileSize || fileContent.length,
        records,
        rows: records,
        summary: { totalRows: records.length, validCount: 0, invalidCount: 0, duplicateCount: 0, totalQuantity: 0, totalAmount: 0 },
        message: 'Encrypted Everest DPU file (.eip) detected. Please assign vendor numbers to database vendors.',
      });
    }

    const { rows, summary } = await validateAndPreview(prisma, records);

    res.json({
      parserUsed,
      fileHash,
      fileName: fileName || 'upload.txt',
      fileSize: fileSize || fileContent.length,
      rows,
      summary,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error generating upload preview', error: error.message });
  }
};

// Universal Upload Commit Endpoint
const uploadCommit = async (req, res) => {
  const startTime = Date.now();
  try {
    const { selectedRows, fileName, fileSize, mimeType, fileHash } = req.body;
    if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
      return res.status(400).json({ message: 'No records selected for import.' });
    }

    let importedCount = 0;
    let rejectedCount = 0;
    let duplicateCount = 0;
    const errors = [];

    for (const r of selectedRows) {
      if (!r.vendorDbId || r.quantity <= 0) {
        rejectedCount++;
        errors.push(`Row ${r.rowIndex}: Invalid vendor or quantity`);
        continue;
      }

      try {
        await prisma.dailyRecord.create({
          data: {
            vendorId: r.vendorDbId,
            quantity: r.quantity,
            fat: r.fat,
            snf: r.snf,
            shift: r.shift || 'MORNING',
            baseRate: r.baseRate || 40.0,
            qualityBonus: r.qualityBonus || 0,
            totalPrice: r.totalPrice,
            date: new Date(r.date),
          },
        });
        importedCount++;
      } catch (dbErr) {
        rejectedCount++;
        if (dbErr.code === 'P2002') {
          duplicateCount++;
          errors.push(`Row ${r.rowIndex}: Duplicate record`);
        } else {
          errors.push(`Row ${r.rowIndex}: ${dbErr.message}`);
        }
      }
    }

    const durationMs = Date.now() - startTime;

    // Save File Upload Metadata
    let uploadLog = null;
    if (req.user && req.user.id) {
      try {
        uploadLog = await prisma.uploadedFile.create({
          data: {
            originalName: fileName || 'uploaded_dpu_file.txt',
            fileSize: fileSize || 0,
            fileHash: fileHash || 'N/A',
            mimeType: mimeType || 'text/plain',
            uploadedById: req.user.id,
            totalRecords: selectedRows.length,
            importedCount,
            rejectedCount,
            duplicateCount,
            status: importedCount > 0 ? 'COMPLETED' : 'FAILED',
            durationMs,
          },
        });
      } catch (_) {}
    }

    await createAuditLog(req, 'MCU_FILE_UPLOAD', 'DailyRecord', uploadLog?.id || null, {
      importedCount,
      rejectedCount,
      fileName,
    });

    if (importedCount > 0) {
      triggerShiftBackup('mcu-file-upload');
    }

    res.json({
      success: true,
      importedCount,
      rejectedCount,
      duplicateCount,
      durationMs,
      errors,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error committing file upload', error: error.message });
  }
};

// File Binary Diagnostic Tool — inspect raw bytes, try XOR decryption, identify format
const diagnoseFile = async (req, res) => {
  try {
    const { fileContent, fileName } = req.body;
    if (!fileContent) return res.status(400).json({ message: 'No file content provided' });

    // Decode base64 / data URL to raw bytes
    let rawBytes;
    try {
      if (typeof fileContent === 'string') {
        if (fileContent.startsWith('data:')) {
          const base64Part = fileContent.split(',')[1] || '';
          rawBytes = Buffer.from(base64Part, 'base64');
        } else if (/^[A-Za-z0-9+/=\s]{40,}$/.test(fileContent.substring(0, 80))) {
          // Possibly base64 encoded directly
          try {
            rawBytes = Buffer.from(fileContent, 'base64');
          } catch (_) {
            rawBytes = Buffer.from(fileContent, 'binary');
          }
        } else {
          rawBytes = Buffer.from(fileContent, 'binary');
        }
      } else {
        rawBytes = Buffer.isBuffer(fileContent) ? fileContent : Buffer.from(fileContent);
      }
    } catch (_) {
      rawBytes = Buffer.from(String(fileContent).substring(0, 4096), 'utf8');
    }

    const sampleBytes = rawBytes.slice(0, Math.min(512, rawBytes.length));
    const totalBytes = rawBytes.length;

    // Hex dump (first 256 bytes)
    const hexParts = [];
    const hexSample = rawBytes.slice(0, 256);
    for (let i = 0; i < hexSample.length; i += 16) {
      const chunk = hexSample.slice(i, i + 16);
      const hexRow = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ');
      const asciiRow = Array.from(chunk).map(b => (b >= 32 && b <= 126) ? String.fromCharCode(b) : '.').join('');
      hexParts.push(`${i.toString(16).padStart(4, '0')}  ${hexRow.padEnd(48)}  |${asciiRow}|`);
    }
    const hexDump = hexParts.join('\n');

    // Printable score (how much of the file is readable ASCII)
    const printableCount = Array.from(sampleBytes).filter(b => (b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13).length;
    const printableScore = Math.round((printableCount / sampleBytes.length) * 100);

    // Raw text representation
    const rawText = Array.from(rawBytes.slice(0, 600))
      .map(b => (b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9 ? String.fromCharCode(b) : '.')
      .join('');

    // XOR decryption attempts with common DPU/dairy machine keys
    const xorKeys = [
      { key: 0x80, label: '0x80 (MDRIVE common)' },
      { key: 0xFF, label: '0xFF (bit-flip / invert)' },
      { key: 0xAA, label: '0xAA (alternating)' },
      { key: 0x55, label: '0x55 (alternating inv)' },
      { key: 0x40, label: '0x40 (Everest DPU)' },
      { key: 0x20, label: '0x20 (shift-space)' },
      { key: 0x60, label: '0x60' },
      { key: 0x0F, label: '0x0F (nibble flip)' },
      { key: 0xF0, label: '0xF0 (high nibble flip)' },
      { key: 0x5A, label: '0x5A (Zee)' },
      { key: 0xA5, label: '0xA5 (Zee inv)' },
    ];

    const xorAttempts = xorKeys.map(({ key, label }) => {
      const decoded = Buffer.from(Array.from(sampleBytes).map(b => b ^ key));
      const decodedText = Array.from(decoded.slice(0, 300))
        .map(b => (b >= 32 && b <= 126) || b === 10 || b === 13 ? String.fromCharCode(b) : '.')
        .join('');
      const printable = Array.from(decoded).filter(b => (b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13).length;
      const score = Math.round((printable / decoded.length) * 100);
      const hasNumbers = /\d{1,3}\.\d{1,2}/.test(decodedText); // floating point numbers = milk data
      const hasDatePattern = /\d{2}[\/\-\.]\d{2}[\/\-\.]\d{2,4}/.test(decodedText);
      return { key: `0x${key.toString(16).toUpperCase().padStart(2, '0')}`, label, score, decodedText, hasNumbers, hasDatePattern };
    });

    // Sort by score (most printable first)
    xorAttempts.sort((a, b) => {
      if (b.hasNumbers !== a.hasNumbers) return b.hasNumbers ? 1 : -1;
      return b.score - a.score;
    });

    // Detect file signature (magic bytes)
    const magicBytes = Array.from(rawBytes.slice(0, 8)).map(b => `0x${b.toString(16).padStart(2, '0').toUpperCase()}`).join(' ');

    // Try UTF-16 LE decode (Windows DPU machines sometimes use UTF-16)
    let utf16Text = '';
    try {
      utf16Text = rawBytes.slice(0, 300).toString('utf16le').replace(/[^\x20-\x7E\r\n\t]/g, '.');
    } catch (_) {}

    res.json({
      fileName: fileName || 'unknown.eip',
      totalBytes,
      printableScore,
      magicBytes,
      hexDump,
      rawText,
      utf16Preview: utf16Text,
      xorAttempts,
      recommendation: xorAttempts[0]?.score > 70
        ? `Best decode attempt: XOR with ${xorAttempts[0].label} (${xorAttempts[0].score}% printable)`
        : printableScore > 60
        ? 'File may already be readable — try a different encoding (UTF-16 / Windows-1252)'
        : 'File appears to be a proprietary binary format. Share the hex dump above with your DPU vendor.',
    });
  } catch (error) {
    res.status(500).json({ message: 'Error inspecting file', error: error.message });
  }
};


module.exports = {
  getDpuConfigs,
  createDpuConfig,
  updateDpuConfig,
  testDpuConnection,
  getSyncJobHistory,
  getStatus,
  getProgressStatus,
  fetchRecords,
  scanExternalDrives,
  importExternalDrive,
  uploadPreview,
  uploadCommit,
  diagnoseFile,
};

