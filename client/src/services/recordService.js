import api from './api';

export const getRecords          = (params)           => api.get('/records', { params });
export const getVendorRecords    = (vendorId, params) => api.get(`/records/vendor/${vendorId}`, { params });
export const createRecord        = (data)             => api.post('/records', data);
export const updateRecord        = (id, data)         => api.put(`/records/${id}`, data);
export const deleteRecord        = (id)               => api.delete(`/records/${id}`);
export const getStats            = ()                 => api.get('/records/stats');
export const getDashboardSummary = ()                 => api.get('/records/dashboard-summary');
