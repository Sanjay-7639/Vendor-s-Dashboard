const { spawn } = require('child_process');
const path = require('path');

/**
 * Triggers a non-blocking shift-wise PostgreSQL backup after a successful shift import.
 * Only executes when DATABASE_URL targets PostgreSQL and NODE_ENV !== 'test'.
 */
function triggerShiftBackup(reason = 'shift-import') {
  try {
    const dbUrl = process.env.DATABASE_URL || '';
    if (!dbUrl.startsWith('postgresql://') && !dbUrl.startsWith('postgres://')) {
      return false;
    }
    if (process.env.NODE_ENV === 'test') {
      return false;
    }

    const scriptPath = path.resolve(__dirname, '../scripts/backup-postgresql.ps1');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-BackupType', 'shift-wise'],
      { detached: true, stdio: 'ignore', windowsHide: true }
    );
    child.unref();
    return true;
  } catch (err) {
    console.warn(`[BackupTrigger] Failed to launch shift backup (${reason}):`, err.message);
    return false;
  }
}

module.exports = { triggerShiftBackup };
