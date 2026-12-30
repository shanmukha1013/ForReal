import { apiClient } from './api';

export const chatService = {
  conversations: () => apiClient.get('/messages/conversations').then((res) => res.data),
  openWith: (userId) => apiClient.post('/messages/conversations', { userId }).then((res) => res.data),
  updateConversation: (id, changes) => apiClient.patch(`/messages/conversations/${id}`, changes).then((res) => res.data),
  clearConversation: (id, { keep }) => apiClient.delete(`/messages/conversations/${id}`, { params: { keep } }),

  // Looking is separate from reading: the thread is marked read explicitly,
  // when it is really on screen.
  messages: (id, { cursor, limit = 50 } = {}) =>
    apiClient.get(`/messages/${id}`, { params: { cursor, limit, markRead: false } }).then((res) => res.data),
  markRead: (id) => apiClient.post(`/messages/${id}/read`),

  send: ({ recipientId, content, clientId, replyTo, forwardOf, file, meta = {} }) => {
    if (!file) return apiClient.post('/messages', { recipientId, content, clientId, replyTo, forwardOf }).then((res) => res.data);
    const form = new FormData();
    const fields = { recipientId, content, clientId, replyTo, ...meta, waveform: meta.waveform && JSON.stringify(meta.waveform) };
    Object.entries(fields).forEach(([name, value]) => value !== undefined && value !== null && form.append(name, value));
    form.append('file', file, file.name || 'file');
    return apiClient.post('/messages', form).then((res) => res.data);
  },

  edit: (id, content) => apiClient.patch(`/messages/item/${id}`, { content }).then((res) => res.data),
  remove: (id, scope) => apiClient.delete(`/messages/item/${id}`, { params: { for: scope } }),
  react: (id, emoji) => apiClient.put(`/messages/item/${id}/reaction`, { emoji }).then((res) => res.data),
  star: (id, isStarred) => apiClient.put(`/messages/item/${id}/star`, { isStarred }).then((res) => res.data),

  starred: () => apiClient.get('/messages/starred').then((res) => res.data.messages),
  search: (q, { conversationId, signal } = {}) =>
    apiClient.get('/messages/search', { params: { q, conversationId }, signal }).then((res) => res.data.messages),
  findPeople: (q, { signal } = {}) =>
    apiClient.get('/search', { params: { q, type: 'users', limit: 20 }, signal }).then((res) => res.data.users),
  setBlocked: (userId, isBlocked) => apiClient.put(`/messages/blocked/${userId}`, { isBlocked }),
  media: (id) => apiClient.get(`/messages/media/${id}`, { responseType: 'blob', timeout: 120000 }),
};
