import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import apiClient from '@/services/api';
import { debateService } from '@/services/debateService';
import { DebateCard } from '@/features/debates/DebateCard';
import { Avatar, DebateCardSkeletons, EmptyState, ErrorState, Handoff, PageHeader } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { CATEGORIES } from '@/lib/constants';
import { displayName, plural, timeAgo } from '@/lib/format';

const Section = ({ title, aside, children }) => (
  <section>
    <div className="mb-3.5 flex items-baseline justify-between gap-3">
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
        <div className={`space-y-10 transition-opacity ${state.status === 'loading' ? 'opacity-60' : ''}`}>
          {debates.length > 0 && (
            <Section title="Debates" aside={<span className="tabular text-sm text-muted">{debates.length}</span>}>
              <div className="space-y-4">{debates.map((d) => <DebateCard heading="h3" key={d._id} debate={d} />)}</div>
            </Section>
          )}
          {users.length > 0 && (
            <Section title="People" aside={<span className="tabular text-sm text-muted">{users.length}</span>}>
              <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {users.map((u) => (
                  <li key={u._id}>
                    <Link to={`/profile/${u.username}`} className="-mx-3 flex items-center gap-3 rounded-control px-3 py-2.5 transition-colors hover:bg-tint-strong">
                      <Avatar src={u.profile?.avatar} username={u.username} size="md" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold leading-tight">{displayName(u)}</span>
                        <span className="mt-0.5 block truncate text-sm text-muted">@{u.username}, {plural(u.followerCount, 'follower')}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {talks.length > 0 && (
            <Section title="Talks" aside={<span className="tabular text-sm text-muted">{talks.length}</span>}>
              <ul className="divide-y divide-line border-y border-line">
                {talks.map((t) => (
                  <li key={t._id}>
                    <Link to={`/talks/${t._id}`} className="group block py-4">
                      <span className="mb-1.5 flex items-center gap-2 text-sm text-muted">
                        <Avatar src={t.author?.profile?.avatar} username={t.author?.username} size="xs" />
                        <span className="font-semibold text-text">@{t.author?.username}</span> {timeAgo(t.createdAt)}
                      </span>
                      <span className="line-clamp-3 decoration-sage underline-offset-4 group-hover:underline">{t.content}</span>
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
  const [state, setState] = useState({ status: 'loading', trending: [], closed: [] });

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      debateService.list({ sort: 'trending', status: 'open', limit: 4 }),
      debateService.list({ status: 'finished', sort: 'newest', limit: 3 }),
    ])
      .then(([trending, closed]) => {
        if (!cancelled) setState({ status: 'ready', trending: trending.data.debates, closed: closed.data.debates });
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', error: error.message, trending: [], closed: [] });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-11">
      <Section title="Topics">
        <ul className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <li key={c}>
              <Link
                to={`/debates?category=${encodeURIComponent(c)}`}
                className="inline-flex h-10 items-center rounded-control border border-line-strong px-3.5 text-[15px] font-medium text-primary transition-colors hover:border-primary hover:bg-tint-strong active:scale-[0.98] pointer-coarse:h-11"
              >
                {c}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Trending now" aside={<Link to="/debates" className="link text-[15px]">All debates</Link>}>
        <Handoff isLoading={state.status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={2} />}>
          {state.status === 'error' ? (
            <ErrorState title="The debates didn’t load" message={state.error} />
          ) : state.trending.length ? (
            <div className="space-y-4">{state.trending.map((d) => <DebateCard heading="h3" key={d._id} debate={d} />)}</div>
          ) : (
            <EmptyState title="Nothing is live right now">Open a debate and it will show up here.</EmptyState>
          )}
        </Handoff>
      </Section>

      {state.closed.length > 0 && (
        <Section title="Recently closed">
          <ul className="divide-y divide-line border-y border-line">
            {state.closed.map((d) => (
              <li key={d._id}>
                <Link to={`/debates/${d._id}`} className="group block py-4">
                  <span className="block font-semibold text-primary decoration-sage decoration-2 underline-offset-4 group-hover:underline">{d.title}</span>
                  <span className="mt-1 block text-[15px] text-muted">{d.finalVerdict?.communityVerdict || d.category}</span>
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
    <div>
      <PageHeader title="Explore" description="Find a question, a person or something someone said." />

      <form role="search" className="relative mb-9" onSubmit={(e) => { e.preventDefault(); update(input, { immediate: true }); inputRef.current?.blur(); }}>
        <Search size={20} strokeWidth={2.25} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-primary" aria-hidden="true" />
        <label htmlFor="explore-search" className="sr-only">Search ForReal</label>
        <input
          id="explore-search"
          ref={inputRef}
          type="search"
          value={input}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && input) {
              e.preventDefault();
              update('', { immediate: true });
            }
          }}
          placeholder="Debates, people, talks or #tags"
          className="field h-14 !pl-12 !pr-14 text-[17px]"
          autoComplete="off"
          enterKeyHint="search"
          aria-keyshortcuts="/"
        />
        {input && (
          <button
            type="button"
            onClick={() => { update('', { immediate: true }); inputRef.current?.focus(); }}
            className="icon-button absolute right-2 top-1/2 !h-10 !w-10 -translate-y-1/2 active:!scale-100"
            aria-label="Clear search"
          >
            <X size={19} strokeWidth={2.25} />
          </button>
        )}
      </form>

      {query.length >= 1 && query !== '#' ? <SearchResults query={query} /> : <Discover />}
      <span className="sr-only" aria-live="polite">{query ? `Showing results for ${query}` : ''}</span>
    </div>
  );
}
