import api from './api';

export const login                  = (userId, password)      => api.post('/auth/login', { userId, password });
export const forgotPassword         = (userId)                => api.post('/auth/forgot-password', { userId });
export const resetPasswordWithToken = (resetToken, newPassword) => api.post('/auth/reset-password', { resetToken, newPassword });
export const getMe                  = ()                       => api.get('/auth/me');
export const updateProfile          = (data)                  => api.put('/auth/me', data);
export const changePassword         = (currentPassword, newPassword) => api.put('/auth/password', { currentPassword, newPassword });
export const resetPassword          = (targetUserId, newPassword)    => api.post(`/auth/reset/${targetUserId}`, { newPassword });
export const logout                 = ()                       => api.post('/auth/logout');

