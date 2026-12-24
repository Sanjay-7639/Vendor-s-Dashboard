import api from './api';
export const getSyncJobHistory = () => api.get('/mcu/jobs');
export const scanExternalDrives = () => api.get('/mcu/scan-drives');
export const importExternalDrive = (data) => api.post('/mcu/import-external', data);
export const uploadPreview = (data) => api.post('/mcu/upload-preview', data);
export const uploadCommit = (data) => api.post('/mcu/upload-commit', data);
export const diagnoseFile = (data) => api.post('/mcu/diagnose-file', data);
