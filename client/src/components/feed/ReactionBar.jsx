import React from 'react';
import { Check, X, ThumbsDown, MessageSquare, Bookmark, Share2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { CopyButton } from '@/components/ui/CopyButton';
import { LiquidHeart } from '@/components/ui/LiquidHeart';
import { useMediaQuery } from '@/hooks/useMediaQuery';

// Agree and disagree lead because ForReal is about positions, not applause.
// They use the same colours as the two sides of a debate.
const POSITIONS = [
  { type: 'agree', icon: Check, label: 'Agree', active: '!border-primary !bg-primary !text-background' },
  { type: 'disagree', icon: X, label: 'Disagree', active: '!border-primary !bg-background !text-primary' },
];

const ShareButton = ({ url }) => {
  const share = async () => {
    try {
      await navigator.share({ title: 'A talk on ForReal', url });
    } catch (error) {
      if (error?.name !== 'AbortError') toast.error('Sharing didn’t work. Try again.');
    }
  };
  return (
    <button type="button" onClick={share} className="action" aria-label="Share talk">
      <Share2 size={17} strokeWidth={2} aria-hidden="true" />
    </button>
  );
};

export const ReactionBar = React.memo(({ talk, onReaction, onBookmark, onComment, commentsOpen }) => {
  // Phones get their own share sheet; everywhere else copying is quicker.
  const isTouch = useMediaQuery('(pointer: coarse)');
  const url = `${window.location.origin}/talks/${talk._id}`;
  const countOf = (type) => talk.reactionsCount?.[type] || 0;
  const liked = talk.userReaction === 'like';
  const disliked = talk.userReaction === 'dislike';

  return (
    <div className="-mx-2.5 mt-1 flex flex-wrap items-center justify-between gap-y-1">
      <div className="flex flex-wrap items-center gap-0.5">
        {POSITIONS.map(({ type, icon: Icon, label, active }) => {
          const isActive = talk.userReaction === type;
          const count = countOf(type);
          return (
            <button
              key={type}
              type="button"
              onClick={() => onReaction(talk._id, type)}
              className={`action ${isActive ? active : ''}`}
              aria-pressed={isActive}
              aria-label={`${label}${count ? `, ${count}` : ''}`}
            >
              <Icon size={16} strokeWidth={2.4} aria-hidden="true" />
              <span className="hidden min-[480px]:inline">{label}</span>
              {count > 0 && <span className="tabular">{count}</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onReaction(talk._id, 'like')}
          className="action !bg-transparent"
          aria-pressed={liked}
          aria-label={`Like${countOf('like') ? `, ${countOf('like')}` : ''}`}
          title="Like"
        >
          <LiquidHeart filled={liked} />
          {countOf('like') > 0 && <span className="tabular">{countOf('like')}</span>}
        </button>
        <button
          type="button"
          onClick={() => onReaction(talk._id, 'dislike')}
          className="action"
          aria-pressed={disliked}
          aria-label={`Dislike${countOf('dislike') ? `, ${countOf('dislike')}` : ''}`}
          title="Dislike"
        >
          <ThumbsDown size={16} strokeWidth={2} className={disliked ? 'fill-primary' : ''} aria-hidden="true" />
          {countOf('dislike') > 0 && <span className="tabular">{countOf('dislike')}</span>}
        </button>
        <button
          type="button"
          onClick={onComment}
          className="action"
          aria-expanded={commentsOpen}
          aria-label={`Comments, ${talk.commentsCount || 0}`}
          title="Comments"
        >
          <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
          {talk.commentsCount > 0 && <span className="tabular">{talk.commentsCount}</span>}
        </button>
      </div>

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onBookmark(talk._id)}
          className="action"
          aria-pressed={Boolean(talk.isBookmarked)}
          aria-label={talk.isBookmarked ? 'Remove bookmark' : 'Bookmark'}
          title={talk.isBookmarked ? 'Remove bookmark' : 'Bookmark'}
        >
          <Bookmark size={17} strokeWidth={2} className={talk.isBookmarked ? 'fill-primary' : ''} aria-hidden="true" />
        </button>
        {isTouch && navigator.share ? <ShareButton url={url} /> : <CopyButton text={url} />}
      </div>
    </div>
  );
});

ReactionBar.displayName = 'ReactionBar';
