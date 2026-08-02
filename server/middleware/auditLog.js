const prisma = require('../utils/prisma');

/**
 * createAuditLog — writes an entry to the AuditLog table.
 * Call this directly from controllers after successful operations.
 *
 * @param {object} req      - Express request (provides req.user)
 * @param {string} action   - e.g. 'CREATE_VENDOR', 'DELETE_ROUTE'
 * @param {string} entity   - model name e.g. 'User', 'Route'
 * @param {string} entityId - the id of the affected record
 * @param {object} details  - extra info (will be JSON.stringified)
 */
const createAuditLog = async (req, action, entity = null, entityId = null, details = null) => {
  try {
    let validUserId = req?.user?.id || details?.actorId || null;
    if (validUserId) {
      const userExists = await prisma.user.findUnique({ where: { id: validUserId }, select: { id: true } }).catch(() => null);
      if (!userExists) validUserId = null;
    }

    const actorRole = req?.user?.role || 'SYSTEM';

    await prisma.auditLog.create({
      data: {
        ...(validUserId && { userId: validUserId }),
        role:      actorRole,
        action,
        entity,
        entityId,
        details:   details ? JSON.stringify(details) : null,
        ipAddress: req?.ip || req?.user?.ip || 'unknown',
        userAgent: req?.headers?.['user-agent'] || req?.user?.userAgent || 'unknown',
      },
    });
  } catch (err) {
    // Audit log failure must never crash the main operation
  }
};

module.exports = { createAuditLog };
