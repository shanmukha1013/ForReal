import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowBigUp, Ban, Bell, BellOff, Bookmark, EyeOff, Flag, MapPin, MessageCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { RichText } from '@/components/feed/TalkContent';
import { Menu, ShareLink } from '@/components/ui';
import useAuthStore from '@/store/useAuthStore';
import { compact, timeAgo } from '@/lib/format';
import { placeOf } from '@/lib/complaints';
import { complaintQuery, prefetch } from '@/lib/queries';
import { CategoryBadge, ComplaintStatus } from './Badges';
import { ReportDialog } from './Dialogs';
import { Evidence } from './Evidence';
import { PersonAvatar, PersonName } from './Person';

const CONTROLS = 'a, button, input, textarea, label, form, [data-stay]';

const ComplaintMenu = ({ complaint, actions, onEdit }) => {
  const isGuest = useAuthStore((s) => s.status !== 'authenticated');
  const [isReporting, setIsReporting] = useState(false);
  const { author, isMine, isFollowing } = complaint;
  const items = isMine
    ? [
      onEdit && { label: 'Edit', icon: Pencil, onSelect: onEdit },
      { label: 'Delete', icon: Trash2, onSelect: () => actions.remove(complaint) },
    ]
    : [
      { label: isFollowing ? 'Stop following' : 'Follow', icon: isFollowing ? BellOff : Bell, onSelect: () => actions.toggle(complaint, 'follow') },
      { label: 'Report', icon: Flag, onSelect: () => (isGuest ? actions.signIn() : setIsReporting(true)) },
      author && !isGuest && { label: `Block @${author.username}`, icon: Ban, onSelect: () => actions.block(author) },
    ];
  return (
    <div className="-my-2 -mr-2 shrink-0">
      <Menu label="Complaint options" triggerClassName="icon-button !h-9 !w-9 !text-muted hover:!text-primary" items={items.filter(Boolean)}>
        <MoreHorizontal size={18} aria-hidden="true" />
      </Menu>
      <ReportDialog isOpen={isReporting} onClose={() => setIsReporting(false)} complaintId={complaint._id} />
    </div>
  );
};

// Support leads, because that is what makes a complaint heard. It says that
// people want this dealt with, not that it has been proven.
const ComplaintActions = ({ complaint, actions, onComment }) => {
  const { _id, title, status, isSupported, isSaved, supportCount, commentsCount } = complaint;
  const isClosed = status === 'CLOSED' && !isSupported;
  const comments = (
    <>
      <MessageCircle size={18} aria-hidden="true" />
      <span className="max-sm:hidden">Comment</span>
      {commentsCount > 0 && <span className="tabular">{compact(commentsCount)}</span>}
    </>
  );
  return (
    <div className="mt-4 flex items-center gap-1">
      <button
        type="button"
        className="stance min-w-[10.5rem] max-sm:min-w-[9.25rem]"
        aria-pressed={isSupported}
        aria-label={`Support, ${supportCount}`}
        title={isClosed ? 'This complaint is closed' : undefined}
        disabled={isClosed}
        onClick={() => actions.toggle(complaint, 'support')}
      >
        <ArrowBigUp size={20} className={isSupported ? 'fill-background' : ''} aria-hidden="true" />
        <span>{isSupported ? 'Supported' : 'Support'}</span>
        <span className="tabular ml-auto pl-2">{compact(supportCount)}</span>
      </button>
      {onComment
        ? <button type="button" className="post-action" aria-label={`Comments, ${commentsCount}`} onClick={onComment}>{comments}</button>
        : <Link to={`/complaints/${_id}#comments`} className="post-action" aria-label={`Comments, ${commentsCount}`}>{comments}</Link>}
      <span className="-mr-2.5 ml-auto flex">
        <button type="button" className="post-action" aria-pressed={isSaved} aria-label={isSaved ? 'Remove from saved' : 'Save'} title={isSaved ? 'Remove from saved' : 'Save'} onClick={() => actions.toggle(complaint, 'bookmark')}>
          <Bookmark size={18} className={isSaved ? 'fill-primary' : ''} aria-hidden="true" />
        </button>
        <ShareLink url={`${window.location.origin}/complaints/${_id}`} title={title} label="Share complaint" />
      </span>
    </div>
  );
};

/*
 * A complaint, on the same two columns as a post: who on the left, and on one
 * edge to the right who and where, how far it has come, what is wrong, the
 * evidence, and what a reader can do. In a list the whole row opens it.
 *
 *   isPage      the full text, on its own page
 *   isPreview   how it will look, before it is published
 */
export const ComplaintCard = React.memo(({ complaint, actions, isPage = false, isPreview = false, onComment, onEdit, renderFileControls }) => {
  const navigate = useNavigate();
  const { _id, title, description, category, status, author, isAnonymous, isMine, createdAt, isEdited, isRemoved } = complaint;
  const place = placeOf(complaint.location);
  const opens = !isPage && !isPreview;
  const warm = opens ? () => prefetch(complaintQuery(_id)) : undefined;

  // A shortcut for the mouse. The title is the real link.
  const open = (e) => {
    if (!opens || !e.currentTarget.contains(e.target) || e.target.closest(CONTROLS)) return;
    if (window.getSelection()?.toString()) return;
    navigate(`/complaints/${_id}`);
  };

  return (
    <article onClick={open} className={`row post ${opens ? 'row-link cursor-pointer [content-visibility:auto] [contain-intrinsic-size:auto_320px]' : ''}`}>
      <PersonAvatar person={author} isLink={!isPreview} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex min-w-0 items-baseline gap-1.5">
              <PersonName person={author} isMine={isMine && isAnonymous} isLink={!isPreview} />
              <span className="shrink-0 whitespace-nowrap text-muted">
                <span aria-hidden="true">· </span>
                <time dateTime={createdAt} title={new Date(createdAt).toLocaleString()}>{timeAgo(createdAt)}</time>
                {isEdited && ' (edited)'}
              </span>
            </p>
            {place && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                <MapPin size={14} aria-hidden="true" /> <span className="sr-only">In </span><span className="truncate">{place}</span>
              </p>
            )}
          </div>
          {!isPreview && !isRemoved && <ComplaintMenu complaint={complaint} actions={actions} onEdit={onEdit} />}
        </div>

        {isRemoved && (
          <p className="mt-3 flex items-start gap-2 rounded-control border border-text px-3.5 py-2.5 text-sm">
            <EyeOff size={18} className="mt-px shrink-0" aria-hidden="true" />
            <span><strong className="font-semibold">Removed by a moderator.</strong> {complaint.removedReason}</span>
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ComplaintStatus status={status} isLink={!isPreview} />
          <CategoryBadge category={category} isLink={!isPreview} />
        </div>

        <h2 className={`mt-3 break-words ${isPage ? 'text-[1.6rem] leading-[1.15] tracking-[-0.025em]' : 'text-xl'}`}>
          {opens
            ? <Link to={`/complaints/${_id}`} onPointerDown={warm} className="rounded-chip hover:underline hover:decoration-1 hover:underline-offset-4">{title}</Link>
            : title}
        </h2>
        <RichText
          text={opens ? description.replace(/\s*\n\s*/g, '\n') : description}
          className={`text-pretty !leading-normal ${opens ? 'mt-2 line-clamp-4' : 'mt-3'}`}
        />
        <Evidence files={complaint.attachments} heldCount={complaint.heldCount} isPrivate={isRemoved} renderControls={renderFileControls} />

        {!isPreview && !isRemoved && <ComplaintActions complaint={complaint} actions={actions} onComment={onComment} />}
      </div>
    </article>
  );
});

ComplaintCard.displayName = 'ComplaintCard';
