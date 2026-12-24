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
router.get('/jobs',             authorize(['ADMIN']), getSyncJobHistory);
router.get('/scan-drives',      authorize(['ADMIN']), scanExternalDrives);
router.post('/import-external', authorize(['ADMIN']), importExternalDrive);
router.post('/upload-preview',  authorize(['ADMIN']), uploadPreview);
router.post('/upload-commit',   authorize(['ADMIN']), uploadCommit);
router.post('/diagnose-file',   authorize(['ADMIN']), diagnoseFile);

module.exports = router;
