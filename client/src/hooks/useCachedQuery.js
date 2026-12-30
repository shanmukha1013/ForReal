import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchCached, readCache, writeCache } from '@/lib/cache';
import { JUST_NOW } from '@/lib/queries';

const initialState = (key) => {
  const data = readCache(key);
  return { key, data, error: null, status: data === undefined ? 'loading' : 'ready' };
};

/*
 * Shows what is remembered at once and replaces it when the server answers.
 *
 * status is 'loading' only when there is nothing at all to show, and 'error'
 * only when loading failed with nothing to show. `error` is also set when a
 * refresh behind existing data failed.
 */
export const useCachedQuery = ({ key, fetcher }, { enabled = true, freshFor = JUST_NOW } = {}) => {
  const [state, setState] = useState(() => initialState(key));
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  if (state.key !== key) setState(initialState(key));

  const load = useCallback(async (maxAge = freshFor) => {
    try {
      const data = await fetchCached(key, fetcherRef.current, { freshFor: maxAge });
      setState((s) => (s.key === key ? { key, data, error: null, status: 'ready' } : s));
    } catch (error) {
      setState((s) => {
        if (s.key !== key) return s;
        return { ...s, error, status: s.data === undefined ? 'error' : 'ready' };
      });
    }
  }, [key, freshFor]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const retry = useCallback(() => {
    setState((s) => (s.data === undefined ? { ...s, status: 'loading', error: null } : s));
    return load(0);
  }, [load]);

  // Changes made on the page itself, kept for the next visit too.
  const setData = useCallback((update) => {
    setState((s) => {
      if (s.key !== key) return s;
      const data = typeof update === 'function' ? update(s.data) : update;
      if (data !== undefined) writeCache(key, data);
      return { ...s, data, status: 'ready' };
    });
  }, [key]);

  return { data: state.data, status: state.status, error: state.error, retry, setData };
};
