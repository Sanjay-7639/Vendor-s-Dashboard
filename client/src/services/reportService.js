import api from './api';

export const getShiftReport      = (params) => api.get('/reports/shift',       { params });
export const getDailyReport      = (params) => api.get('/reports/daily',       { params });
export const getWeeklyReport     = (params) => api.get('/reports/weekly',      { params });
export const get10DayReport      = (params) => api.get('/reports/10day',       { params });
export const getMonthlyReport    = (params) => api.get('/reports/monthly',     { params });
export const getVendorReport     = (id, params) => api.get(`/reports/vendor/${id}`, { params });
export const getPaymentReport    = (params) => api.get('/reports/payment',     { params });
export const getCollectionReport = (params) => api.get('/reports/collection',  { params });
export const getOutstandingReport= (params) => api.get('/reports/outstanding', { params });
export const getLedgerReport     = (id, params) => api.get(`/reports/ledger/${id}`, { params });

export const getAuditLogs = (params) => api.get('/audit', { params });

