import api from './api';

export const getMyBank     = ()         => api.get('/bank');
export const upsertBank    = (data)     => api.put('/bank', data);
export const getVendorBank = (userId)   => api.get(`/bank/${userId}`);
export const verifyIfsc    = (ifscCode) => api.get(`/bank/ifsc/${ifscCode}`);
