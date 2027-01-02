import { apiClient } from './api';

const on = (id, mark) => (isOn) => apiClient.put(`/complaints/${id}/${mark}`, { on: isOn });

export const complaintService = {
  list: (params) => apiClient.get('/complaints', { params }),
  // The same for everybody, so it does not wait for the session.
  overview: () => apiClient.get('/complaints/overview', { isPublic: true }),
  get: (id) => apiClient.get(`/complaints/${id}`),
  check: (draft) => apiClient.post('/complaints/check', draft),
  // Do not set Content-Type for FormData: the browser adds the boundary.
  create: (formData) => apiClient.post('/complaints', formData),
  edit: (id, draft) => apiClient.patch(`/complaints/${id}`, draft),
  remove: (id) => apiClient.delete(`/complaints/${id}`),

  support: (id, isOn) => on(id, 'support')(isOn),
  bookmark: (id, isOn) => on(id, 'bookmark')(isOn),
  follow: (id, isOn) => on(id, 'follow')(isOn),

  comments: (id, params) => apiClient.get(`/complaints/${id}/comments`, { params }),
  addComment: (id, content, parentComment) => apiClient.post(`/complaints/${id}/comments`, { content, parentComment }),
  editComment: (id, commentId, content) => apiClient.patch(`/complaints/${id}/comments/${commentId}`, { content }),
  deleteComment: (id, commentId) => apiClient.delete(`/complaints/${id}/comments/${commentId}`),

  addUpdate: (id, formData) => apiClient.post(`/complaints/${id}/updates`, formData),
  changeStatus: (id, formData) => apiClient.post(`/complaints/${id}/status`, formData),
  report: (id, data) => apiClient.post(`/complaints/${id}/reports`, data),

  // Files that are not public yet need the session.
  file: (fileId) => apiClient.get(`/complaints/media/${fileId}`, { responseType: 'blob' }),
  removeFile: (fileId) => apiClient.delete(`/complaints/media/${fileId}`),

  queue: () => apiClient.get('/complaints/moderation/queue'),
  moderate: (id, action, reason) => apiClient.post(`/complaints/moderation/complaints/${id}`, { action, reason }),
  dismissReports: (id, comment) => apiClient.post(`/complaints/moderation/complaints/${id}/dismiss`, { comment }),
  removeComment: (id, commentId, reason) => apiClient.post(`/complaints/moderation/complaints/${id}/comments/${commentId}`, { reason }),
  reviewFile: (fileId, action, reason) => apiClient.post(`/complaints/moderation/media/${fileId}`, { action, reason }),
  viewIdentity: (id, reason) => apiClient.post(`/complaints/moderation/complaints/${id}/identity`, { reason }),
};
