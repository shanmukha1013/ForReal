import React from 'react';
import { Link } from 'react-router-dom';
import { Avatar, CountdownTimer, StatusBadge, VoteBar } from '@/components/ui';
import { compact, percent, displayName, timeAgo } from '@/lib/format';
import { sideTone } from '@/lib/sides';
import { prefetchDebate } from '@/lib/queries';

const count = (n, word) => (
  <span><span className="tabular font-semibold text-text">{compact(n)}</span> {n === 1 ? word : `${word}s`}</span>
);

export const DebateCard = React.memo(({ debate, heading: Heading = 'h2' }) => {
  const total = debate.stats?.totalVotes || 0;
  const isOpen = debate.status === 'live' || debate.status === 'ending_soon';
  const options = debate.options || [];
  const isPair = options.length === 2;

  return (
    <article className="card card-interactive group relative p-5 sm:p-7">
      <div className="flex items-center gap-2.5">
        <StatusBadge status={debate.status} />
        <span className="truncate text-sm font-medium text-muted">{debate.category}</span>
        {isOpen ? (
          <CountdownTimer targetDate={debate.lifecycle?.endsAt} className="ml-auto shrink-0" />
        ) : (
          <span className="ml-auto shrink-0 text-sm text-muted">{timeAgo(debate.lifecycle?.finishedAt || debate.lifecycle?.endsAt)}</span>
        )}
      </div>

      <Heading className="mt-3.5 text-[1.45rem] leading-[1.18] sm:text-[1.7rem]">
        {/* The whole card is the link; the author link sits above it. */}
        <Link
          to={`/debates/${debate._id}`}
          onPointerDown={() => prefetchDebate(debate._id)}
          className="decoration-sage decoration-2 underline-offset-4 after:absolute after:inset-0 after:rounded-card group-hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
        >
          {debate.title}
        </Link>
      </Heading>
      {debate.description && <p className="mt-2 line-clamp-2 text-pretty text-muted">{debate.description}</p>}

      <div className="mt-5">
        <VoteBar options={options} totalVotes={total} />
        <ul className={`mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm ${isPair ? 'justify-between' : ''}`}>
          {options.map((opt, i) => (
            <li key={opt._id} className="inline-flex min-w-0 max-w-[48%] items-center gap-1.5">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-[3px] border border-primary ${sideTone(i).fill}`} aria-hidden="true" />
              <span className="truncate font-medium">{opt.label}</span>
              {total > 0 && <span className="tabular text-muted">{percent(opt.votes, total)}%</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted">
        <Link to={`/profile/${debate.creator?.username}`} className="relative z-10 flex min-w-0 items-center gap-2 rounded-chip hover:underline">
          <Avatar src={debate.creator?.profile?.avatar} username={debate.creator?.username} size="xs" />
          <span className="truncate font-medium text-text">{displayName(debate.creator)}</span>
        </Link>
        <div className="flex shrink-0 gap-4">
          {count(total, 'vote')}
          {count(debate.stats?.participantCount || 0, 'participant')}
          {count(debate.stats?.totalComments || 0, 'post')}
        </div>
      </div>
    </article>
  );
});

DebateCard.displayName = 'DebateCard';
