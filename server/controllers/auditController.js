const prisma = require('../utils/prisma');

// ── Get audit logs (ADMIN only) ───────────────────────────────────────────
const getAuditLogs = async (req, res) => {
  const { userId, action, entity, page = 1, limit = 50 } = req.query;
  try {
    const where = {};
    if (userId) where.userId = userId;
    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (entity) where.entity = entity;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, userId: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: parseInt(limit),
        skip: (parseInt(page) - 1) * parseInt(limit),
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ logs, total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching audit logs', error: error.message });
  }
};

// ── Get single audit log ──────────────────────────────────────────────────
const getAuditLog = async (req, res) => {
  const { id } = req.params;
  try {
    const log = await prisma.auditLog.findUnique({
      where: { id },
      include: { user: { select: { name: true, userId: true, role: true } } },
    });
    if (!log) return res.status(404).json({ message: 'Log not found' });
    res.json(log);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching audit log', error: error.message });
  }
};

module.exports = { getAuditLogs, getAuditLog };
