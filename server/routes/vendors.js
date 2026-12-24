const { requireCentre } = require('../utils/centres');
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const {
  getVendors, createVendor, updateVendor, deleteVendor, toggleVendorStatus,
  getSupervisors, createSupervisor, updateSupervisor, deleteSupervisor,
  bulkImportPreview, bulkImportCommit,
} = require('../controllers/vendorController');
const { auth, authorize } = require('../middleware/auth');

const vendorBody = [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('name').notEmpty().withMessage('Name is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validateRequest,
];

// ─── Supervisors ──────────────────────────────────────────────────────────
router.get('/supervisors',       auth, authorize(['ADMIN']), getSupervisors);
router.post('/supervisors',      auth, authorize(['ADMIN']),               vendorBody, createSupervisor);
router.put('/supervisors/:id',   auth, authorize(['ADMIN']),               updateSupervisor);
router.delete('/supervisors/:id', auth, authorize(['ADMIN']),              deleteSupervisor);

// ─── Bulk Vendor Import (ADMIN ONLY) ──────────────────────────────────────
router.post('/bulk-import-preview', auth, authorize(['ADMIN']), bulkImportPreview);
router.post('/bulk-import-commit',  auth, authorize(['ADMIN']), bulkImportCommit);

// ─── Vendors ──────────────────────────────────────────────────────────────
router.get('/', auth, authorize(['ADMIN', 'SUPERVISOR']), (req, res, next) => {
  // Only admins can request a consolidated directory for reporting and imports.
  if (req.user.role === 'ADMIN') return next();
  return requireCentre(req, res, next);
}, getVendors);
router.post('/',          auth, authorize(['ADMIN', 'SUPERVISOR']), vendorBody, createVendor);
router.put('/:id',        auth, authorize(['ADMIN', 'SUPERVISOR']), updateVendor);
router.delete('/:id',     auth, authorize(['ADMIN']),               deleteVendor);
router.patch('/:id/status', auth, authorize(['ADMIN']),             toggleVendorStatus);

module.exports = router;
