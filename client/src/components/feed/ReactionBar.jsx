import React from 'react';
import { Bookmark, CircleCheck, CircleX, MessageCircle, Share2, ThumbsDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { CopyButton } from '@/components/ui/CopyButton';
import { LiquidHeart } from '@/components/ui/LiquidHeart';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { compact } from '@/lib/format';

const ShareButton = ({ url }) => {
  const share = async () => {
    try {
      await navigator.share({ title: 'A talk on ForReal', url });
    } catch (error) {
      if (error?.name !== 'AbortError') toast.error('Sharing didn’t work. Try again.');
    }
  };
  return (
    <button type="button" onClick={share} className="post-action" aria-label="Share talk" title="Share">
      <Share2 size={18} aria-hidden="true" />
    </button>
  );
};

// A chosen action fills its icon and turns green. Nothing else changes, and
// every action has a place of its own, so a new count never moves the others.
const SOLID = '[&>circle]:fill-primary [&>circle]:stroke-primary [&>path]:stroke-background';

const Action = ({ label, count = 0, showLabel = false, children, ...props }) => (
  <button type="button" className="post-action" aria-label={`${label}${count ? `, ${count}` : ''}`} title={label} {...props}>
    {children}
    {showLabel && <span className="max-sm:hidden">{label}</span>}
    {count > 0 && <span className="tabular">{compact(count)}</span>}
  </button>
);

// Agree and disagree lead because ForReal is about positions, not applause.
export const ReactionBar = React.memo(({ talk, onReaction, onBookmark, onComment, commentsOpen }) => {
  // Phones get their own share sheet; everywhere else copying is quicker.
  const isTouch = useMediaQuery('(pointer: coarse)');
  const url = `${window.location.origin}/talks/${talk._id}`;
  const countOf = (type) => talk.reactionsCount?.[type] || 0;
  const is = (type) => talk.userReaction === type;
  const react = (type) => () => onReaction(talk._id, type);

  return (
    <div className="post-actions">
      <Action label="Agree" showLabel count={countOf('agree')} aria-pressed={is('agree')} onClick={react('agree')}>
        <CircleCheck size={18} className={is('agree') ? SOLID : ''} aria-hidden="true" />
      </Action>
      <Action label="Disagree" showLabel count={countOf('disagree')} aria-pressed={is('disagree')} onClick={react('disagree')}>
        <CircleX size={18} className={is('disagree') ? SOLID : ''} aria-hidden="true" />
      </Action>
      <Action label="Comments" count={talk.commentsCount || 0} aria-label={`Comments, ${talk.commentsCount || 0}`} aria-expanded={commentsOpen} onClick={onComment}>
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
      {isTouch && navigator.share ? <ShareButton url={url} /> : <CopyButton text={url} iconOnly className="post-action" />}
    </div>
  );
});

ReactionBar.displayName = 'ReactionBar';
