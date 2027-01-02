import React from 'react';
import { Bookmark, CircleCheck, CircleX, MessageCircle, ThumbsDown } from 'lucide-react';
import { LiquidHeart } from '@/components/ui/LiquidHeart';
import { ShareLink } from '@/components/ui/ShareLink';
import { VoteBar } from '@/components/ui/VoteBar';
import { compact } from '@/lib/format';

// The two sides of a post. Both halves are always equally wide, and the count
// sits at the far end, so a new vote never moves anything.
const Stance = ({ label, icon: Icon, count, chosen, onClick }) => (
  <button type="button" className="stance" aria-label={`${label}${count ? `, ${count}` : ''}`} aria-pressed={chosen} onClick={onClick}>
    <Icon size={18} className="max-[22.5rem]:hidden" aria-hidden="true" />
    <span>{label}</span>
    <span className="tabular ml-auto">{compact(count)}</span>
  </button>
);

// A chosen action fills its icon and turns green. Every action has a place of
// its own in the row.
const Action = ({ label, count = 0, showLabel = false, children, ...props }) => (
  <button type="button" className="post-action" aria-label={`${label}${count ? `, ${count}` : ''}`} title={label} {...props}>
    {children}
    {showLabel && <span className="max-sm:hidden">{label}</span>}
    {count > 0 && <span className="tabular">{compact(count)}</span>}
  </button>
);

// Agree and disagree lead because ForReal is about positions, not applause.
export const ReactionBar = React.memo(({ talk, onReaction, onBookmark, onComment, commentsOpen }) => {
  const url = `${window.location.origin}/talks/${talk._id}`;
  const countOf = (type) => talk.reactionsCount?.[type] || 0;
  const is = (type) => talk.userReaction === type;
  const react = (type) => () => onReaction(talk._id, type);

  const agree = countOf('agree');
  const disagree = countOf('disagree');

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Where do you stand?">
        <Stance label="Agree" icon={CircleCheck} count={agree} chosen={is('agree')} onClick={react('agree')} />
        <Stance label="Disagree" icon={CircleX} count={disagree} chosen={is('disagree')} onClick={react('disagree')} />
        <VoteBar options={[{ _id: 'agree', label: 'Agree', votes: agree }, { _id: 'disagree', label: 'Disagree', votes: disagree }]} totalVotes={agree + disagree} className="col-span-2 h-1.5" />
      </div>
      <div className="post-actions">
        <Action label="Comment" showLabel count={talk.commentsCount || 0} aria-label={`Comments, ${talk.commentsCount || 0}`} aria-expanded={commentsOpen} onClick={onComment}>
          <MessageCircle size={18} aria-hidden="true" />
        </Action>
        <Action label="Like" count={countOf('like')} aria-pressed={is('like')} onClick={react('like')}>
          <LiquidHeart filled={is('like')} size={18} />
        </Action>
        <Action label="Dislike" count={countOf('dislike')} aria-pressed={is('dislike')} onClick={react('dislike')}>
          <ThumbsDown size={18} className={is('dislike') ? 'fill-primary' : ''} aria-hidden="true" />
        </Action>
        <Action label={talk.isBookmarked ? 'Remove bookmark' : 'Bookmark'} aria-pressed={Boolean(talk.isBookmarked)} onClick={() => onBookmark(talk._id)}>
          <Bookmark size={18} className={talk.isBookmarked ? 'fill-primary' : ''} aria-hidden="true" />
        </Action>
        <ShareLink url={url} title="A talk on ForReal" label="Share talk" />
      </div>
    </>
  );
});

ReactionBar.displayName = 'ReactionBar';
