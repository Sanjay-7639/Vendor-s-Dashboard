const { dateRange } = require('../utils/statementDates');

async function vendorStatement(req, res) {
  const { startDate, endDate } = req.query;
  const date = dateRange(startDate, endDate);
  if (!date) return res.status(400).json({ message: 'Choose valid dates in order.' });
  const vendorId = req.user.id;
  const where = { vendorId, date };
  const prisma = require('../utils/prisma');
  try {
    const [vendor, records, feeds] = await prisma.$transaction([
      prisma.user.findUnique({
        where: { id: vendorId },
        select: { name: true, userId: true, memberId: true, isActive: true, role: true },
      }),
      prisma.dailyRecord.findMany({
        where, orderBy: { date: 'asc' },
        select: { date: true, shift: true, quantity: true, fat: true, snf: true, totalPrice: true },
      }),
      prisma.cattleFeed.findMany({
        where, orderBy: { date: 'asc' },
        select: { date: true, company: true, quantity: true, unitPrice: true, totalPrice: true },
      }),
    ], { isolationLevel: 'RepeatableRead' });
    if (!vendor?.isActive || vendor.role !== 'VENDOR') return res.sendStatus(403);
    res.set('Cache-Control', 'private, no-store');
    res.json({ name: vendor.name, code: vendor.memberId || vendor.userId, startDate, endDate, records, feeds });
  } catch {
    res.status(500).json({ message: 'Unable to load your statement. Please retry.' });
  }
}

module.exports = vendorStatement;
