import apiClient from '@/services/api';
import { complaintService } from '@/services/complaintService';
import { debateService } from '@/services/debateService';
import { fetchCached } from '@/lib/cache';

/*
 * The reads that pages share. Each has one key, so the sidebar, a page and the
 * prefetch on a link all use the same answer instead of asking three times.
 */
export const debateListQuery = ({ sort = 'trending', category = '', page = 1, limit = 10 } = {}) => ({
  key: `debates:${sort}:${category}:${page}:${limit}`,
  fetcher: () => debateService.list({
    page,
    limit,
    category: category || undefined,
    ...(sort === 'finished' ? { status: 'finished', sort: 'newest' } : { sort, status: sort === 'newest' ? undefined : 'open' }),
  }).then((res) => res.data),
});

export const debateQuery = (id) => ({
  key: `debate:${id}`,
  fetcher: () => debateService.get(id).then((res) => res.data),
});

export const debateArgumentsQuery = (id) => ({
  key: `arguments:${id}`,
  fetcher: () => debateService.listArguments(id, { page: 1, limit: 20, sort: 'newest' }).then((res) => res.data),
});

export const contactsQuery = () => ({
  key: 'contacts',
  fetcher: () => apiClient.get('/messages/contacts').then((res) => res.data),
});

export const notificationsQuery = () => ({
  key: 'notifications',
  fetcher: () => apiClient.get('/notifications', { params: { page: 1, limit: 20 } }).then((res) => res.data),
});

export const complaintListQuery = ({ category = '', status = '', show = '', sort = 'latest', place = '', q = '' } = {}) => ({
  key: `complaints:${[category, status, show, sort, place, q].map(encodeURIComponent).join(':')}`,
  fetcher: (cursor) => complaintService.list({
    category: category || undefined,
    status: status || undefined,
    show: show || undefined,
    sort,
    place: place || undefined,
    q: q || undefined,
    cursor,
  }).then((res) => res.data),
});

export const complaintOverviewQuery = () => ({
  key: 'complaint-overview',
  fetcher: () => complaintService.overview().then((res) => res.data),
});

export const complaintQuery = (id) => ({
  key: `complaint:${id}`,
  fetcher: () => complaintService.get(id).then((res) => res.data),
});

// How long an answer counts as "just fetched" and is not asked for again.
export const JUST_NOW = 5000;

export const prefetch = ({ key, fetcher }) => {
  fetchCached(key, fetcher, { freshFor: JUST_NOW }).catch(() => {});
};

// Called when a debate is pressed, which is usually 100 ms before its page opens.
export const prefetchDebate = (id) => {
  prefetch(debateQuery(id));
  prefetch(debateArgumentsQuery(id));
};
