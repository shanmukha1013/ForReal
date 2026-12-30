import React, { useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { Avatar, CountdownTimer, Mark, Skeleton, VoteBar } from '@/components/ui';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import useChatStore from '@/store/useChatStore';
import { displayName, plural } from '@/lib/format';
import { HOUSE_RULES, MARKS } from '@/lib/marks';
import { contactsQuery, debateListQuery, prefetchDebate } from '@/lib/queries';

const Block = ({ title, link, children }) => (
  <section className="card p-4">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-[1.125rem]">{title}</h2>
      {link}
    </div>
    {children}
  </section>
);

const OpenDebates = () => {
  const { data, status } = useCachedQuery(debateListQuery(), { freshFor: 60000 });
  const debates = (data?.debates || []).slice(0, 3);
  if (status === 'loading') {
    return <Block title="Open right now"><div className="mt-3 space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div></Block>;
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
              className="-mx-2.5 block rounded-control px-2.5 py-2 transition-colors hover:bg-tint"
            >
              <span className="block text-pretty font-semibold leading-snug text-primary">{d.title}</span>
              <span className="mt-2 block"><VoteBar options={d.options} totalVotes={d.stats?.totalVotes || 0} /></span>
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
  const people = [...(data?.known || []), ...(data?.others || [])].slice(0, 4);
  if (status === 'loading') {
    return <Block title="People to talk to"><div className="mt-3 space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div></Block>;
  }
  if (!people.length) return null;
  return (
    <Block title="People to talk to">
      <ul className="mt-1">
        {people.map((person) => (
          <li key={person._id} className="flex items-center gap-2">
            <Link to={`/profile/${person.username}`} className="-ml-2.5 flex min-w-0 flex-1 items-center gap-3 rounded-control px-2.5 py-2 transition-colors hover:bg-tint">
              <Avatar src={person.profile?.avatar} username={person.username} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-bold leading-tight">{displayName(person)}</span>
                <span className="block truncate leading-tight text-muted">{presence[person._id]?.isOnline ? 'online' : `@${person.username}`}</span>
              </span>
            </Link>
            <button type="button" onClick={() => navigate(`/messages?user=${person._id}`)} className="icon-button -mr-2.5" aria-label={`Message ${displayName(person)}`} title="Message">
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

export const RightRail = () => {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  const railRef = useMeasuredHeight();
  return (
    <section ref={railRef} className="page-aside hidden min-w-0 space-y-(--page-gap) self-start xl:block" aria-label="More on ForReal">
      {pathname !== '/debates' && <OpenDebates />}
      <People />
      <Block title="What the marks mean">
        <dl className="mt-2.5 space-y-2.5">
          {MARKS.map(({ id, tone, label, text }) => (
            <div key={id}>
              <dt><Mark tone={tone}>{label}</Mark></dt>
              <dd className="mt-1 text-sm leading-snug text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Block>
      <Block title="House rules">
        <ul className="mt-2 space-y-1.5 text-sm leading-snug text-muted">
          {HOUSE_RULES.map(({ rule, detail }) => (
            <li key={rule}><strong className="font-semibold text-text">{rule}</strong> {detail}</li>
          ))}
        </ul>
        <p className="mt-3 flex gap-4 text-sm">
          {!reducedMotion && <Link to="/welcome?replay=1" className="link">Watch the intro</Link>}
          <a href="https://github.com/shanmukha1013/ForReal" target="_blank" rel="noopener noreferrer" className="link">Source code</a>
        </p>
      </Block>
    </section>
  );
};
