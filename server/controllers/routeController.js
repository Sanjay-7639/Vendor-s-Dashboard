const { centreLabel, routeScope } = require('../utils/centres');
const prisma = require('../utils/prisma');

const createRoute = async (req, res) => {
  const { name, supervisorId } = req.body;
  try {
    const route = await prisma.route.create({
      data: { name, supervisorId }
    });
    res.status(201).json(route);
  } catch (error) {
    res.status(500).json({ message: 'Error creating route', error: error.message });
  }
};

const getRoutes = async (req, res) => {
  try {
    const routes = await prisma.route.findMany({
      where: routeScope(req.user),
      include: {
        supervisor: { select: { name: true, userId: true } },
        _count: { select: { vendors: true } }
      }
    });
    res.json(routes.map(r => ({ ...r, centreLabel: centreLabel(r.name) })));
  } catch (error) {
    res.status(500).json({ message: 'Error fetching routes', error: error.message });
  }
};

const updateRoute = async (req, res) => {
  const { id } = req.params;
  const { name, supervisorId } = req.body;
  try {
    const route = await prisma.route.update({
      where: { id },
      data: { name, supervisorId }
    });
    res.json(route);
  } catch (error) {
    res.status(500).json({ message: 'Error updating route', error: error.message });
  }
};

const deleteRoute = async (req, res) => {
  const { id } = req.params;
  try {
    // Unassign vendors from this route before deleting
    await prisma.user.updateMany({ where: { routeId: id }, data: { routeId: null } });
    await prisma.route.delete({ where: { id } });
    res.json({ message: 'Route deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting route', error: error.message });
  }
};

/**
 * GET /api/routes/summary
 * Returns per-route aggregated milk collection totals:
 * totalVendors, totalDeliveries, totalLitres, totalEarnings, avgFat, avgSnf
 */
const getRouteSummary = async (req, res) => {
  try {
    // Fetch all routes with their vendors and the vendors' milk records
    const routes = await prisma.route.findMany({
      where: routeScope(req.user),
      include: {
        supervisor: { select: { name: true, userId: true } },
        vendors: {
          select: {
            id: true,
            name: true,
            records: {
              select: {
                quantity: true,
                fat: true,
                snf: true,
                totalPrice: true,
              }
            }
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    const summary = routes.map(route => {
      const allRecords = route.vendors.flatMap(v => v.records || []);
      const totalDeliveries = allRecords.length;
      const totalLitres = allRecords.reduce((s, r) => s + (r.quantity || 0), 0);
      const totalEarnings = allRecords.reduce((s, r) => s + (r.totalPrice || 0), 0);
      const avgFat = totalDeliveries > 0
        ? allRecords.reduce((s, r) => s + (r.fat || 0), 0) / totalDeliveries
        : 0;
      const avgSnf = totalDeliveries > 0
        ? allRecords.reduce((s, r) => s + (r.snf || 8.5), 0) / totalDeliveries
        : 0;

      return {
        id: route.id,
        name: route.name,
        centreLabel: centreLabel(route.name),
        supervisor: route.supervisor,
        totalVendors: route.vendors.length,
        totalDeliveries,
        totalLitres: parseFloat(totalLitres.toFixed(2)),
        totalEarnings: parseFloat(totalEarnings.toFixed(2)),
        avgFat: parseFloat(avgFat.toFixed(2)),
        avgSnf: parseFloat(avgSnf.toFixed(2)),
      };
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching route summary', error: error.message });
  }
};

module.exports = { createRoute, getRoutes, updateRoute, deleteRoute, getRouteSummary };
