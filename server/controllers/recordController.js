const prisma = require('../utils/prisma');
const { createAuditLog } = require('../middleware/auditLog');

// ── Helper: get rate from settings ──────────────────────────────────────
const getRate = async (key, fallback) => {
  const s = await prisma.systemSettings.findUnique({ where: { key } }).catch(() => null);
  return s ? parseFloat(s.value) : fallback;
};

/**
 * calcPricing — Fat+SNF based pricing
 *
 * Formula : totalPrice = quantity × ((fat × fatRatePerUnit) + (snf × snfRatePerUnit))
 * Defaults: fatRatePerUnit = 4.375, snfRatePerUnit = 2.1875
 *   → Fat 4.0 + SNF 8.0 = (4.0×4.375)+(8.0×2.1875) = 17.5+17.5 = ₹35.00 / Litre
 *
 * To customise, update system settings:
 *   fat_rate_per_unit  (default 4.375)
 *   snf_rate_per_unit  (default 2.1875)
 */
const calcPricing = async (quantity, fat, snf) => {
  const fatRatePerUnit = await getRate('fat_rate_per_unit', 4.375);
  const snfRatePerUnit = await getRate('snf_rate_per_unit', 2.1875);

  const effectiveFat = parseFloat(fat) || 0;
  const effectiveSnf = parseFloat(snf) || 8.0;

  const ratePerLitre = (effectiveFat * fatRatePerUnit) + (effectiveSnf * snfRatePerUnit);
  const totalPrice   = parseFloat((quantity * ratePerLitre).toFixed(2));

  return { baseRate: ratePerLitre, qualityBonus: 0, totalPrice };
};

// ── Create record ──────────────────────────────────────────────────────────
const createRecord = async (req, res) => {
  const { vendorId, quantity, fat, snf, shift } = req.body;
  try {
    // VENDOR can only create records for themselves
    const effectiveVendorId = req.user.role === 'VENDOR' ? req.user.id : vendorId;
    if (req.user.role === 'VENDOR' && vendorId && vendorId !== req.user.id) {
      return res.status(403).json({ message: 'Forbidden: Cannot create record for another vendor' });
    }

    // SUPERVISOR can only create records for vendors assigned to their supervised routes
    if (req.user.role === 'SUPERVISOR') {
      const vendorObj = await prisma.user.findUnique({
        where: { id: effectiveVendorId },
        select: { id: true, name: true, routeId: true }
      });

      if (!vendorObj) {
        return res.status(404).json({ message: 'Vendor not found' });
      }

      if (!vendorObj.routeId) {
        return res.status(403).json({
          message: `Forbidden: Vendor "${vendorObj.name}" is not assigned to any collection route.`
        });
      }

      const supervisedRoute = await prisma.route.findFirst({
        where: {
          id: vendorObj.routeId,
          supervisorId: req.user.id
        }
      });

      if (!supervisedRoute) {
        return res.status(403).json({
          message: `Forbidden: You are only authorized to enter milk records for vendors on your assigned route(s).`
        });
      }
    }

    const q = parseFloat(quantity);
    const f = parseFloat(fat);
    const s = parseFloat(snf || 8.5);
    const currentShift = (shift || 'MORNING').toUpperCase();

    if (isNaN(q) || q <= 0) {
      return res.status(400).json({ message: 'Quantity must be a positive number greater than 0' });
    }
    if (isNaN(f) || f < 0 || f > 20) {
      return res.status(400).json({ message: 'Fat percentage must be between 0.0 and 20.0' });
    }
    if (isNaN(s) || s < 0 || s > 20) {
      return res.status(400).json({ message: 'SNF percentage must be between 0.0 and 20.0' });
    }

    // Duplicate Check: Same vendor, same calendar date, same shift
    const today = req.body.date ? new Date(req.body.date) : new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay   = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    const existingRecord = await prisma.dailyRecord.findFirst({
      where: {
        vendorId: effectiveVendorId,
        shift: currentShift,
        date: { gte: startOfDay, lt: endOfDay },
      },
    });

    if (existingRecord) {
      return res.status(409).json({
        message: `Duplicate Record Error: Milk collection record already exists for this vendor for ${currentShift} shift today.`,
      });
    }

    const { baseRate, qualityBonus, totalPrice } = await calcPricing(q, f, s);

    const record = await prisma.dailyRecord.create({
      data: {
        vendorId:     effectiveVendorId,
        quantity:     q,
        fat:          f,
        snf:          s,
        shift:        currentShift,
        baseRate,
        qualityBonus,
        totalPrice,
        ...(req.body.date && { date: new Date(req.body.date) }),
      },
    });
    await createAuditLog(req, 'CREATE_RECORD', 'DailyRecord', record.id, { vendorId: effectiveVendorId, quantity: q, shift: currentShift });
    res.status(201).json(record);
  } catch (error) {
    res.status(500).json({ message: 'Error creating record', error: error.message });
  }
};

// ── Get all records (ADMIN/SUPERVISOR — or vendor-scoped for VENDOR) ───────
const getAllRecords = async (req, res) => {
  const { shift, date } = req.query;
  // req.vendorId set by vendorScope middleware
  const vendorId = req.vendorId;
  try {
    const where = {};
    if (vendorId) where.vendorId = vendorId;

    if (req.user && req.user.role === 'SUPERVISOR') {
      const supervisedRoutes = await prisma.route.findMany({
        where: { supervisorId: req.user.id },
        select: { id: true }
      });
      const supervisedRouteIds = supervisedRoutes.map(r => r.id);

      where.vendor = {
        routeId: { in: supervisedRouteIds }
      };
    }

    if (shift) where.shift = shift;
    if (date) {
      const start = new Date(date);
      const end   = new Date(date);
      end.setDate(end.getDate() + 1);
      where.date  = { gte: start, lt: end };
    }

    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, memberId: true, route: true } } },
      orderBy: { date: 'desc' },
    });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching records', error: error.message });
  }
};

// ── Get records for a specific vendor ────────────────────────────────────
const getVendorRecords = async (req, res) => {
  // vendorScope middleware already validated access
  const vendorId = req.vendorId || req.params.vendorId;
  const { shift } = req.query;
  try {
    const where = { vendorId };
    if (shift) where.shift = shift;
    const records = await prisma.dailyRecord.findMany({
      where,
      orderBy: { date: 'desc' },
    });
    res.json(records);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching records', error: error.message });
  }
};

// ── Stats — dashboard aggregate ───────────────────────────────────────────
const getStats = async (req, res) => {
  const vendorId = req.vendorId; // null for admin/sup = all vendors
  try {
    const now   = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const week  = new Date(today); week.setDate(today.getDate() - 7);
    const month = new Date(now.getFullYear(), now.getMonth(), 1);

    const baseWhere = vendorId ? { vendorId } : {};

    const [todayRec, weekRec, monthRec, allVendors, allRoutes] = await Promise.all([
      prisma.dailyRecord.findMany({ where: { ...baseWhere, date: { gte: today } } }),
      prisma.dailyRecord.findMany({ where: { ...baseWhere, date: { gte: week } } }),
      prisma.dailyRecord.findMany({ where: { ...baseWhere, date: { gte: month } } }),
      vendorId ? Promise.resolve(null) : prisma.user.count({ where: { role: 'VENDOR', isActive: true } }),
      vendorId ? Promise.resolve(null) : prisma.route.count(),
    ]);

    const sum = (arr, key) => arr.reduce((a, r) => a + (r[key] || 0), 0);

    res.json({
      today:   { quantity: sum(todayRec, 'quantity'), earnings: sum(todayRec, 'totalPrice'), count: todayRec.length },
      week:    { quantity: sum(weekRec,  'quantity'), earnings: sum(weekRec,  'totalPrice'), count: weekRec.length  },
      month:   { quantity: sum(monthRec, 'quantity'), earnings: sum(monthRec, 'totalPrice'), count: monthRec.length },
      vendors: allVendors,
      routes:  allRoutes,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching stats', error: error.message });
  }
};

// ── Update record ─────────────────────────────────────────────────────────
const updateRecord = async (req, res) => {
  const { id } = req.params;
  const { quantity, fat, snf, shift } = req.body;
  try {
    const existing = await prisma.dailyRecord.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ message: 'Record not found' });

    const q = parseFloat(quantity ?? existing.quantity);
    const f = parseFloat(fat      ?? existing.fat);
    const snfVal = parseFloat(snf ?? existing.snf);
    const { baseRate, qualityBonus, totalPrice } = await calcPricing(q, f, snfVal);

    const updated = await prisma.dailyRecord.update({
      where: { id },
      data: {
        quantity: q,
        fat: f,
        snf: snfVal,
        shift: shift ?? existing.shift,
        baseRate, qualityBonus, totalPrice,
      },
    });
    await createAuditLog(req, 'UPDATE_RECORD', 'DailyRecord', id, { quantity, fat, snf, shift });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error updating record', error: error.message });
  }
};

// ── Delete record ─────────────────────────────────────────────────────────
const deleteRecord = async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.dailyRecord.delete({ where: { id } });
    await createAuditLog(req, 'DELETE_RECORD', 'DailyRecord', id);
    res.json({ message: 'Record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting record', error: error.message });
  }
};

module.exports = { createRecord, getVendorRecords, getAllRecords, updateRecord, deleteRecord, getStats };

