import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/ui/Avatar';
import useAuthStore from '@/store/useAuthStore';
import { sameId } from '@/lib/format';
import { TalkHeader } from './TalkHeader';
import { TalkContent } from './TalkContent';
import { TalkMedia } from './TalkMedia';
import { ReactionBar } from './ReactionBar';
import { CommentSection } from './CommentSection';

export const TalkCard = React.memo(({ talk, onReaction, onBookmark, onDelete, onUpdate, onPatch, defaultCommentsOpen = false }) => {
  const userId = useAuthStore((s) => s.user?._id);
  const [isEditing, setIsEditing] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(defaultCommentsOpen);
  const isOwner = sameId(userId, talk.author?._id);

  const toggleComments = useCallback(() => setCommentsOpen((open) => !open), []);
  const handleCountChange = useCallback(
    (delta) => onPatch?.(talk._id, { commentsCount: Math.max(0, (talk.commentsCount || 0) + delta) }),
    [onPatch, talk._id, talk.commentsCount]
  );

  return (
    <article
      className={`flex gap-3 px-4 pt-3 ${commentsOpen ? 'pb-4' : 'pb-1'} [content-visibility:auto] [contain-intrinsic-size:auto_120px] ${talk.isOptimistic ? 'pointer-events-none opacity-65' : ''}`}
      aria-busy={talk.isOptimistic || undefined}
    >
      {/* The name next to it is the same link. */}
      <Link to={`/profile/${talk.author?.username}`} className="h-fit shrink-0 rounded-full" tabIndex={-1} aria-hidden="true">
        <Avatar src={talk.author?.profile?.avatar} username={talk.author?.username} size="md" />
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
