const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  getDpuConfigs, createDpuConfig, updateDpuConfig, testDpuConnection,
  getSyncJobHistory, getStatus, getProgressStatus, fetchRecords,
  scanExternalDrives, importExternalDrive, uploadPreview, uploadCommit,
  diagnoseFile
} = require('../controllers/mcuController');


// All MCU routes require authentication
router.use(auth);

// ADMIN & SUPERVISOR routes: View configs, status, progress, history, test connection, trigger fetch & pendrive import
router.get('/configs',          authorize(['ADMIN', 'SUPERVISOR']), getDpuConfigs);
router.get('/status',           authorize(['ADMIN', 'SUPERVISOR']), getStatus);
router.get('/progress',         authorize(['ADMIN', 'SUPERVISOR']), getProgressStatus);
router.get('/jobs',             authorize(['ADMIN', 'SUPERVISOR']), getSyncJobHistory);
router.post('/configs/:id/test', authorize(['ADMIN', 'SUPERVISOR']), testDpuConnection);
router.post('/fetch',           authorize(['ADMIN', 'SUPERVISOR']), fetchRecords);
router.get('/scan-drives',      authorize(['ADMIN', 'SUPERVISOR']), scanExternalDrives);
router.post('/import-external', authorize(['ADMIN', 'SUPERVISOR']), importExternalDrive);
router.post('/upload-preview',  authorize(['ADMIN', 'SUPERVISOR']), uploadPreview);
router.post('/upload-commit',   authorize(['ADMIN', 'SUPERVISOR']), uploadCommit);
router.post('/diagnose-file',   authorize(['ADMIN', 'SUPERVISOR']), diagnoseFile);


// STRICTLY ADMIN ONLY routes: Create & Update DPU network configuration and Auto-Sync toggles
router.post('/configs',      authorize(['ADMIN']), createDpuConfig);
router.put('/configs/:id',  authorize(['ADMIN']), updateDpuConfig);

module.exports = router;
