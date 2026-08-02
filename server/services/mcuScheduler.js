const prisma = require('../utils/prisma');
const { executeDpuImport, testConnection } = require('./mcuTcpClient');

// In-memory per-DPU lock map preventing overlapping syncs
const activeSyncLocks = new Map();
let schedulerIntervalTimer = null;

// Initialize default DPU configuration in database if empty
const ensureDefaultDpuConfig = async () => {
  try {
    const count = await prisma.dpuConfiguration.count();
    if (count === 0) {
      await prisma.dpuConfiguration.create({
        data: {
          name: 'Everest DPU Main',
          ipAddress: '127.0.0.1',
          port: 5000,
          protocol: 'TCP',
          autoSyncEnabled: false,
          syncIntervalMinutes: 5,
        },
      });
    }
  } catch (err) {
    console.error('[MCU Scheduler] Error initializing default DPU config:', err.message);
  }
};

// Evaluate dynamic intervals and run auto-sync loop for active DPUs
const processAutoSyncLoop = async () => {
  try {
    const configs = await prisma.dpuConfiguration.findMany({
      where: { autoSyncEnabled: true },
    });

    for (const dpu of configs) {
      const lockKey = dpu.id;
      if (activeSyncLocks.get(lockKey)) {
        console.log(`[Auto Sync] Skipped DPU "${dpu.name}" (${dpu.ipAddress}): Job already running.`);
        continue;
      }

      // Check interval threshold
      const now = new Date();
      const lastSync = dpu.lastSuccessfulSync ? new Date(dpu.lastSuccessfulSync) : new Date(0);
      const elapsedMinutes = (now - lastSync) / (1000 * 60);

      if (elapsedMinutes < dpu.syncIntervalMinutes) {
        continue;
      }

      // Acquire lock
      activeSyncLocks.set(lockKey, true);
      console.log(`[Auto Sync] Starting periodic sync for DPU "${dpu.name}" [${dpu.ipAddress}:${dpu.port}]...`);

      // Update status to SYNCING
      await prisma.dpuConfiguration.update({
        where: { id: dpu.id },
        data: { status: 'SYNCING' },
      });

      // Execute sync with 3 connection retries
      let result = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          result = await executeDpuImport(prisma, dpu, 'AUTO');
          if (result.importedCount >= 0 && (!result.errors || result.errors.length === 0)) {
            break; // Success
          }
        } catch (err) {
          console.warn(`[Auto Sync] Attempt ${attempt}/3 failed for DPU "${dpu.name}":`, err.message);
          if (attempt < 3) {
            await new Promise(r => setTimeout(r, 5000)); // 5 second backoff delay
          }
        }
      }

      // Update DPU configuration status & lastSuccessfulSync
      const success = result && result.importedCount >= 0 && (!result.errors || result.errors.length === 0);
      await prisma.dpuConfiguration.update({
        where: { id: dpu.id },
        data: {
          status: success ? 'IDLE' : 'ERROR',
          ...(success && { lastSuccessfulSync: new Date() }),
        },
      });

      // Release lock
      activeSyncLocks.set(lockKey, false);
    }
  } catch (err) {
    console.error('[MCU Scheduler] Auto sync loop error:', err.message);
  }
};

const startScheduler = () => {
  ensureDefaultDpuConfig();
  if (schedulerIntervalTimer) clearInterval(schedulerIntervalTimer);
  // Check every 30 seconds
  schedulerIntervalTimer = setInterval(processAutoSyncLoop, 30000);
  console.log('🤖 [MCU Scheduler] Automatic Everest DPU Background Scheduler started (30s poll)');
};

const stopScheduler = () => {
  if (schedulerIntervalTimer) {
    clearInterval(schedulerIntervalTimer);
    schedulerIntervalTimer = null;
  }
};

module.exports = {
  startScheduler,
  stopScheduler,
  processAutoSyncLoop,
};
