import api from './api';

export const getRoutes    = ()           => api.get('/routes');
export const createRoute  = (data)       => api.post('/routes', data);
export const updateRoute  = (id, data)   => api.put(`/routes/${id}`, data);
export const deleteRoute  = (id)         => api.delete(`/routes/${id}`);
