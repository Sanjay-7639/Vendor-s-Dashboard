import api from './api';

export const getSettings    = (category)         => api.get(`/settings/${category}`);
export const updateSettings = (category, data)   => api.put(`/settings/${category}`, data);
export const getPublicRates = ()                 => api.get('/settings/public/rates');
