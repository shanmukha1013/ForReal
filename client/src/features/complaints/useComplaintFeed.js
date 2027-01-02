import { useCallback, useState } from 'react';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { complaintListQuery } from '@/lib/queries';
import { patchEverywhere, patchList } from './complaintCache';

const without = (complaints, id) => complaints.filter((c) => c._id !== id);

// A list of complaints that grows as it is read. The first page is remembered,
// so a list that was seen before is there at once.
export const useComplaintFeed = (filters) => {
  const query = complaintListQuery(filters);
  const { key } = query;
  const first = useCachedQuery(query);
  const { data, setData, retry } = first;
  const [rest, setRest] = useState({ key, complaints: [], cursor: undefined, status: 'ready' });
  const more = rest.key === key ? rest : { key, complaints: [], cursor: undefined, status: 'ready' };

  const firstPage = data?.complaints || [];
  const complaints = [...firstPage, ...more.complaints.filter((c) => !firstPage.some((f) => f._id === c._id))];
  const nextCursor = more.cursor === undefined ? data?.nextCursor || null : more.cursor;

  const loadMore = async () => {
    if (!nextCursor || more.status === 'loading') return;
    setRest({ ...more, status: 'loading' });
    try {
      const page = await query.fetcher(nextCursor);
      setRest((r) => (r.key === key ? { key, complaints: [...r.complaints, ...page.complaints], cursor: page.nextCursor, status: 'ready' } : r));
    } catch {
      setRest((r) => (r.key === key ? { ...r, status: 'error' } : r));
    }
  };

  const patch = useCallback((id, updates) => {
    patchEverywhere(id, updates);
    setData((d) => patchList(d, id, updates));
    setRest((r) => patchList(r, id, updates));
  }, [setData]);

  const add = useCallback((complaint) => {
    setData((d) => d && { ...d, complaints: [complaint, ...without(d.complaints, complaint._id)], total: (d.total || 0) + 1 });
  }, [setData]);

  const remove = useCallback((id) => {
    setData((d) => d && { ...d, complaints: without(d.complaints, id), total: Math.max(0, (d.total || 1) - 1) });
    setRest((r) => ({ ...r, complaints: without(r.complaints, id) }));
  }, [setData]);

  return {
    complaints,
    total: data?.total || 0,
    status: first.status,
    error: first.error,
    retry,
    hasMore: Boolean(nextCursor),
    moreStatus: more.status,
    loadMore,
    patch,
    add,
    remove,
  };
};
