import React from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Menu } from '@/components/ui/Menu';
import { timeAgo, displayName } from '@/lib/format';

export const TalkHeader = React.memo(({ talk, isOwner, onEdit, onDelete }) => {
  const author = talk.author || {};
  const time = <time dateTime={talk.createdAt}>{timeAgo(talk.createdAt)}</time>;

  return (
    <div className="mb-2.5 flex items-start justify-between gap-3">
      <Link to={`/profile/${author.username}`} className="group flex min-w-0 items-center gap-3 rounded-control">
        <Avatar src={author.profile?.avatar} username={author.username} size="md" />
        <span className="min-w-0">
          <span className="block truncate font-semibold leading-tight group-hover:underline">{displayName(author)}</span>
          <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">
            @{author.username || 'unknown'}, {talk.isOptimistic ? 'posting' : time}
            {talk.isEdited && ' (edited)'}
          </span>
        </span>
      </Link>

      {isOwner && !talk.isOptimistic && (
        <div className="-mr-2">
          <Menu
            label="Talk options"
            items={[
              { label: 'Edit', icon: Pencil, onSelect: onEdit },
              { label: 'Delete', icon: Trash2, onSelect: () => onDelete(talk._id) },
            ]}
          >
            <MoreHorizontal size={19} aria-hidden="true" />
          </Menu>
        </div>
      )}
    </div>
  );
});

TalkHeader.displayName = 'TalkHeader';
