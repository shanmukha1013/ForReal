import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import apiClient from '@/services/api';
import { DebateCard } from '@/features/debates/DebateCard';
import { Avatar, DebateCardSkeletons, EmptyState, ErrorState, Handoff, SearchField } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { usePageTitle } from '@/hooks';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { debateListQuery } from '@/lib/queries';
import { CATEGORIES } from '@/lib/constants';
import { displayName, plural, timeAgo } from '@/lib/format';

const Section = ({ title, aside, children }) => (
  <section>
    <div className="block-title flex items-baseline justify-between gap-3">
      <h2 className="text-xl">{title}</h2>
      {aside}
    </div>
    {children}
  </section>
);

const SearchResults = ({ query }) => {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, status: 'loading' }));
    // Debounce typing; abort superseded requests.
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get('/search', { params: { q: query }, signal: controller.signal });
        setState({ status: 'ready', data: res.data, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: 'error', data: null, error: error.message });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const { users = [], debates = [], talks = [] } = state.data || {};
  const isEmpty = !users.length && !debates.length && !talks.length;

  return (
    <Handoff isLoading={state.status === 'loading' && !state.data} label="Searching" skeleton={<DebateCardSkeletons count={2} />}>
      {state.status === 'error' ? (
        <ErrorState title="The search didn’t work" message={state.error} />
      ) : isEmpty ? (
        <EmptyState title={`Nothing matches “${query}”`}>
          Try a broader word, or check the spelling.
        </EmptyState>
      ) : (
        <div className={`transition-opacity ${state.status === 'loading' ? 'opacity-60' : ''}`}>
          {debates.length > 0 && (
            <Section title="Debates" aside={<span className="tabular text-sm text-muted">{debates.length}</span>}>
              <div className="rows">{debates.map((d) => <DebateCard heading="h3" key={d._id} debate={d} />)}</div>
            </Section>
          )}
          {users.length > 0 && (
            <Section title="People" aside={<span className="tabular text-sm text-muted">{users.length}</span>}>
              <ul className="rows">
                {users.map((u) => (
                  <li key={u._id}>
                    <Link to={`/profile/${u.username}`} className="row row-link flex items-center gap-3 focus-visible:-outline-offset-2">
                      <Avatar src={u.profile?.avatar} username={u.username} size="md" />
                      <span className="min-w-0">
                        <span className="block truncate font-bold leading-snug">{displayName(u)}</span>
                        <span className="block truncate text-sm text-muted">@{u.username} · {plural(u.followerCount, 'follower')}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {talks.length > 0 && (
            <Section title="Talks" aside={<span className="tabular text-sm text-muted">{talks.length}</span>}>
              <ul className="rows">
                {talks.map((t) => (
                  <li key={t._id}>
                    <Link to={`/talks/${t._id}`} className="row row-link flex gap-3 focus-visible:-outline-offset-2">
                      <Avatar src={t.author?.profile?.avatar} username={t.author?.username} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-1.5 leading-snug text-muted">
                          <span className="truncate font-bold text-text">{displayName(t.author)}</span>
                          <span className="truncate">@{t.author?.username}</span>
                          <span className="shrink-0">· {timeAgo(t.createdAt)}</span>
                        </span>
                        <span className="line-clamp-3">{t.content}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
    </Handoff>
  );
};

const Discover = () => {
  const open = useCachedQuery(debateListQuery());
  const finished = useCachedQuery(debateListQuery({ sort: 'finished', limit: 5 }));
  const trending = (open.data?.debates || []).slice(0, 4);
  const closed = finished.data?.debates || [];

  return (
    <div>
      <Section title="Trending now" aside={<Link to="/debates" className="link text-sm">All debates</Link>}>
        <Handoff isLoading={open.status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={2} />}>
          {open.status === 'error' ? (
            <ErrorState title="The debates didn’t load" message={open.error?.message} onRetry={open.retry} />
          ) : trending.length ? (
            <div className="rows">{trending.map((d) => <DebateCard heading="h3" key={d._id} debate={d} />)}</div>
          ) : (
            <EmptyState title="Nothing is live right now">Open a debate and it will show up here.</EmptyState>
          )}
        </Handoff>
      </Section>

      {closed.length > 0 && (
        <Section title="Recently closed">
          <ul className="rows">
            {closed.map((d) => (
              <li key={d._id}>
                <Link to={`/debates/${d._id}`} className="row row-link focus-visible:-outline-offset-2">
                  <span className="block font-semibold text-primary">{d.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{d.finalVerdict?.communityVerdict || d.category}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

export default function Explore() {
  usePageTitle('Explore');
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get('q') || '';
  const [input, setInput] = useState(urlQuery);
  const inputRef = useRef(null);
  const pushedQuery = useRef(urlQuery);
  const urlTimer = useRef(null);
  const query = input.trim();
  const isSearching = query.length >= 1 && query !== '#';

  // The input is the source of truth while typing; the URL is updated after a
  // short pause. Router navigations commit asynchronously, so writing the URL
  // on every keystroke let stale values overwrite newer typing. The input is
  // only re-synced when the URL changes from outside (e.g. a hashtag link).
  useEffect(() => {
    if (urlQuery !== pushedQuery.current) {
      pushedQuery.current = urlQuery;
      setInput(urlQuery);
    }
  }, [urlQuery]);

  useEffect(() => () => clearTimeout(urlTimer.current), []);

  const update = (value, { immediate = false } = {}) => {
    setInput(value);
    clearTimeout(urlTimer.current);
    const write = () => {
      pushedQuery.current = value.trim() ? value : '';
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (value.trim()) next.set('q', value);
        else next.delete('q');
        return next;
      }, { replace: true });
    };
    if (immediate) write();
    else urlTimer.current = setTimeout(write, 400);
  };

  // "/" jumps to the field here, as it opens the search everywhere else.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input, textarea, select')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Page title="Explore" description="Find a question, a person or something someone said." hasOwnSearch>
      <form role="search" className="block-x !pb-3" onSubmit={(e) => { e.preventDefault(); update(input, { immediate: true }); inputRef.current?.blur(); }}>
        <SearchField
          id="explore-search"
          ref={inputRef}
          value={input}
          onChange={update}
          onClear={() => { update('', { immediate: true }); inputRef.current?.focus(); }}
          label="Search ForReal"
          placeholder="Debates, people, talks or #tags"
          aria-keyshortcuts="/"
        />
        {!isSearching && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Topics">
            {CATEGORIES.map((c) => (
              <li key={c}><Link to={`/debates?category=${encodeURIComponent(c)}`} className="chip">{c}</Link></li>
            ))}
          </ul>
        )}
      </form>

      {isSearching ? <SearchResults query={query} /> : <Discover />}
      <span className="sr-only" aria-live="polite">{query ? `Showing results for ${query}` : ''}</span>
    </Page>
  );
}
