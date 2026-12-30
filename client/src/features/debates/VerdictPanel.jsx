import React from 'react';
import { percent } from '@/lib/format';

export const VerdictPanel = ({ debate }) => {
  if (debate.status !== 'finished' && debate.status !== 'archived') return null;
  const verdict = debate.finalVerdict;
  const winner = debate.options.find((o) => String(o._id) === String(verdict?.winningOptionId));
  const total = debate.stats?.totalVotes || 0;

  return (
    <section className="rounded-card bg-ivory p-5 sm:p-7" aria-labelledby="verdict-heading">
      <h2 id="verdict-heading" className="text-2xl sm:text-3xl">
        {winner ? `“${winner.label}” won the vote` : total ? 'The vote ended in a tie' : 'Nobody voted'}
      </h2>
      <p className="mt-2 text-text">
        {verdict?.communityVerdict || (winner
          ? `"${winner.label}" carried the room with ${percent(winner.votes, total)}% of ${total} votes.`
          : 'The debate closed without a majority.')}
      </p>
      {debate.lifecycle?.finishedAt && (
        <p className="mt-2 text-sm text-text">
          Closed {new Date(debate.lifecycle.finishedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
      )}
    </section>
  );
};
