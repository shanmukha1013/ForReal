import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MoreHorizontal, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { debateService } from '@/services/debateService';
import { useSocket, useSocketEvent, usePageTitle } from '@/hooks';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  ArgumentSkeletons, Avatar, Button, CopyButton, CountdownTimer, EmptyState, ErrorState, Handoff, Mark, Menu, Skeleton, StatusBadge, Tabs,
} from '@/components/ui';
import { Page } from '@/layouts/Page';
import { RichText } from '@/components/feed/TalkContent';
import { VotePanel } from '@/features/debates/VotePanel';
import { VerdictPanel } from '@/features/debates/VerdictPanel';
import { ArgumentCard } from '@/features/debates/ArgumentCard';
import { ArgumentColumns } from '@/features/debates/ArgumentColumns';
import { ArgumentComposer } from '@/features/debates/ArgumentComposer';
import { strongestPerSide } from '@/lib/arguments';
import { displayName, percent, plural, sameId, timeAgo } from '@/lib/format';
import { dropCache, fetchCached, readCache, writeCache } from '@/lib/cache';
import { JUST_NOW, debateArgumentsQuery, debateQuery } from '@/lib/queries';

// Keeps the aggregated argument counts ("pulse") in step with arguments added or removed
// on this page, without refetching the debate.
const adjustPulse = (pulse, comment, delta) => {
  if (!pulse || !comment) return pulse;
  const key = comment.optionId ? String(comment.optionId) : 'null';
  const evidence = comment.references?.length ? delta : 0;
  const sides = [...pulse.sides];
  const index = sides.findIndex((s) => String(s.optionId ?? null) === key);
  const base = index >= 0 ? sides[index] : { optionId: comment.optionId || null, arguments: 0, withEvidence: 0, endorsements: 0 };
  const next = {
    ...base,
    arguments: Math.max(0, base.arguments + delta),
    withEvidence: Math.max(0, base.withEvidence + evidence),
    endorsements: delta < 0 ? Math.max(0, base.endorsements - (comment.reactionsCount?.like || 0)) : base.endorsements,
  };
  if (index >= 0) sides[index] = next;
  else sides.push(next);
  return {
    ...pulse,
    sides,
    totalArguments: Math.max(0, pulse.totalArguments + delta),
    evidenceBacked: Math.max(0, pulse.evidenceBacked + evidence),
  };
};

const DebateSkeleton = () => (
  <div>
    <div className="flex gap-3"><Skeleton className="h-6 w-14" /><Skeleton className="h-6 w-24" /></div>
    <Skeleton className="mt-4 h-10 w-4/5 sm:h-12" />
    <Skeleton className="mt-5 h-4 w-3/5" />
    <Skeleton className="mt-2.5 h-4 w-1/2" />
    <Skeleton className="mt-6 h-8 w-64" />
    <Skeleton className="mt-10 h-7 w-52" />
    <Skeleton className="mt-3 h-60 w-full !rounded-card" />
    <Skeleton className="mt-3 h-3 w-full !rounded-full" />
  </div>
);

export default function DebateView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [debate, setDebate] = useState(() => readCache(debateQuery(id).key) || null);
  const [loadError, setLoadError] = useState(null);
  const [remembered] = useState(() => readCache(debateArgumentsQuery(id).key));
  const [args, setArgs] = useState(remembered?.comments || []);
  const [argsState, setArgsState] = useState({ status: remembered ? 'ready' : 'loading', page: 1, pages: remembered?.pages || 1, total: remembered?.total || 0 });
  const [filter, setFilter] = useState({ side: 'all', sort: 'newest' });
  const [typingUser, setTypingUser] = useState(null);
  const [liveReplies, setLiveReplies] = useState({});
  const typingTimeout = useRef(null);
  const composerRef = useRef(null);
  const socket = useSocket();
  const hasRoomForColumns = useMediaQuery('(min-width: 1024px)');

  usePageTitle(debate?.title || 'Debate');

  const patchDebate = useCallback((updates) => setDebate((d) => (d ? { ...d, ...updates } : d)), []);

  const loadDebate = useCallback(async () => {
    setLoadError(null);
    try {
      const { key, fetcher } = debateQuery(id);
      setDebate(await fetchCached(key, fetcher, { freshFor: JUST_NOW }));
    } catch (error) {
      // With a remembered debate on screen, only "it no longer exists" matters.
      if (error.status === 404 || !readCache(debateQuery(id).key)) setLoadError(error);
    }
  }, [id]);

  const loadArguments = useCallback(async (page = 1) => {
    const isDefaultView = page === 1 && filter.sort === 'newest' && filter.side === 'all';
    const { key, fetcher } = debateArgumentsQuery(id);
    const seen = isDefaultView ? readCache(key) : null;
    if (seen) setArgs(seen.comments);
    setArgsState((s) => ({ ...s, status: seen ? 'ready' : page === 1 ? 'loading' : 'more' }));
    try {
      const data = isDefaultView ? await fetchCached(key, fetcher, { freshFor: JUST_NOW }) : (await debateService.listArguments(id, {
        page,
        limit: 20,
        sort: filter.sort,
        side: filter.side === 'all' ? undefined : filter.side,
      })).data;
      setArgs((prev) => (page === 1 ? data.comments : [...prev, ...data.comments.filter((c) => !prev.some((p) => p._id === c._id))]));
      setArgsState({ status: 'ready', page, pages: data.pages, total: data.total });
    } catch (error) {
      setArgsState((s) => ({ ...s, status: seen ? 'ready' : 'error', error: error.message }));
    }
  }, [id, filter]);

  useEffect(() => {
    setDebate((d) => (d?._id === id ? d : readCache(debateQuery(id).key) || null));
    loadDebate();
  }, [id, loadDebate]);

  // Votes and new arguments belong in the remembered copy as well.
  const loadedDebate = useRef(debate);
  useEffect(() => {
    if (!debate || debate._id !== id || loadedDebate.current === debate) return;
    loadedDebate.current = debate;
    writeCache(debateQuery(id).key, debate);
  }, [debate, id]);

  useEffect(() => {
    loadArguments(1);
  }, [loadArguments]);

  // Real-time room membership (re-joined after reconnects).
  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_debate', id);
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('leave_debate', id);
    };
  }, [id, socket]);

  useEffect(() => () => clearTimeout(typingTimeout.current), []);

  const matchesFilter = (comment) =>
    filter.side === 'all' || (filter.side === 'neutral' ? !comment.optionId : String(comment.optionId) === filter.side);

  useSocketEvent('debate_updated', (update) => {
    if (String(update._id) !== id) return;
    // Merge only the live fields; keep the populated creator and our own vote.
    setDebate((d) => (d ? { ...d, ...update, creator: d.creator, userVote: d.userVote, pulse: d.pulse } : d));
  });

  useSocketEvent('new_comment', (comment) => {
    if (String(comment.debate) !== id || sameId(comment.author?._id, user?._id)) return;
    if (filter.sort === 'newest' && matchesFilter(comment)) {
      setArgs((prev) => (prev.some((c) => c._id === comment._id) ? prev : [comment, ...prev]));
    }
    setDebate((d) => (d ? {
      ...d,
      stats: { ...d.stats, totalComments: (d.stats?.totalComments || 0) + 1 },
      pulse: adjustPulse(d.pulse, comment, 1),
    } : d));
  });

  useSocketEvent('new_reply', ({ parentId, reply }) => {
    if (String(reply.debate) !== id || sameId(reply.author?._id, user?._id)) return;
    setArgs((prev) => prev.map((c) => (String(c._id) === String(parentId) ? { ...c, repliesCount: (c.repliesCount || 0) + 1 } : c)));
    setLiveReplies((prev) => ({ ...prev, [parentId]: [...(prev[parentId] || []), reply] }));
    setDebate((d) => (d ? {
      ...d,
      stats: { ...d.stats, totalComments: (d.stats?.totalComments || 0) + 1 },
      pulse: d.pulse ? { ...d.pulse, replies: d.pulse.replies + 1 } : d.pulse,
    } : d));
  });

  useSocketEvent('debate_typing', ({ username }) => {
    if (!username || username === user?.username) return;
    setTypingUser(username);
    clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => setTypingUser(null), 4000);
  });

  useSocketEvent('debate_stop_typing', () => setTypingUser(null));

  const handlePosted = (comment) => {
    if (matchesFilter(comment)) setArgs((prev) => [comment, ...prev.filter((c) => c._id !== comment._id)]);
    setDebate((d) => {
      if (!d) return d;
      const newcomer = !d.userVote && !args.some((a) => sameId(a.author?._id, user?._id));
      return {
        ...d,
        stats: {
          ...d.stats,
          totalComments: (d.stats?.totalComments || 0) + 1,
          participantCount: (d.stats?.participantCount || 0) + (newcomer ? 1 : 0),
        },
        pulse: adjustPulse(d.pulse, comment, 1),
      };
    });
    setArgsState((s) => ({ ...s, total: s.total + 1 }));
  };

  const argsRef = useRef(args);
  argsRef.current = args;

  const patchArgument = useCallback((commentId, updates, meta) => {
    const before = argsRef.current.find((c) => c._id === commentId);
    setArgs((prev) => prev.map((c) => (c._id === commentId ? { ...c, ...updates } : c)));

    const endorseDelta = updates.reactionsCount && before
      ? (updates.reactionsCount.like || 0) - (before.reactionsCount?.like || 0)
      : 0;
    if (!meta?.commentsDelta && !endorseDelta) return;

    setDebate((d) => {
      if (!d) return d;
      let { pulse } = d;
      if (pulse && meta?.commentsDelta) pulse = { ...pulse, replies: Math.max(0, pulse.replies + meta.commentsDelta) };
      if (pulse && endorseDelta) {
        const key = before.optionId ? String(before.optionId) : 'null';
        pulse = {
          ...pulse,
          sides: pulse.sides.map((s) => (String(s.optionId ?? null) === key ? { ...s, endorsements: Math.max(0, s.endorsements + endorseDelta) } : s)),
        };
      }
      return {
        ...d,
        pulse,
        stats: meta?.commentsDelta
          ? { ...d.stats, totalComments: Math.max(0, (d.stats?.totalComments || 0) + meta.commentsDelta) }
          : d.stats,
      };
    });
  }, []);

  const handleDeleted = useCallback((commentId, removed = 1) => {
    const removedComment = argsRef.current.find((c) => c._id === commentId);
    setArgs((prev) => prev.filter((c) => c._id !== commentId));
    setArgsState((s) => ({ ...s, total: Math.max(0, s.total - 1) }));
    setDebate((d) => {
      if (!d) return d;
      const pulse = adjustPulse(d.pulse, removedComment, -1);
      return {
        ...d,
        stats: { ...d.stats, totalComments: Math.max(0, (d.stats?.totalComments || 0) - removed) },
        pulse: pulse ? { ...pulse, replies: Math.max(0, pulse.replies - (removed - 1)) } : pulse,
      };
    });
  }, []);

  const deleteDebate = async () => {
    const ok = await confirmAction({
      title: 'Delete this debate?',
      message: 'The debate, every argument and every vote will be removed for good.',
      confirmLabel: 'Delete debate',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await debateService.remove(id);
      ['debates', debateQuery(id).key, debateArgumentsQuery(id).key].forEach(dropCache);
      toast.success('Debate deleted.');
      navigate('/debates', { replace: true });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const isComplete = argsState.status === 'ready' && argsState.page >= argsState.pages;
  const strongest = useMemo(
    () => strongestPerSide(args, { sort: filter.sort, isComplete }),
    [args, filter.sort, isComplete]
  );

  const isCreator = sameId(user?._id, debate?.creator?._id);
  const inFrame = (content, actions) => (
    <Page
      title="Debate"
      aside={false}
      leading={(
        <Link to="/debates" className="icon-button -ml-2" aria-label="All debates" title="All debates">
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
      )}
      actions={actions}
    >
      <div className="px-(--page-pad) py-5">{content}</div>
    </Page>
  );

  if (loadError) {
    const isGone = loadError.status === 404;
    return inFrame(
      <ErrorState
        title={isGone ? 'This debate doesn’t exist' : 'This debate didn’t load'}
        message={isGone ? 'Its creator may have deleted it.' : loadError.message}
        onRetry={isGone ? undefined : loadDebate}
      />
    );
  }

  const renderDebate = () => {
    const isOpen = debate.status === 'live' || debate.status === 'ending_soon';
    const isPair = debate.options.length === 2;
    const showColumns = isPair && hasRoomForColumns && filter.side === 'all';
    const { pulse } = debate;
    const sideTabs = [
      { value: 'all', label: isPair ? 'Both sides' : 'All sides' },
      ...debate.options.map((opt) => ({ value: String(opt._id), label: opt.label })),
      { value: 'neutral', label: 'No side' },
    ];

    const renderArgument = (comment, props) => (
      <ArgumentCard
        key={comment._id}
        comment={comment}
        debate={debate}
        onPatch={patchArgument}
        onDeleted={handleDeleted}
        liveReplies={liveReplies[comment._id]}
        isStrongest={strongest.has(comment._id)}
        {...props}
      />
    );

    return (
      <div>
        <header>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-medium text-muted">
            <StatusBadge status={debate.status} />
            {isOpen ? (
              <CountdownTimer targetDate={debate.lifecycle?.endsAt} />
            ) : (
              <span>Closed {timeAgo(debate.lifecycle?.finishedAt || debate.lifecycle?.endsAt)}</span>
            )}
            <Link to={`/debates?category=${encodeURIComponent(debate.category)}`} className="rounded-chip hover:underline">{debate.category}</Link>
            {debate.settings?.evidenceRequired && <Mark tone="ivory">Source required</Mark>}
          </div>
          <h2 className="mt-2.5 max-w-[32ch] text-[1.6rem] leading-[1.15] tracking-[-0.025em] sm:text-[2rem]">{debate.title}</h2>
          <RichText text={debate.description} className="mt-2 max-w-[72ch] text-pretty" />

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            <Link to={`/profile/${debate.creator?.username}`} className="flex items-center gap-2.5 rounded-chip hover:underline">
              <Avatar src={debate.creator?.profile?.avatar} username={debate.creator?.username} size="sm" />
              <span><span className="font-semibold text-text">{displayName(debate.creator)}</span> opened this {timeAgo(debate.createdAt)}</span>
            </Link>
            <span>{plural(debate.stats?.participantCount || 0, 'participant')}</span>
            {pulse && (
              <span>
                {plural(pulse.totalArguments, 'argument')}
                {pulse.totalArguments > 0 && `, ${percent(pulse.evidenceBacked, pulse.totalArguments)}% with a source`}
              </span>
            )}
            {pulse?.replies > 0 && <span>{plural(pulse.replies, 'reply', 'replies')}</span>}
          </div>
        </header>

        <div className="mt-6 space-y-6">
          <VerdictPanel debate={debate} />
          <VotePanel debate={debate} onUpdate={patchDebate} />
        </div>

        <section aria-labelledby="floor-heading" className="mt-8">
          <h2 id="floor-heading" className="mb-3 text-xl">Arguments</h2>

          {isOpen ? (
            <ArgumentComposer ref={composerRef} debate={debate} onPosted={handlePosted} />
          ) : (
            <p className="text-muted">This debate has closed. The arguments stay here to read, but nobody can add to them.</p>
          )}

          <div className="tab-strip -mx-(--page-pad) mb-5 mt-2 flex-wrap">
            <Tabs label="Show arguments from" tabs={sideTabs} value={filter.side} onChange={(side) => setFilter((f) => ({ ...f, side }))} />
            <Tabs
              label="Sort arguments"
              tabs={[{ value: 'newest', label: 'Newest' }, { value: 'top', label: 'Strongest' }]}
              value={filter.sort}
              onChange={(sort) => setFilter((f) => ({ ...f, sort }))}
            />
          </div>

          <p className={`text-sm text-muted ${typingUser ? 'mb-4 animate-fade' : ''}`} role="status">
            {typingUser && `@${typingUser} is writing an argument`}
          </p>

          <Handoff
            isLoading={argsState.status === 'loading'}
            label="Loading arguments"
            skeleton={<ArgumentSkeletons count={2} columns={showColumns} />}
          >
            {argsState.status === 'error' && args.length === 0 ? (
              <ErrorState title="The arguments didn’t load" message={argsState.error} onRetry={() => loadArguments(1)} />
            ) : args.length === 0 && !showColumns ? (
              <EmptyState title={filter.side === 'all' ? 'No arguments yet' : filter.side === 'neutral' ? 'Every argument here takes a side' : 'Nobody has argued this side yet'}>
                {isOpen ? 'Make the first one. Say what you think, then why.' : 'The debate closed without one.'}
              </EmptyState>
            ) : (
              <>
                {showColumns ? (
                  <ArgumentColumns
                    debate={debate}
                    args={args}
                    isOpen={isOpen}
                    onArgue={(optionId) => composerRef.current?.argueFor(optionId)}
                    renderArgument={renderArgument}
                  />
                ) : (
                  <div className="mx-auto max-w-[45rem] space-y-4">{args.map((comment) => renderArgument(comment))}</div>
                )}
                {argsState.page < argsState.pages && (
                  <div className="mt-6 flex justify-center">
                    <Button variant="secondary" onClick={() => loadArguments(argsState.page + 1)} isLoading={argsState.status === 'more'} loadingLabel="Loading">
                      Load more arguments
                    </Button>
                  </div>
                )}
              </>
            )}
          </Handoff>
        </section>
      </div>
    );
  };

  return inFrame(
    <Handoff isLoading={!debate} label="Loading debate" skeleton={<DebateSkeleton />}>
      {debate && renderDebate()}
    </Handoff>,
    debate && (
      <>
        <CopyButton text={`${window.location.origin}/debates/${debate._id}`} />
        {isCreator && (
          <Menu items={[{ label: 'Delete debate', icon: Trash2, onSelect: deleteDebate }]} label="Debate options">
            <MoreHorizontal size={20} aria-hidden="true" />
          </Menu>
        )}
      </>
    )
  );
}
