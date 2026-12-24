const prisma = require('../utils/prisma');

const { dateRange, cycleEnd, istDay } = require('../utils/statementDates');

// ── Helper: enforce vendor OR supervisor route scope ───────────────────────
const getScopedWhere = async (req, extra = {}) => {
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
  if (req.centreId) where.vendor = { routeId: req.centreId, ...(req.user.role === 'SUPERVISOR' && {route:{ supervisorId:req.user.id }}) };
  return where;
};

const checkSupervisorVendorAccess = async (req, vendor) => {
  if (req.centreId && vendor?.routeId !== req.centreId) return false;
  if (req.user?.role !== 'SUPERVISOR') return true;
  if (!vendor || !vendor.routeId) return false;
  const route = await prisma.route.findFirst({
    where: { id: vendor.routeId, supervisorId: req.user.id },
    select: { id: true },
  });
  return Boolean(route);
};

// ── Shift Report ──────────────────────────────────────────────────────────
const getShiftReport = async (req, res) => {
  const { date, shift } = req.query;
  if (!date || !shift) return res.status(400).json({ message: 'date and shift are required' });
  try {
    const range = dateRange(date, date);
    if (!range) return res.status(400).json({ message: 'Invalid date' });
    const where = await getScopedWhere(req, { shift, date: range });
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, route: { select: { name: true } } } } },
      orderBy: { date: 'asc' },
    });
    const summary = { totalQuantity: 0, totalEarnings: 0, count: records.length };
    records.forEach(r => { summary.totalQuantity += r.quantity; summary.totalEarnings += r.totalPrice; });
    res.json({ date, shift, records, summary });
  } catch (error) {
    res.status(500).json({ message: 'Error generating shift report', error: error.message });
  }
};

// ── Daily Report ──────────────────────────────────────────────────────────
const getDailyReport = async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ message: 'date is required' });
  try {
    const range = dateRange(date, date);
    if (!range) return res.status(400).json({ message: 'Invalid date' });
    const where = await getScopedWhere(req, { date: range });
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, route: { select: { name: true } } } } },
      orderBy: [{ shift: 'asc' }, { date: 'asc' }],
    });
    const summary = { morning: { qty: 0, earn: 0, count: 0 }, evening: { qty: 0, earn: 0, count: 0 }, total: { qty: 0, earn: 0, count: 0 } };
    records.forEach(r => {
      const s = r.shift?.toLowerCase() === 'evening' ? 'evening' : 'morning';
      summary[s].qty   += r.quantity; summary[s].earn  += r.totalPrice; summary[s].count++;
      summary.total.qty  += r.quantity; summary.total.earn  += r.totalPrice; summary.total.count++;
    });
    res.json({ date, records, summary });
  } catch (error) {
    res.status(500).json({ message: 'Error generating daily report', error: error.message });
  }
};

// ── Weekly Report ─────────────────────────────────────────────────────────
const getWeeklyReport = async (req, res) => {
  const { startDate } = req.query;
  if (!startDate) return res.status(400).json({ message: 'startDate is required' });
  try {
    if (!dateRange(startDate, startDate)) return res.status(400).json({ message: 'Invalid start date' });
    const end = new Date(startDate);
    end.setUTCDate(end.getUTCDate() + 6);
    const range = dateRange(startDate, end.toISOString().slice(0, 10));
    const where = await getScopedWhere(req, { date: range });
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true } } },
      orderBy: { date: 'asc' },
    });
    const byDay = {};
    records.forEach(r => {
      const day = istDay(r.date);
      if (!byDay[day]) byDay[day] = { quantity: 0, earnings: 0, count: 0, records: [] };
      byDay[day].quantity  += r.quantity;
      byDay[day].earnings  += r.totalPrice;
      byDay[day].count++;
      byDay[day].records.push(r);
    });
    const totalQty  = records.reduce((a, r) => a + r.quantity,   0);
    const totalEarn = records.reduce((a, r) => a + r.totalPrice, 0);
    res.json({ startDate, endDate: end.toISOString().split('T')[0], byDay, totalQty, totalEarn, count: records.length });
  } catch (error) {
    res.status(500).json({ message: 'Error generating weekly report', error: error.message });
  }
};

// ── 10-Day Report ─────────────────────────────────────────────────────────
const get10DayReport = async (req, res) => {
  const { startDate } = req.query;
  if (!startDate) return res.status(400).json({ message: 'startDate is required' });
  try {
    const endDate = cycleEnd(startDate);
    if (!endDate) return res.status(400).json({ message: 'Invalid start date' });
    const where = await getScopedWhere(req, { date: dateRange(startDate, endDate) });
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, route: { select: { name: true } } } } },
      orderBy: { date: 'asc' },
    });
    const totalQty  = records.reduce((a, r) => a + r.quantity,   0);
    const totalEarn = records.reduce((a, r) => a + r.totalPrice, 0);
    res.json({ startDate, endDate, records, totalQty, totalEarn });
  } catch (error) {
    res.status(500).json({ message: 'Error generating 10-day report', error: error.message });
  }
};

// ── Monthly Report ────────────────────────────────────────────────────────
const getMonthlyReport = async (req, res) => {
  const { year, month } = req.query;
  if (!year || !month) return res.status(400).json({ message: 'year and month are required' });
  try {
    const prefix = year + '-' + String(month).padStart(2, '0');
    const range = dateRange(prefix + '-01', cycleEnd(prefix + '-21'));
    if (!range) return res.status(400).json({ message: 'Invalid month' });
    const where = await getScopedWhere(req, { date: range });
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, route: { select: { name: true } } } } },
      orderBy: { date: 'asc' },
    });
    const totalQty  = records.reduce((a, r) => a + r.quantity,   0);
    const totalEarn = records.reduce((a, r) => a + r.totalPrice, 0);
    res.json({ year, month, records, totalQty, totalEarn, count: records.length });
  } catch (error) {
    res.status(500).json({ message: 'Error generating monthly report', error: error.message });
  }
};

// ── Vendor Report ─────────────────────────────────────────────────────────
const getVendorReport = async (req, res) => {
  const { id } = req.params;
  const { startDate, endDate } = req.query;
  if (req.user.role === 'VENDOR' && id !== req.user.id) {
    return res.status(403).json({ message: 'Forbidden' });
  }
  try {
    const vendor = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, userId: true, routeId: true, route: true } });
    if (!(await checkSupervisorVendorAccess(req, vendor))) {
      return res.status(403).json({ message: 'Forbidden: Vendor is not on your assigned route.' });
    }
    const where = { vendorId: id };
    if (startDate || endDate) {
      where.date = dateRange(startDate, endDate);
      if (!where.date) return res.status(400).json({ message: 'Choose valid dates in order.' });
    }
    const records = await prisma.dailyRecord.findMany({
      where,
      orderBy: { date: 'desc' },
    });
    const totalQty  = records.reduce((a, r) => a + r.quantity,   0);
    const totalEarn = records.reduce((a, r) => a + r.totalPrice, 0);
    res.json({ vendor, records, totalQty, totalEarn });
  } catch (error) {
    res.status(500).json({ message: 'Error generating vendor report', error: error.message });
  }
};

// ── Payment Report ────────────────────────────────────────────────────────
const getPaymentReport = async (req, res) => {
  const { startDate, endDate } = req.query;
  try {
    const where = await getScopedWhere(req);
    if (startDate || endDate) {
      where.date = dateRange(startDate, endDate);
      if (!where.date) return res.status(400).json({ message: 'Choose valid dates in order.' });
    }
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, route: { select: { name: true } } } } },
    });
    // Group by vendor
    const byVendor = {};
    records.forEach(r => {
      const key = r.vendorId;
      if (!byVendor[key]) byVendor[key] = { vendor: r.vendor, quantity: 0, totalPayment: 0, records: [] };
      byVendor[key].quantity     += r.quantity;
      byVendor[key].totalPayment += r.totalPrice;
      byVendor[key].records.push(r);
    });
    res.json(Object.values(byVendor));
  } catch (error) {
    res.status(500).json({ message: 'Error generating payment report', error: error.message });
  }
};

// ── Collection Report ─────────────────────────────────────────────────────
const getCollectionReport = async (req, res) => {
  const { startDate, endDate } = req.query;
  try {
    const where = await getScopedWhere(req);
    if (startDate || endDate) {
      where.date = dateRange(startDate, endDate);
      if (!where.date) return res.status(400).json({ message: 'Choose valid dates in order.' });
    }
    const records = await prisma.dailyRecord.findMany({
      where,
      include: { vendor: { select: { name: true, userId: true, routeId: true, route: { select: { name: true } } } } },
    });
    // Group by route
    const byRoute = {};
    records.forEach(r => {
      const routeName = r.vendor?.route?.name || 'Unassigned';
      if (!byRoute[routeName]) byRoute[routeName] = { route: routeName, quantity: 0, earnings: 0, vendors: new Set() };
      byRoute[routeName].quantity += r.quantity;
      byRoute[routeName].earnings += r.totalPrice;
      byRoute[routeName].vendors.add(r.vendorId);
    });
    const result = Object.values(byRoute).map(r => ({ ...r, vendorCount: r.vendors.size, vendors: undefined }));
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Error generating collection report', error: error.message });
  }
};

// ── Outstanding / Net Payable Report (zero N+1 groupBy) ───────────────────
const getOutstandingReport = async (req, res) => {
  try {
    let routeFilter = {};
    if (req.user?.role === 'SUPERVISOR') {
      const supervisedRoutes = await prisma.route.findMany({
        where: { supervisorId: req.user.id },
        select: { id: true },
      });
      routeFilter = { routeId: { in: supervisedRoutes.map((r) => r.id) } };
    }

    if (req.centreId) routeFilter = { routeId: req.centreId, ...(req.user.role === 'SUPERVISOR' && {route:{ supervisorId:req.user.id }}) };
    const [vendors, milkGroups, feedGroups] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'VENDOR', isActive: true, ...routeFilter },
        select: { id: true, userId: true, name: true, route: { select: { name: true } } },
        orderBy: { userId: 'asc' },
      }),
      prisma.dailyRecord.groupBy({
        by: ['vendorId'],
        where: { vendor: routeFilter },
        _sum: { quantity: true, totalPrice: true },
        _max: { date: true },
      }),
      prisma.cattleFeed.groupBy({
        by: ['vendorId'],
        where: { vendor: routeFilter },
        _sum: { totalPrice: true },
      }),
    ]);

    const milkMap = new Map(milkGroups.map((m) => [m.vendorId, m]));
    const feedMap = new Map(feedGroups.map((f) => [f.vendorId, f._sum.totalPrice || 0]));

    const outstanding = vendors.map((v) => {
      const m = milkMap.get(v.id);
      const grossEarnings = m?._sum?.totalPrice || 0;
      const feedDeductions = feedMap.get(v.id) || 0;
      return {
        id: v.id,
        userId: v.userId,
        name: v.name,
        routeName: v.route?.name || 'Unassigned',
        lastRecord: m?._max?.date || null,
        totalLitres: m?._sum?.quantity || 0,
        grossEarnings,
        feedDeductions,
        totalDue: Number((grossEarnings - feedDeductions).toFixed(2)),
      };
    });
    res.json(outstanding);
  } catch (error) {
    res.status(500).json({ message: 'Error generating outstanding report', error: error.message });
  }
};

// ── Ledger Report ─────────────────────────────────────────────────────────
const getLedgerReport = async (req, res) => {
  const { id } = req.params;
  if (req.user.role === 'VENDOR' && id !== req.user.id) {
    return res.status(403).json({ message: 'Forbidden' });
  }
  const { startDate, endDate } = req.query;
  try {
    const vendor = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, userId: true, routeId: true } });
    if (!(await checkSupervisorVendorAccess(req, vendor))) {
      return res.status(403).json({ message: 'Forbidden: Vendor is not on your assigned route.' });
    }
    const where = { vendorId: id };
    if (startDate || endDate) {
      where.date = dateRange(startDate, endDate);
      if (!where.date) return res.status(400).json({ message: 'Choose valid dates in order.' });
    }
    const records = await prisma.dailyRecord.findMany({ where, orderBy: { date: 'asc' } });
    let runningTotal = 0;
    const ledger = records.map(r => {
      runningTotal += r.totalPrice;
      return { ...r, runningTotal };
    });
    res.json({ vendor, ledger, grandTotal: runningTotal });
  } catch (error) {
    res.status(500).json({ message: 'Error generating ledger', error: error.message });
  }
};

module.exports = {
  getShiftReport, getDailyReport, getWeeklyReport, get10DayReport,
  getMonthlyReport, getVendorReport, getPaymentReport,
  getCollectionReport, getOutstandingReport, getLedgerReport,
};
