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

router.get('/my-statement', auth, authorize(['VENDOR']), vendorScope, require('../controllers/vendorStatement'));
router.get('/shift',          auth, authorize(all3),   vendorScope, getShiftReport);
router.get('/daily',          auth, authorize(all3),   vendorScope, getDailyReport);
router.get('/weekly',         auth, authorize(all3),   vendorScope, getWeeklyReport);
router.get('/10day',          auth, authorize(all3),   vendorScope, get10DayReport);
router.get('/monthly',        auth, authorize(all3),   vendorScope, getMonthlyReport);
router.get('/payment',        auth, authorize(all3),   vendorScope, getPaymentReport);
router.get('/collection',     auth, authorize(admin2),             getCollectionReport);
router.get('/outstanding',    auth, authorize(admin2),             getOutstandingReport);
router.get('/vendor/:id',     auth, authorize(all3),   vendorScope, getVendorReport);
router.get('/ledger/:id',     auth, authorize(all3),   vendorScope, getLedgerReport);

module.exports = router;
