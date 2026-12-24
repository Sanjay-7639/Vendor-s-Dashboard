const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  getSyncJobHistory,
  scanExternalDrives, importExternalDrive, uploadPreview, uploadCommit,
  diagnoseFile
} = require('../controllers/mcuController');

// All MCU routes require authentication
router.use(auth);

// Historical jobs and operator-initiated file imports only.
router.get('/jobs',             authorize(['ADMIN', 'SUPERVISOR']), getSyncJobHistory);
router.get('/scan-drives',      authorize(['ADMIN', 'SUPERVISOR']), scanExternalDrives);
router.post('/import-external', authorize(['ADMIN', 'SUPERVISOR']), importExternalDrive);
router.post('/upload-preview',  authorize(['ADMIN', 'SUPERVISOR']), uploadPreview);
router.post('/upload-commit',   authorize(['ADMIN', 'SUPERVISOR']), uploadCommit);
router.post('/diagnose-file',   authorize(['ADMIN', 'SUPERVISOR']), diagnoseFile);

module.exports = router;
