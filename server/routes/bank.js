const express = require('express');
const router = express.Router();
const { getBankDetails, upsertBankDetails, verifyIfscCode } = require('../controllers/bankController');
const { auth, authorize } = require('../middleware/auth');
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');

// Real-time IFSC verification & lookup
router.get('/ifsc/:ifscCode', auth, verifyIfscCode);

// Vendor/Supervisor Bank Details CRUD
router.get('/', auth, getBankDetails);
router.put('/', auth, [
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
