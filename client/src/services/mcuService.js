import api from './api';

export const getMcuStatus = () => api.get('/mcu/status');
export const getMcuProgress = () => api.get('/mcu/progress');
export const getMcuConfigs = () => api.get('/mcu/configs');
export const createMcuConfig = (data) => api.post('/mcu/configs', data);
export const updateMcuConfig = (id, data) => api.put(`/mcu/configs/${id}`, data);
export const testMcuConnection = (id, data) => api.post(`/mcu/configs/${id || 'default'}/test`, data);
export const getSyncJobHistory = () => api.get('/mcu/jobs');
export const connectMcu = () => api.post('/mcu/connect');
export const fetchMcuRecords = (dpuId) => api.post('/mcu/fetch', { dpuId });
export const scanExternalDrives = () => api.get('/mcu/scan-drives');
export const importExternalDrive = (data) => api.post('/mcu/import-external', data);
export const uploadPreview = (data) => api.post('/mcu/upload-preview', data);
export const uploadCommit = (data) => api.post('/mcu/upload-commit', data);
export const diagnoseFile = (data) => api.post('/mcu/diagnose-file', data);

export default {
  getMcuStatus,
  getMcuProgress,
  getMcuConfigs,
  createMcuConfig,
  updateMcuConfig,
  testMcuConnection,
  getSyncJobHistory,
  connectMcu,
  fetchMcuRecords,
  scanExternalDrives,
  importExternalDrive,
  uploadPreview,
  uploadCommit,
  diagnoseFile,
};

