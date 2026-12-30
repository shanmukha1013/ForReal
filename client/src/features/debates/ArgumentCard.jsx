import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MoreHorizontal, Pencil, ThumbsUp, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { debateService } from '@/services/debateService';
import { Avatar, Button, Menu, Skeleton } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { displayName, plural, sameId, timeAgo } from '@/lib/format';
import { quoteFrom } from '@/lib/arguments';
import { MAX_ARGUMENT_LENGTH } from '@/lib/constants';
import { ArgumentBody, Sources } from './ArgumentBody';
import { ReplyComposer } from './ReplyComposer';
import { SideChip } from './SideChip';

const EndorseButton = ({ comment, debateId, isOwn, onChange }) => {
  const [busy, setBusy] = useState(false);
  const count = comment.reactionsCount?.like || 0;

  // You can't endorse yourself, so your own argument shows its count, not a button.
  if (isOwn) {
    return count > 0 && (
      <span className="inline-flex min-h-9 items-center gap-1.5 px-2.5 text-[0.8125rem] font-semibold text-muted">
        <ThumbsUp size={16} strokeWidth={2} aria-hidden="true" /> {plural(count, 'endorsement')}
      </span>
    );
  }

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const previous = { isEndorsed: comment.isEndorsed, reactionsCount: comment.reactionsCount };
    onChange({ isEndorsed: !comment.isEndorsed, reactionsCount: { ...comment.reactionsCount, like: Math.max(0, count + (comment.isEndorsed ? -1 : 1)) } });
    try {
      const res = await debateService.endorse(debateId, comment._id);
      onChange({ isEndorsed: res.data.isEndorsed, reactionsCount: { ...comment.reactionsCount, like: res.data.endorsements } });
    } catch (error) {
      onChange(previous);
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={Boolean(comment.isEndorsed)}
      aria-label={`Strong point${count ? `, ${plural(count, 'endorsement')}` : ''}`}
      className="action"
    >
      <ThumbsUp size={16} strokeWidth={2} className={comment.isEndorsed ? 'fill-primary' : ''} aria-hidden="true" />
      Strong point
      {count > 0 && <span className="tabular">{count}</span>}
    </button>
  );
};

const ReplyItem = ({ reply, canDelete, onDelete }) => (
  <li className="py-3.5 first:pt-0 last:pb-0">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <Link to={`/profile/${reply.author?.username}`} className="flex min-w-0 items-center gap-2 rounded-chip hover:underline">
        <Avatar src={reply.author?.profile?.avatar} username={reply.author?.username} size="xs" />
        <span className="truncate text-sm font-semibold">{displayName(reply.author)}</span>
      </Link>
      <span className="flex shrink-0 items-center gap-1 text-[0.8125rem] text-muted">
        <time dateTime={reply.createdAt}>{timeAgo(reply.createdAt)}</time>
        {canDelete && (
          <button type="button" onClick={onDelete} className="icon-button !h-8 !w-8 !text-muted" aria-label="Delete reply">
            <Trash2 size={15} />
          </button>
        )}
      </span>
    </div>
    <ArgumentBody content={reply.content} isReply />
  </li>
);

export const ArgumentCard = React.memo(({ comment, debate, onPatch, onDeleted, liveReplies, isStrongest = false, showSide = true }) => {
  const user = useAuthStore((s) => s.user);
  const isOwn = sameId(user?._id, comment.author?._id);
  const canModerate = isOwn || sameId(user?._id, debate.creator?._id);
  const isOpen = debate.status === 'live' || debate.status === 'ending_soon';
  const hasSource = Boolean(comment.references?.length);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const [composer, setComposer] = useState(null); // null | 'plain' | 'challenge' | 'proof'
  const [showReplies, setShowReplies] = useState(false);
  const [replies, setReplies] = useState(null);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const saving = useSubmitState();

  // Replies posted by others arrive over the socket.
  useEffect(() => {
    if (!liveReplies?.length) return;
    setReplies((prev) => {
      if (!prev) return prev;
      const seen = new Set(prev.map((r) => r._id));
      const fresh = liveReplies.filter((r) => !seen.has(r._id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
  }, [liveReplies]);

  const loadReplies = useCallback(async () => {
    setRepliesLoading(true);
    try {
      const res = await debateService.listReplies(debate._id, comment._id);
      setReplies(res.data.replies);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRepliesLoading(false);
    }
  }, [debate._id, comment._id]);

  const toggleReplies = () => {
    const next = !showReplies;
    setShowReplies(next);
    if (next && !replies) loadReplies();
  };

  const postReply = async (content) => {
    try {
      const res = await debateService.postArgument(debate._id, { content, parentComment: comment._id, optionId: comment.optionId || undefined });
      onPatch(comment._id, { repliesCount: (comment.repliesCount || 0) + 1 }, { commentsDelta: 1 });
      setComposer(null);
      setShowReplies(true);
      // Earlier replies have not been fetched yet: load them with the new one,
      // rather than showing ours as if it were the only reply.
      if (!replies && comment.repliesCount > 0) await loadReplies();
      else setReplies((prev) => ((prev || []).some((r) => r._id === res.data._id) ? prev : [...(prev || []), res.data]));
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  };

  const saveEdit = async () => {
    const content = draft.trim();
    if (!content || content === comment.content) {
      setEditing(false);
      return;
    }
    try {
      const res = await saving.run(() => debateService.editArgument(debate._id, comment._id, content));
      if (!res) return;
      onPatch(comment._id, { content: res.data.content, isEdited: true });
      setEditing(false);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const remove = async () => {
    const ok = await confirmAction({
      title: 'Delete this argument?',
      message: 'The argument and all of its replies will be removed for good.',
      confirmLabel: 'Delete argument',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await debateService.deleteArgument(debate._id, comment._id);
      onDeleted(comment._id, res.data.removed);
      toast.success('Argument deleted.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const removeReply = async (replyId) => {
    const ok = await confirmAction({ title: 'Delete this reply?', message: 'This can’t be undone.', confirmLabel: 'Delete reply', tone: 'danger' });
    if (!ok) return;
    try {
      await debateService.deleteArgument(debate._id, replyId);
      setReplies((prev) => prev.filter((r) => r._id !== replyId));
      onPatch(comment._id, { repliesCount: Math.max(0, (comment.repliesCount || 1) - 1) }, { commentsDelta: -1 });
    } catch (error) {
      toast.error(error.message);
    }
  };

  const toggleComposer = (kind) => setComposer((current) => (current === kind ? null : kind));
  const replyCount = Math.max(comment.repliesCount || 0, replies?.length || 0);

  const menuItems = [
    isOwn && isOpen && { label: 'Edit', icon: Pencil, onSelect: () => { setDraft(comment.content); setEditing(true); } },
    canModerate && { label: 'Delete', icon: Trash2, onSelect: remove },
  ].filter(Boolean);

  return (
    <article
      id={`argument-${comment._id}`}
      className={`@container rounded-card border p-4 sm:p-5 ${isStrongest ? 'border-ivory bg-ivory' : 'border-line bg-background'}`}
    >
      {isStrongest && (
        <p className="mb-3 flex items-baseline justify-between gap-3 text-sm font-semibold text-primary">
          Strongest argument
          <span className="hidden font-normal text-text @sm:inline">Most endorsed on this side</span>
        </p>
      )}

      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link to={`/profile/${comment.author?.username}`} className="rounded-full" tabIndex={-1} aria-hidden="true">
            <Avatar src={comment.author?.profile?.avatar} username={comment.author?.username} size="md" className={isStrongest ? '!bg-background !text-primary' : ''} />
          </Link>
          <div className="min-w-0">
            <Link to={`/profile/${comment.author?.username}`} className="block truncate rounded-chip font-semibold leading-tight hover:underline">
              {displayName(comment.author)}
            </Link>
            <p className="mt-0.5 truncate text-[0.8125rem] text-muted">
              @{comment.author?.username}, <time dateTime={comment.createdAt}>{timeAgo(comment.createdAt)}</time>
              {comment.isEdited && ' (edited)'}
            </p>
          </div>
        </div>
        <div className={`flex shrink-0 items-center gap-1 ${menuItems.length > 0 ? '-mr-1.5' : ''}`}>
          {showSide && <SideChip options={debate.options} optionId={comment.optionId} className="!max-w-[9rem]" />}
          {menuItems.length > 0 && (
            <Menu items={menuItems} label="Argument options">
              <MoreHorizontal size={19} aria-hidden="true" />
            </Menu>
          )}
        </div>
      </header>

      <div className="mt-3">
        {editing ? (
          <div>
            <label className="sr-only" htmlFor={`edit-${comment._id}`}>Edit argument</label>
            <textarea
              id={`edit-${comment._id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_ARGUMENT_LENGTH}
              rows={5}
              className="field resize-y"
              autoFocus
              onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>
              <Button size="sm" onClick={saveEdit} state={saving.state} loadingLabel="Saving" disabled={!draft.trim()}>Save</Button>
            </div>
          </div>
        ) : (
          <ArgumentBody content={comment.content} />
        )}
      </div>

      <Sources references={comment.references} onIvory={isStrongest} />

      <footer className="-mx-1.5 mt-3 flex flex-wrap items-center gap-1.5">
        <EndorseButton comment={comment} debateId={debate._id} isOwn={isOwn} onChange={(updates) => onPatch(comment._id, updates)} />
        {isOpen && (
          <>
            <button type="button" className="action" onClick={() => toggleComposer('plain')} aria-expanded={composer === 'plain'}>
              Reply
            </button>
            {isOwn ? (
              <button type="button" className="action" onClick={() => toggleComposer('challenge')} aria-expanded={composer === 'challenge'}>
                Quote
              </button>
            ) : (
              // In a narrow card these two take a row of their own, side by side.
              <div className="order-last flex w-full gap-2 px-1.5 @xl:order-none @xl:w-auto @xl:px-0">
                <button type="button" className="action action-terracotta flex-1 @sm:flex-none" onClick={() => toggleComposer('challenge')} aria-expanded={composer === 'challenge'}>
                  Challenge this
                </button>
                {!hasSource && (
                  <button type="button" className="action action-terracotta flex-1 @sm:flex-none" onClick={() => toggleComposer('proof')} aria-expanded={composer === 'proof'}>
                    Needs proof
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {replyCount > 0 && (
          <button type="button" onClick={toggleReplies} aria-expanded={showReplies} className="action ml-auto">
            {plural(replyCount, 'reply', 'replies')}
            <ChevronDown size={15} strokeWidth={2.25} className={`transition-transform duration-(--dur-state) ${showReplies ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </footer>

      {composer && (
        <ReplyComposer
          key={composer}
          kind={composer}
          quote={composer === 'challenge' ? quoteFrom(comment.content) : null}
          onCancel={() => setComposer(null)}
          onSubmit={postReply}
        />
      )}

      {showReplies && (
        <div className={`mt-4 border-t pt-4 ${isStrongest ? 'border-primary/20' : 'border-line'}`}>
          {repliesLoading && !replies ? (
            <div className="space-y-2.5" role="status" aria-label="Loading replies">
              <Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" />
            </div>
          ) : (
            <ul className={`divide-y ${isStrongest ? 'divide-primary/20' : 'divide-line'}`}>
              {replies?.map((reply) => (
                <ReplyItem
                  key={reply._id}
                  reply={reply}
                  canDelete={sameId(user?._id, reply.author?._id) || sameId(user?._id, debate.creator?._id)}
                  onDelete={() => removeReply(reply._id)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
});

ArgumentCard.displayName = 'ArgumentCard';
