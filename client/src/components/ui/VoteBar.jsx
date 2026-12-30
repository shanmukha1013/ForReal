import React from 'react';
import { sideTone } from '@/lib/sides';
import { percent } from '@/lib/format';

// Share of the vote per side, in the order the sides are listed. Empty until
// somebody votes: an even split would suggest a result that isn't there.
export const VoteBar = ({ options = [], totalVotes = 0, className = 'h-2.5' }) => (
  <div
    className={`flex w-full overflow-hidden rounded-full border ${totalVotes ? 'border-primary bg-background' : 'border-transparent bg-tint-strong'} ${className}`}
    role="img"
    aria-label={totalVotes === 0 ? 'No votes yet' : options.map((opt) => `${opt.label} ${percent(opt.votes, totalVotes)}%`).join(', ')}
  >
    {totalVotes > 0 && options.map((opt, i) => {
      const share = (opt.votes / totalVotes) * 100;
      if (!share) return null;
      return (
        <div
          key={opt._id || i}
          className={`h-full border-primary transition-[flex-basis] duration-700 ease-glide [&:not(:last-child)]:border-r ${sideTone(i).fill}`}
          style={{ flexBasis: `${share}%` }}
        />
      );
    })}
  </div>
);
