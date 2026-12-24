const express = require('express');
const router = express.Router();
const { getSyncLogs } = require('../controllers/syncController');
const { auth, authorize } = require('../middleware/auth');

router.get('/logs',      auth, authorize(['ADMIN', 'SUPERVISOR']), getSyncLogs);

module.exports = router;
