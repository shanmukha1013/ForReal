import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { talkService } from '@/services/talkService';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { Avatar } from '@/components/ui/Avatar';
import { Skeleton } from '@/components/ui/Skeletons';
import { Spinner } from '@/components/ui/Spinner';
import { timeAgo, sameId } from '@/lib/format';
import { RichText } from './TalkContent';

export const CommentSection = ({ talk, onCountChange }) => {
  const user = useAuthStore((s) => s.user);
  const [comments, setComments] = useState([]);
  const [status, setStatus] = useState('loading');
  const [draft, setDraft] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef(null);
  const isTalkOwner = sameId(user?._id, talk.author?._id);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await talkService.getComments(talk._id);
      setComments(res.data || []);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [talk._id]);

  useEffect(() => {
    load();
    inputRef.current?.focus({ preventScroll: true });
  }, [load]);

  const submit = async (e) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || isSubmitting) return;

    const tempId = `temp-${Date.now()}`;
    setComments((prev) => [...prev, { _id: tempId, author: user, content, createdAt: new Date().toISOString(), isOptimistic: true }]);
    setDraft('');
    setIsSubmitting(true);
    onCountChange(1);

    try {
      const res = await talkService.addComment(talk._id, content);
      setComments((prev) => prev.map((c) => (c._id === tempId ? res.data : c)));
    } catch (error) {
      setComments((prev) => prev.filter((c) => c._id !== tempId));
      setDraft(content);
      onCountChange(-1);
      toast.error(error.message || 'Could not post your comment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const remove = async (commentId) => {
    const ok = await confirmAction({ title: 'Delete this comment?', message: 'This can’t be undone.', confirmLabel: 'Delete comment', tone: 'danger' });
    if (!ok) return;
    const snapshot = comments;
    setComments((prev) => prev.filter((c) => c._id !== commentId));
    onCountChange(-1);
    try {
      await talkService.deleteComment(talk._id, commentId);
    } catch (error) {
      setComments(snapshot);
      onCountChange(1);
      toast.error(error.message || 'Could not delete the comment.');
    }
  };

  return (
    <div className="mt-3 animate-fade rounded-card bg-tint p-3.5 sm:p-4">
      {status === 'loading' && (
        <div className="space-y-3" role="status" aria-label="Loading comments">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-2.5">
              <Skeleton className="h-8 w-8 shrink-0 !rounded-full" />
              <div className="flex-1 space-y-2 pt-1"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-4 w-4/5" /></div>
            </div>
          ))}
        </div>
      )}
      {status === 'error' && (
        <p role="alert" className="text-[0.9375rem]">
          The comments didn’t load. <button type="button" className="link" onClick={load}>Try again</button>
        </p>
      )}
      {status === 'ready' && comments.length === 0 && (
        <p className="text-[0.9375rem] text-muted">No comments yet.</p>
      )}

      <ul className="space-y-4">
        {comments.map((comment) => {
          const canDelete = !comment.isOptimistic && (sameId(user?._id, comment.author?._id) || isTalkOwner);
          return (
            <li key={comment._id} className={`flex gap-2.5 ${comment.isOptimistic ? 'opacity-60' : ''}`}>
              <Avatar src={comment.author?.profile?.avatar} username={comment.author?.username} size="sm" className="!bg-background" />
              <div className="min-w-0 flex-1">
                <div className="flex min-h-8 items-center justify-between gap-2">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <Link to={`/profile/${comment.author?.username}`} className="truncate rounded-chip text-sm font-semibold hover:underline">
                      @{comment.author?.username}
                    </Link>
                    <time dateTime={comment.createdAt} className="shrink-0 text-[0.8125rem] text-muted">{timeAgo(comment.createdAt)}</time>
                  </span>
                  {canDelete && (
                    <button type="button" onClick={() => remove(comment._id)} className="icon-button !h-8 !w-8 !text-muted" aria-label="Delete comment">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <RichText text={comment.content} className="text-[0.9375rem] leading-relaxed" />
              </div>
            </li>
          );
        })}
      </ul>

      <form onSubmit={submit} className="mt-4 flex items-end gap-2">
        <label htmlFor={`comment-${talk._id}`} className="sr-only">Write a comment</label>
        <textarea
          ref={inputRef}
          id={`comment-${talk._id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) submit(e);
          }}
          rows={1}
          maxLength={1000}
          placeholder="Reply with a reason"
          className="field max-h-32 min-h-11 resize-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSubmitting}
          className="icon-button !h-11 !w-11 !bg-primary !text-background hover:!bg-primary-hover"
          aria-label="Post comment"
        >
          {isSubmitting ? <Spinner size={18} className="!text-background" /> : <Send size={18} aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
};
