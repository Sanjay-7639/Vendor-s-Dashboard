const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const { createRecord, getVendorRecords, getAllRecords, updateRecord, deleteRecord, getStats, getDashboardSummary } = require('../controllers/recordController');
const { auth, authorize } = require('../middleware/auth');
const { vendorScope } = require('../middleware/vendorScope');

router.get('/stats',
  auth,
  authorize(['ADMIN', 'SUPERVISOR', 'VENDOR']),
  vendorScope,
  getStats
);

router.get('/dashboard-summary',
  auth,
  authorize(['ADMIN', 'SUPERVISOR', 'VENDOR']),
  vendorScope,
  getDashboardSummary
);

router.post('/', [
  auth,
  authorize(['ADMIN', 'SUPERVISOR']),
  body('quantity').isNumeric().withMessage('Quantity must be a number'),
  body('fat').isNumeric().withMessage('Fat must be a number'),
  body('snf').optional().isNumeric(),
  validateRequest,
], createRecord);

router.get('/',
  auth,
  authorize(['ADMIN', 'SUPERVISOR', 'VENDOR']),
  vendorScope,
  getAllRecords
);

router.get('/vendor/:vendorId',
  auth,
  authorize(['ADMIN', 'SUPERVISOR', 'VENDOR']),
  vendorScope,
  getVendorRecords
);

router.put('/:id', [
  auth,
  authorize(['ADMIN', 'SUPERVISOR']),
  body('quantity').optional().isNumeric(),
  body('fat').optional().isNumeric(),
  validateRequest,
], updateRecord);

router.delete('/:id', auth, authorize(['ADMIN', 'SUPERVISOR']), deleteRecord);

module.exports = router;

