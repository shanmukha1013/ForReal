import React, { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/Avatar';
import useAuthStore from '@/store/useAuthStore';
import { sameId } from '@/lib/format';
import { TalkHeader } from './TalkHeader';
import { TalkContent } from './TalkContent';
import { TalkMedia } from './TalkMedia';
import { ReactionBar } from './ReactionBar';
import { CommentSection } from './CommentSection';

const CONTROLS = 'a, button, input, textarea, label, form, [data-stay]';

/*
 * One post in the timeline: a fixed column for the avatar, and one column for
 * everything else, so names, text, images and actions share a left edge.
 * Each part has room around it: who, what they said, where people stand, and
 * last the small things. In a list the whole row opens the post.
 */
export const TalkCard = React.memo(({ talk, onReaction, onBookmark, onDelete, onUpdate, onPatch, isPage = false }) => {
  const userId = useAuthStore((s) => s.user?._id);
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(isPage);
  const isOwner = sameId(userId, talk.author?._id);
  const opens = !isPage && !isEditing && !talk.isOptimistic;

  const toggleComments = useCallback(() => setCommentsOpen((open) => !open), []);
  const handleCountChange = useCallback(
    (delta) => onPatch?.(talk._id, { commentsCount: Math.max(0, (talk.commentsCount || 0) + delta) }),
    [onPatch, talk._id, talk.commentsCount]
  );

  // A shortcut for the mouse. The time next to the name is the real link.
  const openTalk = (e) => {
    if (!opens || !e.currentTarget.contains(e.target) || e.target.closest(CONTROLS)) return;
    if (window.getSelection()?.toString()) return;
    navigate(`/talks/${talk._id}`);
  };

  return (
    <article
      onClick={openTalk}
      className={`row post [content-visibility:auto] [contain-intrinsic-size:auto_210px] ${opens ? 'row-link cursor-pointer' : ''} ${talk.isOptimistic ? 'pointer-events-none opacity-65' : ''}`}
      aria-busy={talk.isOptimistic || undefined}
    >
      {/* The name next to it is the same link. */}
      <Link to={`/profile/${talk.author?.username}`} className="h-fit shrink-0 rounded-full" tabIndex={-1} aria-hidden="true">
        <Avatar src={talk.author?.profile?.avatar} username={talk.author?.username} size="lg" className="max-sm:!h-10 max-sm:!w-10" />
      </Link>
      <div className="min-w-0 flex-1">
        <TalkHeader talk={talk} isOwner={isOwner} onEdit={() => setIsEditing(true)} onDelete={onDelete} />
        <TalkContent
          key={isEditing ? 'editing' : 'view'}
          talk={talk}
          isEditing={isEditing}
          onCancel={() => setIsEditing(false)}
          onSave={(content) => onUpdate(talk._id, content)}
        />
        <TalkMedia media={talk.media} />
        <ReactionBar
          talk={talk}
          onReaction={onReaction}
          onBookmark={onBookmark}
          onComment={toggleComments}
          commentsOpen={commentsOpen}
        />
        {commentsOpen && !talk.isOptimistic && <CommentSection talk={talk} onCountChange={handleCountChange} />}
      </div>
    </article>
  );
});

TalkCard.displayName = 'TalkCard';
