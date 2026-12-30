import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { debateService } from '@/services/debateService';
import { Button, DrawnCheck, VoteBar } from '@/components/ui';
import { percent, plural, sameId } from '@/lib/format';
import { sideTone } from '@/lib/sides';

const EMPTY_TALLY = { arguments: 0, withEvidence: 0, endorsements: 0 };

const SidePanel = ({ option, index, debate, tally, isOpen, isPending, isLocked, onVote, className }) => {
  const tone = sideTone(index);
  const total = debate.stats?.totalVotes || 0;
  const isMine = sameId(debate.userVote, option._id);
  const isWinner = !isOpen && sameId(debate.finalVerdict?.winningOptionId, option._id);

  return (
    <div className={`flex min-w-0 flex-col p-4 sm:p-5 ${tone.panel} ${className}`}>
      <p className="text-pretty text-[1.1rem] font-bold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere] sm:text-[1.25rem]">{option.label}</p>

      <p className="mt-3 flex flex-wrap items-baseline gap-x-2.5">
        <span className="tabular text-3xl font-bold tracking-[-0.03em] sm:text-4xl">{total ? `${percent(option.votes, total)}%` : '0'}</span>
        <span className={`text-sm ${tone.quiet}`}>{total ? plural(option.votes, 'vote') : 'votes'}</span>
      </p>

      <p className={`mt-2 flex flex-col gap-x-4 text-sm sm:flex-row sm:flex-wrap ${tone.quiet}`}>
        <span>{plural(tally.arguments, 'argument')}</span>
        <span>{tally.withEvidence} with a source</span>
        <span>{plural(tally.endorsements, 'endorsement')}</span>
      </p>

      <div className="mt-auto pt-4">
        {isOpen && !isMine && (
          <Button
            variant={debate.userVote ? tone.switchButton || 'sage' : tone.button}
            onClick={onVote}
            isLoading={isPending}
            disabled={isLocked}
            fullWidth
            className="!px-2"
            aria-label={debate.userVote ? `Changed my mind: move my vote to ${option.label}` : `Vote for ${option.label}`}
          >
            {debate.userVote ? 'Changed my mind' : <span>Vote<span className="hidden sm:inline"> for this side</span></span>}
          </Button>
        )}
        {isMine && (
          <p className="flex h-11 items-center gap-1.5 font-semibold">
            <DrawnCheck size={19} /> {isOpen ? 'Your side' : 'You voted for this'}
          </p>
        )}
        {isWinner && !isMine && <p className="flex h-11 items-center font-semibold">Won the vote</p>}
      </div>
    </div>
  );
};

/*
 * The vote. Two sides meet at a shared edge: same size, same type, same
 * controls, so the only thing telling them apart is which side they are.
 */
export const VotePanel = ({ debate, onUpdate }) => {
  const [pendingId, setPendingId] = useState(null);
  const [switchedTo, setSwitchedTo] = useState(null);
  const total = debate.stats?.totalVotes || 0;
  const isOpen = debate.status === 'live' || debate.status === 'ending_soon';
  const { options, pulse } = debate;
  const isPair = options.length === 2;
  const tallyFor = (id) => pulse?.sides.find((s) => sameId(s.optionId, id)) || EMPTY_TALLY;
  const neutral = pulse?.sides.find((s) => !s.optionId)?.arguments || 0;

  const vote = async (optionId) => {
    if (!isOpen || pendingId || sameId(debate.userVote, optionId)) return;
    const previous = { options: debate.options, stats: debate.stats, userVote: debate.userVote };

    // Optimistic: move the vote locally, reconcile with the server response.
    const nextOptions = debate.options.map((opt) => {
      if (sameId(opt._id, optionId)) return { ...opt, votes: opt.votes + 1 };
      if (sameId(opt._id, debate.userVote)) return { ...opt, votes: Math.max(0, opt.votes - 1) };
      return opt;
    });
    const stats = { ...debate.stats, totalVotes: debate.userVote ? total : total + 1 };
    onUpdate({ options: nextOptions, stats, userVote: optionId });
    setPendingId(optionId);

    try {
      const res = await debateService.vote(debate._id, optionId);
      onUpdate({ options: res.data.options, stats: res.data.stats, userVote: res.data.userVote, status: res.data.status });
      setSwitchedTo(previous.userVote ? optionId : null);
    } catch (error) {
      onUpdate(previous);
      toast.error(error.message);
    } finally {
      setPendingId(null);
    }
  };

  const switched = switchedTo && options.find((o) => sameId(o._id, switchedTo));

  return (
    <section aria-labelledby="vote-heading">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="vote-heading" className="text-[1.3rem]">{isOpen ? 'Where do you stand?' : 'How the vote ended'}</h2>
        <span className="text-sm text-muted">{plural(total, 'vote')}</span>
      </div>

      <div className={isPair ? 'grid grid-cols-2 overflow-hidden rounded-card border border-primary' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
        {options.map((option, i) => (
          <SidePanel
            key={option._id}
            option={option}
            index={i}
            debate={debate}
            tally={tallyFor(option._id)}
            isOpen={isOpen}
            isPending={pendingId === option._id}
            isLocked={Boolean(pendingId)}
            onVote={() => vote(option._id)}
            className={isPair ? '' : `rounded-card border ${i === 3 ? 'border-dashed border-sage' : i === 2 ? 'border-sage' : 'border-primary'}`}
          />
        ))}
      </div>

      <VoteBar options={options} totalVotes={total} className="mt-3 h-2.5" />

      <div className="mt-3 min-h-6 text-sm text-muted">
        {switched ? (
          <p role="status" className="w-fit animate-fade rounded-control bg-sage px-3 py-2 font-medium text-text">
            You changed your mind. Your vote now counts for “{switched.label}”.
          </p>
        ) : !isOpen ? (
          <p className="flex items-center gap-1.5"><Lock size={15} strokeWidth={2} aria-hidden="true" /> Voting has closed and this result is final.</p>
        ) : debate.userVote ? (
          <p>Heard a better argument? You can move your vote until the clock runs out.</p>
        ) : (
          <p>You can vote before you argue, and change your vote later.</p>
        )}
        {neutral > 0 && <p className="mt-1">{plural(neutral, 'argument')} here {neutral === 1 ? 'doesn’t' : 'don’t'} take a side.</p>}
      </div>
    </section>
  );
};
