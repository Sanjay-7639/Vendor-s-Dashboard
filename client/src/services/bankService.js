import api from './api';

export const getMyBank            = ()         => api.get('/bank');
export const upsertBank           = (data)     => api.put('/bank', data);
export const getVendorBank        = (userId)   => api.get(`/bank/${userId}`);
export const verifyIfsc           = (ifscCode) => api.get(`/bank/ifsc/${ifscCode}`);
export const previewBulkBankUpdate= (data)     => api.post('/bank/bulk-update-preview', data);
export const commitBulkBankUpdate = (data)     => api.post('/bank/bulk-update-commit', data);
export const revertBulkBankUpdate = (data)     => api.post('/bank/bulk-update-revert', data);
