import api from './api';

export const startSync    = () => api.post('/sync/start');
export const pauseSync    = () => api.post('/sync/pause');
export const resumeSync   = () => api.post('/sync/resume');
export const cancelSync   = () => api.post('/sync/cancel');
export const retrySync    = () => api.post('/sync/retry');
export const getSyncStatus= () => api.get('/sync/status');
export const getSyncLogs  = (params) => api.get('/sync/logs', { params });
