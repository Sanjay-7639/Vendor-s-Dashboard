const { dateRange, cycleEnd, istDay } = require('../utils/statementDates');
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
    // Defense-in-depth: VENDOR has strictly read-only access to milk records
    if (req.user.role === 'VENDOR') {
      return res.status(403).json({ message: 'Forbidden: Vendors have strictly read-only access.' });
    }
    const effectiveVendorId = vendorId;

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

// ── Helper: build role-scoped DailyRecord filter ──────────────────────────
const buildRoleRecordWhere = async (req, extra = {}) => {
  const where = { ...extra };
  if (req.vendorId) {
    where.vendorId = req.vendorId;
  }
  if (req.user?.role === 'SUPERVISOR') {
    const supervisedRoutes = await prisma.route.findMany({
      where: { supervisorId: req.user.id },
      select: { id: true },
    });
    where.vendor = { routeId: { in: supervisedRoutes.map((r) => r.id) } };
  }
  return where;
};

// ── Get all records (ADMIN/SUPERVISOR — or vendor-scoped for VENDOR) ───────
const getAllRecords = async (req, res) => {
  const { shift, date, from, to, routeId, limit } = req.query;
  try {
    const where = await buildRoleRecordWhere(req);

    if (shift && shift !== 'ALL') where.shift = shift.toUpperCase();
    if (routeId && routeId !== 'ALL' && req.user?.role === 'ADMIN') {
      where.vendor = { ...(where.vendor || {}), routeId };
    }
    if (date) {
      const start = new Date(date);
      const end   = new Date(date);
      end.setDate(end.getDate() + 1);
      where.date  = { gte: start, lt: end };
    } else if (from || to) {
      where.date = {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to + 'T23:59:59.999Z') }),
      };
    }

    const take = limit ? Math.min(Math.max(parseInt(limit, 10) || 100, 1), 1000) : undefined;

    const records = await prisma.dailyRecord.findMany({
      where,
      include: {
        vendor: {
          select: {
            id: true, name: true, userId: true, memberId: true,
            route: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { date: 'desc' },
      ...(take && { take }),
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
    const where = await buildRoleRecordWhere(req, { vendorId });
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

// ── Stats — optimized database-level aggregates ──────────────────────────
const getStats = async (req, res) => {
  try {
    const now   = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const week  = new Date(today); week.setDate(today.getDate() - 7);
    const month = new Date(now.getFullYear(), now.getMonth(), 1);

    const baseWhere = await buildRoleRecordWhere(req);

    const [todayAgg, weekAgg, monthAgg, allVendors, allRoutes] = await Promise.all([
      prisma.dailyRecord.aggregate({ where: { ...baseWhere, date: { gte: today } }, _sum: { quantity: true, totalPrice: true }, _count: true }),
      prisma.dailyRecord.aggregate({ where: { ...baseWhere, date: { gte: week } },  _sum: { quantity: true, totalPrice: true }, _count: true }),
      prisma.dailyRecord.aggregate({ where: { ...baseWhere, date: { gte: month } }, _sum: { quantity: true, totalPrice: true }, _count: true }),
      req.vendorId ? Promise.resolve(null) : prisma.user.count({ where: { role: 'VENDOR', isActive: true, ...(req.user?.role === 'SUPERVISOR' && baseWhere.vendor ? { routeId: baseWhere.vendor.routeId } : {}) } }),
      req.vendorId ? Promise.resolve(null) : prisma.route.count(req.user?.role === 'SUPERVISOR' ? { where: { supervisorId: req.user.id } } : undefined),
    ]);

    res.json({
      today:   { quantity: todayAgg._sum.quantity || 0, earnings: todayAgg._sum.totalPrice || 0, count: todayAgg._count },
      week:    { quantity: weekAgg._sum.quantity  || 0, earnings: weekAgg._sum.totalPrice  || 0, count: weekAgg._count },
      month:   { quantity: monthAgg._sum.quantity || 0, earnings: monthAgg._sum.totalPrice || 0, count: monthAgg._count },
      vendors: allVendors,
      routes:  allRoutes,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching stats', error: error.message });
  }
};

// ── Unified Dashboard Summary (ADMIN / SUPERVISOR / VENDOR) ──────────────
const getDashboardSummary = async (req, res) => {
  try {
    const day = istDay(new Date());
    const { gte: todayStart, lt: tomorrowStart } = dateRange(day, day);
    const dom = Number(day.slice(-2));
    const startDate = day.slice(0, 8) + (dom <= 10 ? '01' : dom <= 20 ? '11' : '21');
    const endDate = cycleEnd(startDate);
    const { gte: settleStart, lt: settleEndExcl } = dateRange(startDate, endDate);
    const formatDay = date => new Date(date).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    });

    const baseWhere = await buildRoleRecordWhere(req);
    const isAdmin = req.user?.role === 'ADMIN';
    const isVendor = req.user?.role === 'VENDOR';
    const routeFilter = (!isAdmin && !isVendor && baseWhere.vendor?.routeId) ? { routeId: baseWhere.vendor.routeId } : {};
    const feedWhere = isVendor
      ? { vendorId: req.vendorId }
      : (!isAdmin && baseWhere.vendor ? { vendor: baseWhere.vendor } : {});

    const [
      todayByShift,
      settleAgg,
      allTimeAgg,
      feedAgg,
      totalVendors,
      activeVendors,
      activeSupervisors,
      totalRoutes,
      dpuConfigs,
      recentRecords,
      trendSourceRecords,
    ] = await Promise.all([
      prisma.dailyRecord.groupBy({
        by: ['shift'],
        where: { ...baseWhere, date: { gte: todayStart, lt: tomorrowStart } },
        _sum: { quantity: true, totalPrice: true },
        _count: true,
      }),
      prisma.dailyRecord.aggregate({
        where: { ...baseWhere, date: { gte: settleStart, lt: settleEndExcl } },
        _sum: { quantity: true, totalPrice: true },
        _count: true,
      }),
      prisma.dailyRecord.aggregate({
        where: baseWhere,
        _sum: { quantity: true, totalPrice: true },
        _avg: { fat: true, snf: true },
        _count: true,
      }),
      prisma.cattleFeed.aggregate({
        where: feedWhere,
        _sum: { totalPrice: true, quantity: true },
        _count: true,
      }),
      isVendor ? Promise.resolve(1) : prisma.user.count({ where: { role: 'VENDOR', ...routeFilter } }),
      isVendor ? Promise.resolve(1) : prisma.user.count({ where: { role: 'VENDOR', isActive: true, ...routeFilter } }),
      isAdmin ? prisma.user.count({ where: { role: 'SUPERVISOR', isActive: true } }) : Promise.resolve(0),
      isVendor ? Promise.resolve(0) : prisma.route.count(isAdmin ? undefined : { where: { supervisorId: req.user.id } }),
      isVendor ? Promise.resolve([]) : prisma.dpuConfiguration.findMany({ orderBy: { lastSuccessfulSync: 'desc' } }),
      prisma.dailyRecord.findMany({
        where: baseWhere,
        include: {
          vendor: { select: { id: true, userId: true, name: true, route: { select: { name: true } } } },
        },
        orderBy: { date: 'desc' },
        take: 8,
      }),
      prisma.dailyRecord.findMany({
        where: baseWhere,
        select: {
          date: true, shift: true, quantity: true, fat: true, snf: true, totalPrice: true,
          vendor: { select: { route: { select: { name: true } } } },
        },
        orderBy: { date: 'desc' },
        take: 500,
      }),
    ]);

    const shiftStats = { MORNING: { qty: 0, earn: 0, count: 0 }, EVENING: { qty: 0, earn: 0, count: 0 } };
    for (const row of todayByShift) {
      const k = row.shift?.toUpperCase() === 'EVENING' ? 'EVENING' : 'MORNING';
      shiftStats[k].qty += row._sum.quantity || 0;
      shiftStats[k].earn += row._sum.totalPrice || 0;
      shiftStats[k].count += row._count || 0;
    }

    // Aggregate daily trends and route totals from recent 500 records cleanly
    const byDayMap = new Map();
    const byRouteMap = new Map();
    for (const r of trendSourceRecords) {
      const isoDay = new Date(r.date).toISOString().split('T')[0];
      const dayEntry = byDayMap.get(isoDay) || {
        date: isoDay, morningLitres: 0, eveningLitres: 0, totalLitres: 0, earnings: 0, fatSum: 0, snfSum: 0, count: 0,
      };
      if (r.shift?.toUpperCase() === 'EVENING') dayEntry.eveningLitres += r.quantity || 0;
      else dayEntry.morningLitres += r.quantity || 0;
      dayEntry.totalLitres += r.quantity || 0;
      dayEntry.earnings += r.totalPrice || 0;
      dayEntry.fatSum += r.fat || 0;
      dayEntry.snfSum += r.snf || 0;
      dayEntry.count += 1;
      byDayMap.set(isoDay, dayEntry);

      const rName = r.vendor?.route?.name || 'Unassigned';
      const rEntry = byRouteMap.get(rName) || { route: rName, quantity: 0, earnings: 0, count: 0 };
      rEntry.quantity += r.quantity || 0;
      rEntry.earnings += r.totalPrice || 0;
      rEntry.count += 1;
      byRouteMap.set(rName, rEntry);
    }

    const dailyTrend = Array.from(byDayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((d) => ({
        date: d.date,
        label: new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        morningLitres: Number(d.morningLitres.toFixed(2)),
        eveningLitres: Number(d.eveningLitres.toFixed(2)),
        totalLitres: Number(d.totalLitres.toFixed(2)),
        earnings: Number(d.earnings.toFixed(2)),
        avgFat: d.count ? Number((d.fatSum / d.count).toFixed(2)) : 0,
        avgSnf: d.count ? Number((d.snfSum / d.count).toFixed(2)) : 0,
      }));

    const grossEarnings = allTimeAgg._sum.totalPrice || 0;
    const feedDeductions = feedAgg._sum.totalPrice || 0;
    const netPayable = grossEarnings - feedDeductions;
    const latestSynced = dpuConfigs.find((d) => d.lastSuccessfulSync) || dpuConfigs[0] || null;

    res.json({
      today: {
        quantity: shiftStats.MORNING.qty + shiftStats.EVENING.qty,
        morningQuantity: shiftStats.MORNING.qty,
        eveningQuantity: shiftStats.EVENING.qty,
        morningCount: shiftStats.MORNING.count,
        eveningCount: shiftStats.EVENING.count,
        earnings: shiftStats.MORNING.earn + shiftStats.EVENING.earn,
        count: shiftStats.MORNING.count + shiftStats.EVENING.count,
      },
      settlementPeriod: {
        label: `${formatDay(startDate)} – ${formatDay(endDate)}`,
        startDate, endDate,
        quantity: settleAgg._sum.quantity || 0,
        earnings: settleAgg._sum.totalPrice || 0,
        count: settleAgg._count || 0,
      },
      totals: {
        vendors: totalVendors,
        activeVendors,
        supervisors: activeSupervisors,
        routes: totalRoutes,
        totalMilkLitres: allTimeAgg._sum.quantity || 0,
        totalRecords: allTimeAgg._count || 0,
        avgFat: allTimeAgg._avg.fat || 0,
        avgSnf: allTimeAgg._avg.snf || 0,
        grossEarnings,
        cattleFeedDeductions: feedDeductions,
        netPayable,
      },
      lastMcuSync: latestSynced ? {
        name: latestSynced.name,
        ipAddress: latestSynced.ipAddress,
        status: latestSynced.status,
        lastSuccessfulSync: latestSynced.lastSuccessfulSync,
        autoSyncEnabled: latestSynced.autoSyncEnabled,
        configuredCount: dpuConfigs.length,
      } : null,
      dailyTrend,
      routeSummary: Array.from(byRouteMap.values()).sort((a, b) => b.quantity - a.quantity),
      recentRecords,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error generating dashboard summary', error: error.message });
  }
};

// ── Update record ─────────────────────────────────────────────────────────
// Recheck the route on the database write, even if ownership changed after lookup.
const recordKey = (req, id) => req.user.role === 'SUPERVISOR'
  ? { id, vendor: { route: { supervisorId: req.user.id } } }
  : { id };

const updateRecord = async (req, res) => {
  const { id } = req.params;
  const { quantity, fat, snf, shift } = req.body;
  try {
    const existing = await prisma.dailyRecord.findUnique({ where: recordKey(req, id) });
    if (!existing) return res.status(404).json({ message: 'Record not found' });

    const q = parseFloat(quantity ?? existing.quantity);
    const f = parseFloat(fat      ?? existing.fat);
    const snfVal = parseFloat(snf ?? existing.snf);
    const { baseRate, qualityBonus, totalPrice } = await calcPricing(q, f, snfVal);

    const updated = await prisma.dailyRecord.update({
      where: recordKey(req, id),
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
    if (error.code === 'P2025') return res.status(404).json({ message: 'Record not found' });
    res.status(500).json({ message: 'Error updating record', error: error.message });
  }
};

// ── Delete record ─────────────────────────────────────────────────────────
const deleteRecord = async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.dailyRecord.delete({ where: recordKey(req, id) });
    await createAuditLog(req, 'DELETE_RECORD', 'DailyRecord', id);
    res.json({ message: 'Record deleted successfully' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Record not found' });
    res.status(500).json({ message: 'Error deleting record', error: error.message });
  }
};

module.exports = { createRecord, getVendorRecords, getAllRecords, updateRecord, deleteRecord, getStats, getDashboardSummary };
