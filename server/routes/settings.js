const express = require('express');
const router = express.Router();
const { getSettings, updateSettings, getPublicRates } = require('../controllers/settingsController');
const { auth, authorize } = require('../middleware/auth');

router.get('/public/rates',   auth, getPublicRates);                          // All roles
router.get('/:category',      auth, authorize(['ADMIN']), getSettings);        // Admin only
router.put('/:category',      auth, authorize(['ADMIN']), updateSettings);     // Admin only

module.exports = router;
