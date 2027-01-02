import React from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Menu } from '@/components/ui/Menu';
import { timeAgo, displayName } from '@/lib/format';

export const TalkHeader = React.memo(({ talk, isOwner, onEdit, onDelete }) => {
  const author = talk.author || {};

  return (
    <div className="flex items-start justify-between gap-2">
      <p className="flex min-w-0 items-baseline gap-1.5 leading-snug">
        <Link to={`/profile/${author.username}`} className="truncate rounded-chip font-bold hover:underline">{displayName(author)}</Link>
        <span className="min-w-0 shrink-[2] truncate text-muted">@{author.username || 'unknown'}</span>
        <span className="shrink-0 whitespace-nowrap text-muted">
          <span aria-hidden="true">· </span>
          {talk.isOptimistic ? 'posting' : (
            <Link to={`/talks/${talk._id}`} className="rounded-chip hover:underline">
              <time dateTime={talk.createdAt} title={new Date(talk.createdAt).toLocaleString()}>{timeAgo(talk.createdAt)}</time>
            </Link>
          )}
          {talk.isEdited && ' (edited)'}
        </span>
      </p>

      {isOwner && !talk.isOptimistic && (
        <div className="-my-2 -mr-2 shrink-0">
          <Menu
            label="Talk options"
            triggerClassName="icon-button !h-9 !w-9 !text-muted hover:!text-primary"
            items={[
              { label: 'Edit', icon: Pencil, onSelect: onEdit },
              { label: 'Delete', icon: Trash2, onSelect: () => onDelete(talk._id) },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        </div>
      )}
    </div>
  );
});

TalkHeader.displayName = 'TalkHeader';
