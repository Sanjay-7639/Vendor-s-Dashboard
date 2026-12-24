const net = require('net');

let currentProgress = {
  stage: 'DISCONNECTED',
  current: 0,
  total: 0,
  percent: 0,
  statusMessage: 'Idle',
};

const updateProgress = (stage, current, total, statusMessage) => {
  const percent = total > 0 ? Math.round((current / total) * 100) : 0;
  currentProgress = { stage, current, total, percent, statusMessage };
};

const getProgress = () => currentProgress;

// Ping / Connect Test
const testConnection = (host = '127.0.0.1', port = 5000, timeout = 5000) => {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);

    socket.connect(port, host, () => {
      socket.write('PING\n');
    });

    socket.on('data', (data) => {
      const resp = data.toString().trim();
      socket.destroy();
      resolve({ success: true, host, port, response: resp });
    });

    socket.on('error', (err) => {
      socket.destroy();
      resolve({ success: false, host, port, error: err.message });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ success: false, host, port, error: 'Connection timeout' });
    });
  });
};

// Execute Full DPU Import Flow with McuSyncJob logging
const executeDpuImport = async (prisma, dpuConfig = null, syncType = 'MANUAL', requestedBy = 'SYSTEM') => {
  const startTime = Date.now();
  const host = dpuConfig?.ipAddress || dpuConfig?.host || '127.0.0.1';
  const port = dpuConfig?.port || 5000;
  const dpuId = dpuConfig?.id || null;

  updateProgress('CONNECTING', 0, 100, `Connecting to DPU at ${host}:${port}...`);

  // Create pending McuSyncJob log entry
  let syncJob = null;
  try {
    syncJob = await prisma.mcuSyncJob.create({
      data: {
        dpuConfigId: dpuId,
        requestedBy: requestedBy || 'SYSTEM',
        syncType: syncType,
        status: 'CONNECTING',
      },
    });
  } catch (_) {}

  const connTest = await testConnection(host, port, 5000);
  if (!connTest.success) {
    updateProgress('ERROR', 0, 100, `Connection failed: ${connTest.error}`);
    const durationMs = Date.now() - startTime;
    if (syncJob) {
      await prisma.mcuSyncJob.update({
        where: { id: syncJob.id },
        data: {
          status: 'FAILED',
          errorMessage: `Connection failed to ${host}:${port} (${connTest.error})`,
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
      errors: [`Connection failed to ${host}:${port} (${connTest.error})`],
    };
  }

  updateProgress('CONNECTED', 15, 100, 'Connected to DPU Socket');
  updateProgress('DOWNLOADING', 35, 100, 'Downloading collection payload...');

  return new Promise((resolve) => {
    const socket = new net.Socket();
    let rawPayload = '';

    socket.setTimeout(10000);
    socket.connect(port, host, () => {
      socket.write('READ_ALL_RECORDS\n');
    });

    socket.on('data', (data) => {
      rawPayload += data.toString();
      if (rawPayload.includes('END')) {
        socket.destroy();
        processPayload();
      }
    });

    socket.on('error', async (err) => {
      socket.destroy();
      updateProgress('ERROR', 0, 100, `Socket error: ${err.message}`);
      const durationMs = Date.now() - startTime;
      if (syncJob) {
        await prisma.mcuSyncJob.update({
          where: { id: syncJob.id },
          data: { status: 'FAILED', errorMessage: err.message, durationMs, completedAt: new Date() },
        }).catch(() => {});
      }
      resolve({
        totalFetched: 0,
        importedCount: 0,
        rejectedCount: 0,
        duplicateCount: 0,
        durationMs,
        errors: [err.message],
      });
    });

    socket.on('timeout', async () => {
      socket.destroy();
      updateProgress('ERROR', 0, 100, 'Socket read timeout');
      const durationMs = Date.now() - startTime;
      if (syncJob) {
        await prisma.mcuSyncJob.update({
          where: { id: syncJob.id },
          data: { status: 'FAILED', errorMessage: 'Read timeout while receiving payload', durationMs, completedAt: new Date() },
        }).catch(() => {});
      }
      resolve({
        totalFetched: 0,
        importedCount: 0,
        rejectedCount: 0,
        duplicateCount: 0,
        durationMs,
        errors: ['Read timeout while receiving payload from DPU'],
      });
    });

    const processPayload = async () => {
      updateProgress('PARSING', 55, 100, 'Parsing DPU records...');

      const lines = rawPayload.split('\n');
      const records = [];

      for (let line of lines) {
        line = line.trim();
        if (!line || line.startsWith('#') || line === 'OK' || line === 'END') continue;

        const parts = line.includes('|') ? line.split('|') : line.split(',');
        if (parts.length >= 8) {
          const idx = parts[0].toUpperCase() === 'REC' ? 1 : 0;
          const machineRecordId = parts[idx]?.trim();
          const vendorUserId = parts[idx + 1]?.trim();
          const dateStr = parts[idx + 2]?.trim();
          const shift = parts[idx + 3]?.trim().toUpperCase();
          const quantity = parseFloat(parts[idx + 4]?.trim()) || 0;
          const fat = parseFloat(parts[idx + 5]?.trim()) || 0;
          const snf = parseFloat(parts[idx + 6]?.trim()) || 8.5;
          const rate = parseFloat(parts[idx + 7]?.trim()) || fat * 8.5;
          const amount = parseFloat(parts[idx + 8]?.trim()) || quantity * rate;

          records.push({ machineRecordId, vendorUserId, dateStr, shift, quantity, fat, snf, rate, amount });
        }
      }

      updateProgress('VALIDATING', 75, 100, `Validating ${records.length} records...`);

      let importedCount = 0;
      let rejectedCount = 0;
      let duplicateCount = 0;
      const errors = [];
      let latestRecordId = null;

      // Fetch vendors for validation
      const vendors = await prisma.user.findMany({ where: { role: 'VENDOR' } });
      const vendorMap = new Map(vendors.map(v => [v.userId, v.id]));

      updateProgress('SAVING', 90, 100, 'Persisting valid collection entries to PostgreSQL...');

      for (let r of records) {
        const vendorDbId = vendorMap.get(r.vendorUserId);

        // Validation checks
        if (!vendorDbId) {
          rejectedCount++;
          errors.push(`Vendor ID "${r.vendorUserId}" not found in database.`);
          continue;
        }
        if (r.quantity <= 0 || r.fat < 0 || r.snf < 0) {
          rejectedCount++;
          errors.push(`Invalid measurements for vendor ${r.vendorUserId} (Qty: ${r.quantity}, Fat: ${r.fat}).`);
          continue;
        }

        try {
          const baseRate = r.rate || (r.fat * 8.5);
          await prisma.dailyRecord.create({
            data: {
              vendorId: vendorDbId,
              quantity: r.quantity,
              fat: r.fat,
              snf: r.snf,
              shift: r.shift === 'MORNING' ? 'MORNING' : 'EVENING',
              baseRate,
              qualityBonus: 0,
              totalPrice: r.amount || (r.quantity * baseRate),
            },
          });
          importedCount++;
          latestRecordId = r.machineRecordId;
        } catch (dbErr) {
          rejectedCount++;
          if (dbErr.code === 'P2002') {
            duplicateCount++;
            errors.push(`Duplicate record ID ${r.machineRecordId}`);
          } else {
            errors.push(`Save error for ${r.vendorUserId}: ${dbErr.message}`);
          }
        }
      }

      const durationMs = Date.now() - startTime;
      updateProgress('COMPLETED', 100, 100, `Import Completed! Imported: ${importedCount}, Rejected: ${rejectedCount}`);

      // Update McuSyncJob log
      if (syncJob) {
        await prisma.mcuSyncJob.update({
          where: { id: syncJob.id },
          data: {
            status: errors.length > 0 && importedCount === 0 ? 'FAILED' : 'COMPLETED',
            recordsReceived: records.length,
            recordsImported: importedCount,
            rejected: rejectedCount,
            duplicates: duplicateCount,
            durationMs,
            errorMessage: errors.length > 0 ? errors.join('; ') : null,
            completedAt: new Date(),
          },
        }).catch(() => {});
      }

      // Update DPU Configuration last_record_id & last_record_timestamp
      if (dpuId && latestRecordId) {
        await prisma.dpuConfiguration.update({
          where: { id: dpuId },
          data: {
            lastRecordId: latestRecordId,
            lastRecordTimestamp: new Date(),
          },
        }).catch(() => {});
      }

      resolve({
        totalFetched: records.length,
        importedCount,
        rejectedCount,
        duplicateCount,
        durationMs,
        errors,
      });
    };
  });
};

module.exports = {
  getProgress,
  testConnection,
  executeDpuImport,
};
