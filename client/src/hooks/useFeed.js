import { useState, useCallback, useEffect, useRef } from 'react';
import { talkService } from '@/services/talkService';
import { fetchCached, readCache, writeCache } from '@/lib/cache';
import { JUST_NOW } from '@/lib/queries';

// Cursor-paginated talk feed. Filters (author, hashtag) are fixed per hook
// instance; refresh() reloads from the top. The first page is remembered, so a
// feed that was seen before is drawn at once and updated behind the scenes.
export const useFeed = ({ author, hashtag, limit = 10 } = {}) => {
  const cacheKey = `feed:${author || ''}:${hashtag || ''}:${limit}`;
  const [cached] = useState(() => readCache(cacheKey));
  const [talks, setTalks] = useState(cached?.talks || []);
  const [isLoading, setIsLoading] = useState(false);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? true);
  const [error, setError] = useState(null);
  const [hasLoaded, setHasLoaded] = useState(Boolean(cached));

  const cursorRef = useRef(null);
  const inFlightRef = useRef(false);
  const hasMoreRef = useRef(true);
  const requestIdRef = useRef(0);

  const fetchTalks = useCallback(async ({ refresh = false } = {}) => {
    if (inFlightRef.current && !refresh) return;
    if (!refresh && !hasMoreRef.current) return;

    const requestId = ++requestIdRef.current;
    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);
    if (refresh) cursorRef.current = null;

    try {
      const request = () => talkService.getTalks({ cursor: cursorRef.current, limit, author, hashtag }).then((res) => res.data);
      const data = refresh ? await fetchCached(cacheKey, request, { freshFor: JUST_NOW }) : await request();
      if (requestId !== requestIdRef.current) return; // a newer request superseded this one
      const { talks: page, nextCursor, hasMore: more } = data;
      setTalks((prev) => {
        if (refresh) return page;
        const seen = new Set(prev.map((t) => t._id));
        return [...prev, ...page.filter((t) => !seen.has(t._id))];
      });
      cursorRef.current = nextCursor;
      hasMoreRef.current = more;
      setHasMore(more);
    } catch (err) {
      if (requestId === requestIdRef.current) setError(err.message);
    } finally {
      if (requestId === requestIdRef.current) {
        inFlightRef.current = false;
        setIsLoading(false);
        setHasLoaded(true);
      }
    }
  }, [author, hashtag, limit, cacheKey]);

  // Reactions, edits and new talks belong in the remembered page as well.
  const loadedTalks = useRef(talks);
  useEffect(() => {
    if (loadedTalks.current === talks || !hasLoaded) return;
    loadedTalks.current = talks;
    const settled = talks.filter((t) => !t.isOptimistic);
    const page = settled.slice(0, limit);
    writeCache(cacheKey, { talks: page, nextCursor: page.at(-1)?._id || null, hasMore: hasMoreRef.current || settled.length > page.length });
  }, [talks, hasLoaded, limit, cacheKey]);

  const prependTalk = useCallback((talk) => {
    setTalks((prev) => (prev.some((t) => t._id === talk._id) ? prev : [talk, ...prev]));
  }, []);

  const replaceTalk = useCallback((tempId, talk) => {
    setTalks((prev) => prev.map((t) => (t._id === tempId ? talk : t)));
  }, []);

  const removeTalk = useCallback((talkId) => {
    setTalks((prev) => prev.filter((t) => t._id !== talkId));
  }, []);

  const updateTalk = useCallback((talkId, updates) => {
    setTalks((prev) => prev.map((t) => (t._id === talkId ? { ...t, ...updates } : t)));
  }, []);

  return {
    talks,
    setTalks,
    isLoading,
    hasMore,
    hasLoaded,
    error,
    fetchTalks,
    prependTalk,
    replaceTalk,
    removeTalk,
    updateTalk,
  };
};
