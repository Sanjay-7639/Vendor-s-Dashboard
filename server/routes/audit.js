const express = require('express');
const router = express.Router();
const { getAuditLogs, getAuditLog } = require('../controllers/auditController');
const { auth, authorize } = require('../middleware/auth');

router.get('/',    auth, authorize(['ADMIN']), getAuditLogs);
router.get('/:id', auth, authorize(['ADMIN']), getAuditLog);

module.exports = router;
