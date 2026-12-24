const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');

// ── Get Cattle Feed Entries (ADMIN, SUPERVISOR, VENDOR) ───────────────────
const getCattleFeeds = async (req, res) => {
  const { vendorId } = req.query;
  try {
    const where = {};

    if (req.user.role === 'VENDOR') {
      where.vendorId = req.user.id;
    } else if (req.user.role === 'SUPERVISOR') {
      const supervisedRoutes = await prisma.route.findMany({
        where: { supervisorId: req.user.id },
        select: { id: true }
      });
      const supervisedRouteIds = supervisedRoutes.map(r => r.id);

      where.vendor = {
        routeId: { in: supervisedRouteIds }
      };

      if (vendorId) {
        where.vendorId = vendorId;
      }
    } else if (vendorId) {
      where.vendorId = vendorId;
    }

    if (req.query.routeId && req.user.role !== 'VENDOR') {
      if (typeof req.query.routeId !== 'string') return res.sendStatus(400);
      where.vendor = { routeId: req.query.routeId, ...(req.user.role === 'SUPERVISOR' && { route: { supervisorId: req.user.id } }) };
    }
    const feeds = await prisma.cattleFeed.findMany({
      where,
      include: {
        vendor: {
          select: { id: true, name: true, userId: true, memberId: true, route: true }
        }
      },
      orderBy: { date: 'desc' },
    });

    res.json(feeds);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching cattle feed records', error: error.message });
  }
};

// ── Create Cattle Feed Entry (ADMIN, SUPERVISOR) ─────────────────────────
const createCattleFeed = async (req, res) => {
  const { vendorId, company, quantity, unitPrice, notes, date } = req.body;
  try {
    if (!vendorId || !company || !quantity || !unitPrice) {
      return res.status(400).json({ message: 'Vendor, Company, Quantity and Unit Price are required.' });
    }

    const qtyNum = parseFloat(quantity);
    const priceNum = parseFloat(unitPrice);
    const totalPrice = qtyNum * priceNum;

    if (typeof vendorId !== 'string') return res.sendStatus(400);
    const member = await prisma.user.findFirst({
      where: { id: vendorId, role: 'VENDOR',
        ...(req.user.role === 'SUPERVISOR' && { route: { supervisorId: req.user.id } }),
        ...(typeof req.body.routeId === 'string' && { routeId: req.body.routeId }) },
      select: { id: true },
    });
    if (!member) return res.sendStatus(403);

    const cattleFeed = await prisma.cattleFeed.create({
      data: {
        vendorId,
        company: company.trim(),
        quantity: qtyNum,
        unitPrice: priceNum,
        totalPrice,
        notes: notes ? notes.trim() : null,
        date: date ? new Date(date) : new Date(),
      },
      include: {
        vendor: {
          select: { id: true, name: true, userId: true, memberId: true }
        }
      }
    });

    await createAuditLog(req, 'CREATE_CATTLE_FEED', 'CattleFeed', cattleFeed.id, {
      vendorId,
      company,
      quantity: qtyNum,
      totalPrice
    });

    res.status(201).json(cattleFeed);
  } catch (error) {
    res.status(500).json({ message: 'Error creating cattle feed entry', error: error.message });
  }
};

// ── Delete Cattle Feed Entry (ADMIN, SUPERVISOR) ─────────────────────────
const deleteCattleFeed = async (req, res) => {
  const { id } = req.params;
  try {
    const where = { id, ...(req.user.role === 'SUPERVISOR' && { vendor: { route: { supervisorId: req.user.id } } }) };
    const existing = await prisma.cattleFeed.findUnique({ where });
    if (!existing) {
      return res.status(404).json({ message: 'Cattle feed entry not found' });
    }

    await prisma.cattleFeed.delete({ where });
    await createAuditLog(req, 'DELETE_CATTLE_FEED', 'CattleFeed', id, { company: existing.company, totalPrice: existing.totalPrice });

    res.json({ message: 'Cattle feed entry deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting cattle feed entry', error: error.message });
  }
};

module.exports = {
  getCattleFeeds,
  createCattleFeed,
  deleteCattleFeed
};
