const express = require('express');
const router = express.Router();
const {
  getBankDetails,
  upsertBankDetails,
  verifyIfscCode,
  bulkBankUpdatePreview,
  bulkBankUpdateCommit,
  bulkBankUpdateRevert,
} = require('../controllers/bankController');
const { auth, authorize } = require('../middleware/auth');
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');

// Real-time IFSC verification & lookup
router.get('/ifsc/:ifscCode', auth, verifyIfscCode);

// Admin Bulk Account Update (Preview Differences & One-Click Transactional Commit)
router.post('/bulk-update-preview', auth, authorize(['ADMIN']), bulkBankUpdatePreview);
router.post('/bulk-update-commit',  auth, authorize(['ADMIN']), bulkBankUpdateCommit);
router.post('/bulk-update-revert',  auth, authorize(['ADMIN']), bulkBankUpdateRevert);

// Vendor/Supervisor Bank Details CRUD (Vendors are strictly read-only)
router.get('/', auth, getBankDetails);
router.put('/', auth, authorize(['ADMIN', 'SUPERVISOR']), [
  body('bankName').notEmpty().withMessage('Bank name is required'),
  body('accountNumber').notEmpty().withMessage('Account number is required'),
  body('ifscCode').notEmpty().withMessage('IFSC code is required'),
  validateRequest,
], upsertBankDetails);

// Admin: view or update any vendor/supervisor's bank details
router.get('/:userId', auth, authorize(['ADMIN']), getBankDetails);
router.put('/:userId', auth, authorize(['ADMIN']), [
  body('bankName').notEmpty().withMessage('Bank name is required'),
  body('accountNumber').notEmpty().withMessage('Account number is required'),
  body('ifscCode').notEmpty().withMessage('IFSC code is required'),
  validateRequest,
], upsertBankDetails);

module.exports = router;
