import api from './api';

// Vendors
export const getVendors        = (params)    => api.get('/vendors', { params });
export const createVendor      = (data)      => api.post('/vendors', data);
export const updateVendor      = (id, data)  => api.put(`/vendors/${id}`, data);
export const deleteVendor      = (id)        => api.delete(`/vendors/${id}`);
export const toggleVendorStatus= (id)        => api.patch(`/vendors/${id}/status`);

// Supervisors
export const getSupervisors      = ()         => api.get('/vendors/supervisors');
export const createSupervisor    = (data)     => api.post('/vendors/supervisors', data);
export const updateSupervisor    = (id, data) => api.put(`/vendors/supervisors/${id}`, data);
export const deleteSupervisor    = (id)       => api.delete(`/vendors/supervisors/${id}`);
