import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { EyeOff, Flag, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { RichText } from '@/components/feed/TalkContent';
import { Button, FormAlert, Mark, Menu, RowSkeletons } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { complaintService } from '@/services/complaintService';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { COMPLAINT_LIMITS } from '@/lib/complaints';
import { plural, timeAgo } from '@/lib/format';
import { ReasonDialog, ReportDialog } from './Dialogs';
import { PersonAvatar, PersonName } from './Person';

const CommentBox = ({ label, placeholder, initial = '', submitLabel, onSubmit, onCancel, boxRef, hasFocus = false }) => {
  const id = useId();
  const ownRef = useRef(null);
  const ref = boxRef || ownRef;
  const [text, setText] = useState(initial);
  const [problem, setProblem] = useState('');
  const { state, run, isBusy } = useSubmitState({ successFor: 0 });

  useEffect(() => {
    if (!hasFocus) return;
    ref.current.focus();
    ref.current.setSelectionRange(ref.current.value.length, ref.current.value.length);
  }, [hasFocus, ref]);

  const submit = async (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;
    setProblem('');
    try {
      const done = await run(() => onSubmit(content).then(() => true));
      if (done) setText('');
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <form onSubmit={submit} className="min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea
        ref={ref}
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && onCancel) onCancel();
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(e);
        }}
        rows={2}
        maxLength={COMPLAINT_LIMITS.comment}
        placeholder={placeholder}
        className="field max-h-60 min-h-11 resize-none [field-sizing:content]"
      />
      {problem && <div className="mt-2"><FormAlert>{problem}</FormAlert></div>}
      {(onCancel || text.trim()) && (
        <div className="mt-2 flex animate-fade items-center justify-end gap-2">
          {text.length > COMPLAINT_LIMITS.comment * 0.8 && <span className="tabular mr-auto text-sm text-muted">{text.length}/{COMPLAINT_LIMITS.comment}</span>}
          {onCancel && <Button variant="ghost" size="sm" onClick={onCancel} disabled={isBusy}>Cancel</Button>}
          <Button type="submit" size="sm" state={state} loadingLabel="Posting" disabled={!text.trim()}>{submitLabel}</Button>
        </div>
      )}
    </form>
  );
};

const Comment = ({ comment, complaint, canModerate, onChanged, onGone, onReply, signIn, children }) => {
  const isGuest = useAuthStore((s) => s.status !== 'authenticated');
  const [isEditing, setIsEditing] = useState(false);
  const [dialog, setDialog] = useState('');
  const { _id, author, content, createdAt, isMine, isByAuthor, isEdited, state } = comment;
  const isReply = Boolean(comment.parentComment);

  if (state !== 'visible') {
    return (
      <li className="py-3">
        <p className="flex items-start gap-2 text-sm text-muted">
          <EyeOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {state === 'removed' ? <span>Removed by a moderator. {comment.removedReason}</span> : 'Deleted by its writer.'}
        </p>
        {children}
      </li>
    );
  }

  const remove = async () => {
    const ok = await confirmAction({ title: 'Delete this comment?', message: 'This can’t be undone. Replies by others stay.', confirmLabel: 'Delete comment', tone: 'danger' });
    if (!ok) return;
    try {
      const { data } = await complaintService.deleteComment(complaint._id, _id);
      onGone(comment, data.keepsPlace);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const items = isMine
    ? [{ label: 'Edit', icon: Pencil, onSelect: () => setIsEditing(true) }, { label: 'Delete', icon: Trash2, onSelect: remove }]
    : [
      { label: 'Report', icon: Flag, onSelect: () => (isGuest ? signIn() : setDialog('report')) },
      canModerate && { label: 'Remove', icon: EyeOff, onSelect: () => setDialog('remove') },
    ].filter(Boolean);

  return (
    <li className="py-3">
      <article className={`flex gap-3 ${isReply ? '' : 'sm:gap-4'}`}>
        <div className={`flex shrink-0 justify-center ${isReply ? '' : 'w-10 sm:w-12'}`}><PersonAvatar person={author} size={isReply ? 'sm' : 'md'} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="flex min-w-0 max-w-full items-baseline gap-1.5 leading-snug">
                <PersonName person={author} isMine={isMine && !author} byAuthor={isByAuthor} />
                <span className="shrink-0 whitespace-nowrap text-muted"><span aria-hidden="true">· </span><time dateTime={createdAt} title={new Date(createdAt).toLocaleString()}>{timeAgo(createdAt)}</time>{isEdited && ' (edited)'}</span>
              </p>
              {isByAuthor && author && <Mark>Author</Mark>}
            </div>
            <div className="-my-2 -mr-2 shrink-0">
              <Menu label="Comment options" triggerClassName="icon-button !h-9 !w-9 !text-muted hover:!text-primary" items={items}>
                <MoreHorizontal size={18} aria-hidden="true" />
              </Menu>
            </div>
          </div>
          {isEditing ? (
            <div className="mt-2">
              <CommentBox
                label="Edit your comment"
                initial={content}
                submitLabel="Save"
                hasFocus
                onCancel={() => setIsEditing(false)}
                onSubmit={async (text) => {
                  const res = await complaintService.editComment(complaint._id, _id, text);
                  onChanged(res.data);
                  setIsEditing(false);
                }}
              />
            </div>
          ) : (
            <>
              <RichText text={content} className="mt-0.5 !leading-normal" />
              <button type="button" className="post-action -ml-2.5 mt-0.5" onClick={() => onReply(comment)}>Reply</button>
            </>
          )}
          {children}
        </div>
      </article>
      <ReportDialog isOpen={dialog === 'report'} onClose={() => setDialog('')} complaintId={complaint._id} comment={comment} />
      {canModerate && (
        <ReasonDialog
          isOpen={dialog === 'remove'}
          onClose={() => setDialog('')}
          title="Remove this comment?"
          description="Your reason takes its place, and the writer is told."
          confirmLabel="Remove comment"
          onSubmit={async (reason) => {
            const res = await complaintService.removeComment(complaint._id, _id, reason);
            onGone(res.data, true);
          }}
        />
      )}
    </li>
  );
};

const merge = (items, added) => [...items, ...added.filter((a) => !items.some((i) => i._id === a._id))];
const byAge = (a, b) => (a._id < b._id ? -1 : 1); // ids start with the time

// One comment with the replies to it, which are fetched when they are opened.
// `known` is how many there were when the last of them had been loaded.
const Thread = ({ comment, complaint, onChanged, onRemoved, onCount, ...shared }) => {
  const [replies, setReplies] = useState({ items: [], cursor: null, status: 'closed', known: 0 });
  const [answering, setAnswering] = useState(null); // the comment being replied to
  const { signIn } = shared;
  const isGuest = useAuthStore((s) => s.status !== 'authenticated');
  const unseen = comment.repliesCount - (replies.status === 'all' ? replies.known : replies.items.length);

  const load = async () => {
    const cursor = replies.cursor || undefined;
    setReplies((r) => ({ ...r, status: 'loading' }));
    try {
      const { data } = await complaintService.comments(complaint._id, { parent: comment._id, cursor });
      setReplies((r) => ({
        items: merge(data.comments, r.items).sort(byAge),
        cursor: data.nextCursor,
        status: data.nextCursor ? 'more' : 'all',
        known: comment.repliesCount,
      }));
    } catch {
      setReplies((r) => ({ ...r, status: 'error' }));
    }
  };

  const gone = (reply, keepsPlace) => {
    onCount(-1);
    if (keepsPlace) {
      setReplies((r) => ({ ...r, items: r.items.map((item) => (item._id === reply._id ? { ...item, ...(reply.state === 'visible' ? { state: 'deleted', content: '', author: null } : reply) } : item)) }));
      return;
    }
    setReplies((r) => ({ ...r, items: r.items.filter((item) => item._id !== reply._id), known: r.known - 1 }));
    const repliesCount = Math.max(0, comment.repliesCount - 1);
    // A place that was only kept for its replies goes with the last of them.
    if (comment.state === 'deleted' && repliesCount === 0) onRemoved(comment._id);
    else onChanged({ ...comment, repliesCount });
  };

  const reply = (to) => (isGuest ? signIn() : setAnswering(to));

  return (
    <Comment
      {...shared}
      comment={comment}
      complaint={complaint}
      onChanged={(updated) => onChanged({ ...comment, ...updated })}
      onGone={(removed, keepsPlace) => {
        onCount(-1);
        if (!keepsPlace) onRemoved(comment._id);
        else onChanged({ ...comment, ...(removed.state === 'visible' ? { state: 'deleted', content: '', author: null } : removed) });
      }}
      onReply={reply}
    >
      {(replies.items.length > 0 || unseen > 0 || answering) && (
        <div className="mt-1 border-l-2 border-line pl-3 sm:pl-4">
          {replies.items.length > 0 && (
            <ul>
              {replies.items.map((item) => (
                <Comment
                  key={item._id}
                  {...shared}
                  comment={item}
                  complaint={complaint}
                  onChanged={(updated) => setReplies((r) => ({ ...r, items: r.items.map((i) => (i._id === updated._id ? { ...i, ...updated } : i)) }))}
                  onGone={gone}
                  onReply={reply}
                />
              ))}
            </ul>
          )}
          {unseen > 0 && (
            <button type="button" className="post-action -ml-2.5 !font-semibold !text-primary" onClick={load} disabled={replies.status === 'loading'}>
              {replies.status === 'loading' ? 'Loading replies' : replies.status === 'error' ? 'The replies didn’t load. Try again' : replies.items.length ? 'Show more replies' : `Show ${plural(unseen, 'reply', 'replies')}`}
            </button>
          )}
          {answering && (
            <div className="py-2">
              <CommentBox
                key={answering._id}
                label="Your reply"
                placeholder="Write a reply"
                // Inside a thread, a name says who is meant.
                initial={answering.parentComment && answering.author ? `@${answering.author.username} ` : ''}
                submitLabel="Reply"
                hasFocus
                onCancel={() => setAnswering(null)}
                onSubmit={async (text) => {
                  const res = await complaintService.addComment(complaint._id, text, answering._id);
                  setReplies((r) => ({ ...r, items: [...r.items, res.data], known: r.known + 1, status: comment.repliesCount === 0 ? 'all' : r.status }));
                  onChanged({ ...comment, repliesCount: comment.repliesCount + 1 });
                  onCount(1);
                  setAnswering(null);
                }}
              />
            </div>
          )}
        </div>
      )}
    </Comment>
  );
};

// `news` goes up when somebody else has written something.
export const Comments = ({ complaint, news, canModerate, onCount, signIn, boxRef }) => {
  const user = useAuthStore((s) => s.user);
  const isGuest = useAuthStore((s) => s.status !== 'authenticated');
  const [list, setList] = useState({ items: [], cursor: null, status: 'loading' });
  const { _id, isAnonymous, isMine, commentsCount } = complaint;

  const load = useCallback(async (cursor) => {
    setList((l) => ({ ...l, status: 'loading' }));
    try {
      const { data } = await complaintService.comments(_id, { cursor });
      setList((l) => ({ items: cursor ? merge(l.items, data.comments) : data.comments, cursor: data.nextCursor, status: 'ready' }));
    } catch {
      setList((l) => ({ ...l, status: 'error' }));
    }
  }, [_id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!news) return;
    complaintService.comments(_id)
      .then(({ data }) => setList((l) => ({ ...l, items: merge(data.comments, l.items) })))
      .catch(() => {}); // what is there stays
  }, [news, _id]);

  const change = (updated) => setList((l) => ({ ...l, items: l.items.map((item) => (item._id === updated._id ? { ...item, ...updated } : item)) }));
  const drop = (id) => setList((l) => ({ ...l, items: l.items.filter((item) => item._id !== id) }));
  const isHidden = isMine && isAnonymous;

  return (
    <section id="comments" className="border-b border-line scroll-mt-(--shell-bar)" aria-labelledby="comments-title">
      <h2 id="comments-title" className="block-title text-xl">{commentsCount > 0 ? plural(commentsCount, 'comment') : 'Comments'}</h2>
      <div className="px-(--page-pad) pb-4">
        {isGuest ? (
          <p className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line px-4 py-3">
            Sign in to add what you know. <Button size="sm" variant="secondary" onClick={signIn}>Sign in</Button>
          </p>
        ) : (
          <div className="flex gap-3 sm:gap-4">
            <div className="flex w-10 shrink-0 justify-center sm:w-12"><PersonAvatar person={isHidden ? null : user} size="md" isLink={false} /></div>
            <div className="min-w-0 flex-1">
              <CommentBox
                label="Write a comment"
                placeholder="Have you seen it too? Add what you know."
                submitLabel="Comment"
                boxRef={boxRef}
                onSubmit={async (text) => {
                  const res = await complaintService.addComment(_id, text);
                  setList((l) => ({ ...l, items: [res.data, ...l.items] }));
                  onCount(1);
                }}
              />
              {isHidden && <p className="mt-1.5 text-sm text-muted">You comment here as “Anonymous author”.</p>}
            </div>
          </div>
        )}

        {list.items.length > 0 && (
          <ul className="mt-3 divide-y divide-line">
            {list.items.map((comment) => (
              <Thread key={comment._id} comment={comment} complaint={complaint} canModerate={canModerate} signIn={signIn} onChanged={change} onRemoved={drop} onCount={onCount} />
            ))}
          </ul>
        )}
        {list.status === 'loading' && <div role="status" aria-label="Loading comments" className="mt-2"><RowSkeletons count={2} /></div>}
        {list.status === 'error' && (
          <p role="alert" className="mt-4">The comments didn’t load. <button type="button" className="link" onClick={() => load(list.cursor || undefined)}>Try again</button></p>
        )}
        {list.status === 'ready' && list.items.length === 0 && <p className="mt-4 text-muted">No comments yet.</p>}
        {list.status === 'ready' && list.cursor && (
          <div className="mt-2 flex justify-center"><Button variant="secondary" size="sm" onClick={() => load(list.cursor)}>Show more comments</Button></div>
        )}
      </div>
    </section>
  );
};
