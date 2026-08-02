const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');

// In-memory sync state (stateless in prod would use Redis/DB)
let activeSyncId = null;

// ── Start sync (simulates MCU fetch) ──────────────────────────────────────
const startSync = async (req, res) => {
  try {
    if (activeSyncId) {
      const active = await prisma.syncLog.findUnique({ where: { id: activeSyncId } });
      if (active && ['STARTED', 'IN_PROGRESS'].includes(active.status)) {
        return res.status(409).json({ message: 'A sync is already in progress', syncId: activeSyncId });
      }
    }

    const syncLog = await prisma.syncLog.create({
      data: { status: 'STARTED', source: 'MCU', startedBy: req.user.id },
    });
    activeSyncId = syncLog.id;

    await createAuditLog(req, 'SYNC_START', 'SyncLog', syncLog.id);

    // Simulate async MCU fetch — update status after 2 seconds
    setTimeout(async () => {
      try {
        await prisma.syncLog.update({
          where: { id: syncLog.id },
          data: { status: 'IN_PROGRESS', recordCount: 0 },
        });
      } catch (_) {}
    }, 2000);

    res.status(201).json({ message: 'Sync started', syncId: syncLog.id, status: 'STARTED' });
  } catch (error) {
    res.status(500).json({ message: 'Error starting sync', error: error.message });
  }
};

// ── Pause sync ─────────────────────────────────────────────────────────────
const pauseSync = async (req, res) => {
  if (!activeSyncId) return res.status(404).json({ message: 'No active sync to pause' });
  try {
    const updated = await prisma.syncLog.update({
      where: { id: activeSyncId },
      data: { status: 'PAUSED', log: 'Paused by admin' },
    });
    await createAuditLog(req, 'SYNC_PAUSE', 'SyncLog', activeSyncId);
    res.json({ message: 'Sync paused', syncId: activeSyncId, status: updated.status });
  } catch (error) {
    res.status(500).json({ message: 'Error pausing sync', error: error.message });
  }
};

// ── Resume sync ────────────────────────────────────────────────────────────
const resumeSync = async (req, res) => {
  if (!activeSyncId) return res.status(404).json({ message: 'No sync to resume' });
  try {
    const updated = await prisma.syncLog.update({
      where: { id: activeSyncId },
      data: { status: 'IN_PROGRESS' },
    });
    await createAuditLog(req, 'SYNC_RESUME', 'SyncLog', activeSyncId);
    res.json({ message: 'Sync resumed', syncId: activeSyncId, status: updated.status });
  } catch (error) {
    res.status(500).json({ message: 'Error resuming sync', error: error.message });
  }
};

// ── Cancel sync ────────────────────────────────────────────────────────────
const cancelSync = async (req, res) => {
  if (!activeSyncId) return res.status(404).json({ message: 'No active sync to cancel' });
  try {
    const updated = await prisma.syncLog.update({
      where: { id: activeSyncId },
      data: { status: 'CANCELLED', endedAt: new Date() },
    });
    await createAuditLog(req, 'SYNC_CANCEL', 'SyncLog', activeSyncId);
    activeSyncId = null;
    res.json({ message: 'Sync cancelled', status: updated.status });
  } catch (error) {
    res.status(500).json({ message: 'Error cancelling sync', error: error.message });
  }
};

// ── Retry last failed sync ────────────────────────────────────────────────
const retrySync = async (req, res) => {
  try {
    const last = await prisma.syncLog.findFirst({ orderBy: { startedAt: 'desc' } });
    if (!last || last.status === 'COMPLETED') {
      return res.status(404).json({ message: 'No failed sync to retry' });
    }
    const newSync = await prisma.syncLog.create({
      data: { status: 'STARTED', source: 'MCU', startedBy: req.user.id, log: `Retry of ${last.id}` },
    });
    activeSyncId = newSync.id;
    await createAuditLog(req, 'SYNC_RETRY', 'SyncLog', newSync.id);
    res.status(201).json({ message: 'Sync retry started', syncId: newSync.id });
  } catch (error) {
    res.status(500).json({ message: 'Error retrying sync', error: error.message });
  }
};

// ── Get sync status ────────────────────────────────────────────────────────
const getSyncStatus = async (req, res) => {
  try {
    const current = activeSyncId
      ? await prisma.syncLog.findUnique({ where: { id: activeSyncId } })
      : null;
    res.json({ activeSyncId, current });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching sync status', error: error.message });
  }
};

// ── Get sync logs ──────────────────────────────────────────────────────────
const getSyncLogs = async (req, res) => {
  const { limit = 50, page = 1 } = req.query;
  try {
    const logs = await prisma.syncLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: parseInt(limit),
      skip: (parseInt(page) - 1) * parseInt(limit),
    });
    const total = await prisma.syncLog.count();
    res.json({ logs, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching sync logs', error: error.message });
  }
};

// ── Complete sync (internal / called by MCU handler) ──────────────────────
const completeSync = async (syncId, recordCount, errorCount = 0) => {
  try {
    await prisma.syncLog.update({
      where: { id: syncId },
      data: { status: errorCount ? 'FAILED' : 'COMPLETED', recordCount, errorCount, endedAt: new Date() },
    });
    if (activeSyncId === syncId) activeSyncId = null;
  } catch (_) {}
};

module.exports = { startSync, pauseSync, resumeSync, cancelSync, retrySync, getSyncStatus, getSyncLogs, completeSync };
