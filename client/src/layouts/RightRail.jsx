import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { Avatar, CountdownTimer, Mark, SearchField, Skeleton, VoteBar } from '@/components/ui';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import useChatStore from '@/store/useChatStore';
import { displayName, plural } from '@/lib/format';
import { HOUSE_RULES, MARKS } from '@/lib/marks';
import { contactsQuery, debateListQuery, prefetchDebate } from '@/lib/queries';
import { searchScope, searchUrl } from '@/lib/searchScope';

export const Block = ({ title, link, children }) => (
  <section className="card overflow-hidden py-3">
    <div className="flex items-baseline justify-between gap-3 px-4">
      <h2 className="text-lg">{title}</h2>
      {link}
    </div>
    {children}
  </section>
);

const isTyping = (el) => el?.matches?.('input, textarea, select, [contenteditable="true"]');

// Always at hand beside the page. "/" jumps to it, results open on Explore, or
// in the Complaint Box from there.
const Search = ({ location, scope, initial }) => {
  const [query, setQuery] = useState(initial);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (!inputRef.current?.offsetParent) return; // hidden at this width
      if (document.querySelector('[aria-modal="true"]')) return; // a dialog has the page
      e.preventDefault();
      inputRef.current.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (q || initial) navigate(searchUrl(location, q));
  };
  const clear = () => {
    setQuery('');
    if (initial) navigate(searchUrl(location, ''));
  };

  return (
    <form role="search" onSubmit={submit} className="sticky top-0 z-10 flex h-(--shell-bar) items-center bg-background">
      <SearchField ref={inputRef} value={query} onChange={setQuery} onClear={clear} label={scope.label} placeholder={scope.label} aria-keyshortcuts="/" />
    </form>
  );
};

// Starts again with what is being searched for when that changes.
const RailSearch = () => {
  const location = useLocation();
  const scope = searchScope(location.pathname);
  const shown = (location.pathname === '/complaints' && new URLSearchParams(location.search).get('q')) || '';
  return <Search key={`${scope.path}:${shown}`} location={location} scope={scope} initial={shown} />;
};

const OpenDebates = () => {
  const { data, status } = useCachedQuery(debateListQuery(), { freshFor: 60000 });
  const debates = (data?.debates || []).slice(0, 3);
  if (status === 'loading') {
    return <Block title="Open right now"><div className="mt-3 space-y-3 px-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div></Block>;
  }
  if (!debates.length) return null;
  return (
    <Block title="Open right now" link={<Link to="/debates" className="link text-sm">All debates</Link>}>
      <ul className="mt-1">
        {debates.map((d) => (
          <li key={d._id}>
            <Link
              to={`/debates/${d._id}`}
              onPointerDown={() => prefetchDebate(d._id)}
              className="row-link block px-4 py-2.5 focus-visible:-outline-offset-2"
            >
              <span className="line-clamp-2 font-semibold leading-snug">{d.title}</span>
              <span className="mt-2 block"><VoteBar options={d.options} totalVotes={d.stats?.totalVotes || 0} className="h-1.5" /></span>
              <span className="mt-1.5 flex justify-between gap-3 text-sm text-muted">
                <span>{plural(d.stats?.totalVotes || 0, 'vote')}</span>
                <CountdownTimer targetDate={d.lifecycle?.endsAt} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Block>
  );
};

const People = () => {
  const { data, status } = useCachedQuery(contactsQuery(), { freshFor: 60000 });
  const presence = useChatStore((s) => s.presence);
  const navigate = useNavigate();
  const people = [...(data?.known || []), ...(data?.others || [])].slice(0, 3);
  if (status === 'loading') {
    return <Block title="People to talk to"><div className="mt-3 space-y-3 px-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div></Block>;
  }
  if (!people.length) return null;
  return (
    <Block title="People to talk to">
      <ul className="mt-1">
        {people.map((person) => (
          <li key={person._id} className="row-link flex items-center pr-2">
            <Link to={`/profile/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 focus-visible:-outline-offset-2">
              <Avatar src={person.profile?.avatar} username={person.username} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-bold leading-tight">{displayName(person)}</span>
                <span className="block truncate text-sm leading-tight text-muted">{presence[person._id]?.isOnline ? 'online' : `@${person.username}`}</span>
              </span>
            </Link>
            <button type="button" onClick={() => navigate(`/messages?user=${person._id}`)} className="icon-button" aria-label={`Message ${displayName(person)}`} title="Message">
              <MessageCircle size={20} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
};

// .page-aside needs the column's height to know which edge it rests against.
const useMeasuredHeight = () => {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const update = () => el.style.setProperty('--aside-height', `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
};

// `children` are a page's own blocks. They take the place of the usual ones.
export const RightRail = ({ hasSearch = true, children }) => {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  const railRef = useMeasuredHeight();
  return (
    <section ref={railRef} className="page-aside hidden min-w-0 self-start lg:block" aria-label="More on ForReal">
      {hasSearch && <RailSearch />}
      <div className={`space-y-4 ${hasSearch ? 'pt-1' : 'pt-3'}`}>
        {children || (
          <>
            {!['/debates', '/explore'].includes(pathname) && <OpenDebates />}
            <People />
            <Block title="What the marks mean">
              <dl className="mt-2.5 space-y-3 px-4 pb-1">
                {MARKS.map(({ id, tone, label, text }) => (
                  <div key={id}>
                    <dt><Mark tone={tone}>{label}</Mark></dt>
                    <dd className="mt-1 text-sm text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </Block>
          </>
        )}
        <footer className="px-4 pb-2 text-sm text-muted">
          <h2 className="sr-only">House rules</h2>
          <ul className="space-y-1">
            {HOUSE_RULES.map(({ rule, detail }) => (
              <li key={rule}><strong className="font-semibold text-text">{rule}</strong> {detail}</li>
            ))}
          </ul>
          <p className="mt-3 flex gap-4">
            {!reducedMotion && <Link to="/welcome?replay=1" className="rounded-chip hover:underline">Watch the intro</Link>}
            <a href="https://github.com/shanmukha1013/ForReal" target="_blank" rel="noopener noreferrer" className="rounded-chip hover:underline">Source code</a>
          </p>
        </footer>
      </div>
    </section>
  );
};
