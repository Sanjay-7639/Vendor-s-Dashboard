const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const {
  login,
  getMe,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPasswordWithToken,
  resetPassword,
  logout,
} = require('../controllers/authController');
const { auth, authorize } = require('../middleware/auth');

router.post('/login', [
  body('userId').notEmpty().withMessage('User ID or Phone Number is required'),
  body('password').notEmpty().withMessage('Password is required'),
  validateRequest,
], login);

router.post('/forgot-password', [
  body('userId').notEmpty().withMessage('User ID or Phone Number is required'),
  validateRequest,
], forgotPassword);

router.post('/reset-password', [
  body('resetToken').notEmpty().withMessage('Reset token is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  validateRequest,
], resetPasswordWithToken);

router.get('/me', auth, getMe);
router.put('/me', auth, updateProfile);

router.put('/password', auth, [
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  validateRequest,
], changePassword);

router.post('/reset/:targetUserId', auth, authorize(['ADMIN']), [
  body('newPassword').optional().isLength({ min: 6 }),
  validateRequest,
], resetPassword);

router.post('/logout', auth, logout);

module.exports = router;


