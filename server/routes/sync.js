const express = require('express');
const router = express.Router();
const { startSync, pauseSync, resumeSync, cancelSync, retrySync, getSyncStatus, getSyncLogs } = require('../controllers/syncController');
const { auth, authorize } = require('../middleware/auth');

router.post('/start',    auth, authorize(['ADMIN', 'SUPERVISOR']), startSync);
router.post('/pause',    auth, authorize(['ADMIN']),               pauseSync);
router.post('/resume',   auth, authorize(['ADMIN']),               resumeSync);
router.post('/cancel',   auth, authorize(['ADMIN']),               cancelSync);
router.post('/retry',    auth, authorize(['ADMIN']),               retrySync);
router.get('/status',    auth, authorize(['ADMIN', 'SUPERVISOR']), getSyncStatus);
router.get('/logs',      auth, authorize(['ADMIN', 'SUPERVISOR']), getSyncLogs);

module.exports = router;
