import React from 'react';
import { Link } from 'react-router-dom';
import { Avatar, CountdownTimer, StatusBadge, VoteBar } from '@/components/ui';
import { compact, percent, displayName, timeAgo } from '@/lib/format';
import { sideTone } from '@/lib/sides';
import { prefetchDebate } from '@/lib/queries';

const count = (n, word) => (
  <span><span className="tabular font-semibold text-text">{compact(n)}</span> {n === 1 ? word : `${word}s`}</span>
);

// A debate in a list. It stands on the same two columns as a post: who opened
// it on the left, and everything about it on one edge to the right.
export const DebateCard = React.memo(({ debate, heading: Heading = 'h2' }) => {
  const total = debate.stats?.totalVotes || 0;
  const isOpen = debate.status === 'live' || debate.status === 'ending_soon';
  const options = debate.options || [];
  const isPair = options.length === 2;

  return (
    <article className="row post row-link group relative !pb-5">
      <Link to={`/profile/${debate.creator?.username}`} className="relative z-10 h-fit shrink-0 rounded-full" tabIndex={-1} aria-hidden="true">
        <Avatar src={debate.creator?.profile?.avatar} username={debate.creator?.username} size="lg" className="max-sm:!h-10 max-sm:!w-10" />
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-baseline gap-1.5 leading-snug">
            <Link to={`/profile/${debate.creator?.username}`} className="relative z-10 truncate rounded-chip font-bold hover:underline">{displayName(debate.creator)}</Link>
            <span className="shrink-0 text-muted"><span aria-hidden="true">· </span>{debate.category}</span>
          </p>
          <span className="flex shrink-0 items-center gap-2.5">
            {isOpen ? (
              <CountdownTimer targetDate={debate.lifecycle?.endsAt} />
            ) : (
              <span className="text-sm text-muted">{timeAgo(debate.lifecycle?.finishedAt || debate.lifecycle?.endsAt)}</span>
            )}
            <StatusBadge status={debate.status} />
          </span>
        </div>

        <Heading className="mt-1.5 text-xl">
          {/* The whole row is the link; the author links sit above it. */}
          <Link
            to={`/debates/${debate._id}`}
            onPointerDown={() => prefetchDebate(debate._id)}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
          >
            {debate.title}
          </Link>
        </Heading>
        {debate.description && <p className="mt-1.5 line-clamp-2 text-pretty !leading-normal">{debate.description}</p>}

        <div className="mt-4">
          <VoteBar options={options} totalVotes={total} className="h-2" />
          <ul className={`mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm ${isPair ? 'justify-between' : ''}`}>
            {options.map((opt, i) => (
              <li key={opt._id} className="inline-flex min-w-0 max-w-[48%] items-center gap-1.5">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-[3px] border border-primary ${sideTone(i).fill}`} aria-hidden="true" />
                <span className="truncate font-medium">{opt.label}</span>
                {total > 0 && <span className="tabular text-muted">{percent(opt.votes, total)}%</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          {count(total, 'vote')}
          {count(debate.stats?.participantCount || 0, 'participant')}
          {count(debate.stats?.totalComments || 0, 'post')}
        </div>
      </div>
    </article>
  );
});

DebateCard.displayName = 'DebateCard';
