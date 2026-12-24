const { requireCentre } = require('../utils/centres');
const express = require('express');
const router = express.Router();
const {
  getShiftReport, getDailyReport, getWeeklyReport, get10DayReport,
  getMonthlyReport, getVendorReport, getPaymentReport,
  getCollectionReport, getOutstandingReport, getLedgerReport,
} = require('../controllers/reportController');
const { auth, authorize } = require('../middleware/auth');
const { vendorScope } = require('../middleware/vendorScope');

const all3   = ['ADMIN', 'SUPERVISOR', 'VENDOR'];
const admin2 = ['ADMIN', 'SUPERVISOR'];

// Admin can explicitly see consolidated reports. Vendors remain self-scoped.
router.use(auth, (req, res, next) => {
  if (req.user.role === 'ADMIN' && !req.query.routeId) return next();
  return requireCentre(req, res, next);
});
router.get('/my-statement', authorize(['VENDOR']), vendorScope, require('../controllers/vendorStatement'));
router.get('/shift',          authorize(all3),   vendorScope, getShiftReport);
router.get('/daily',          authorize(all3),   vendorScope, getDailyReport);
router.get('/weekly',         authorize(all3),   vendorScope, getWeeklyReport);
router.get('/10day',          authorize(all3),   vendorScope, get10DayReport);
router.get('/monthly',        authorize(all3),   vendorScope, getMonthlyReport);
router.get('/payment',        authorize(all3),   vendorScope, getPaymentReport);
router.get('/collection',     authorize(admin2),             getCollectionReport);
router.get('/outstanding',    authorize(admin2),             getOutstandingReport);
router.get('/vendor/:id',     authorize(all3),   vendorScope, getVendorReport);
router.get('/ledger/:id',     authorize(all3),   vendorScope, getLedgerReport);

module.exports = router;
