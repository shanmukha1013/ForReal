import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { CheckSquare, Copy, Download, Forward, Info, Pencil, Plus, Reply, Star, StarOff, Trash2 } from 'lucide-react';
import { sameId } from '@/lib/format';
import { Popover } from './Popover';

const EmojiPicker = lazy(() => import('./EmojiPicker'));

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const EDIT_WINDOW_MS = 15 * 60 * 1000;

const actionsFor = (message, isMine) => {
  const isText = message.type === 'text';
  const canEdit = isMine && (isText || message.content) && Date.now() - new Date(message.createdAt) < EDIT_WINDOW_MS;
  if (message.isDeleted) return [{ id: 'delete', label: 'Delete for me', icon: Trash2 }];
  return [
    { id: 'reply', label: 'Reply', icon: Reply },
    message.content && { id: 'copy', label: 'Copy', icon: Copy },
    message.media?.id && message.type !== 'voice' && { id: 'download', label: 'Download', icon: Download },
    { id: 'forward', label: 'Forward', icon: Forward },
    { id: 'star', label: message.isStarred ? 'Remove star' : 'Star', icon: message.isStarred ? StarOff : Star },
    canEdit && { id: 'edit', label: 'Edit', icon: Pencil },
    isMine && { id: 'info', label: 'Message info', icon: Info },
    { id: 'select', label: 'Select messages', icon: CheckSquare },
    { id: 'delete', label: 'Delete', icon: Trash2 },
  ].filter(Boolean);
};

export const MessageMenu = ({ message, anchor, isMine, userId, startWithPicker, onAction, onReact, onClose }) => {
  const [showPicker, setShowPicker] = useState(Boolean(startWithPicker));
  const listRef = useRef(null);
  const own = message.reactions?.find((r) => sameId(r.user, userId))?.emoji;

  useEffect(() => {
    if (!showPicker) listRef.current?.querySelector('[data-first]')?.focus({ preventScroll: true });
  }, [showPicker]);

  const onKeyDown = (e) => {
    const entries = [...listRef.current.querySelectorAll('button')];
    const index = entries.indexOf(document.activeElement);
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    entries[(index + step + entries.length) % entries.length].focus();
  };

  if (showPicker) {
    return (
      <Popover anchor={anchor} align={isMine ? 'end' : 'start'} onClose={onClose} role="presentation">
        <Suspense fallback={<div className="h-[23rem] w-[min(24rem,calc(100vw-1rem))] rounded-card border border-line bg-background shadow-float" />}>
          <EmojiPicker className="w-[min(24rem,calc(100vw-1rem))]" onPick={(emoji) => { onReact(message, emoji); onClose(); }} />
        </Suspense>
      </Popover>
    );
  }

  return (
    <Popover anchor={anchor} align={isMine ? 'end' : 'start'} onClose={onClose} label="Message actions">
      <div ref={listRef} onKeyDown={onKeyDown} className="flex flex-col gap-1.5">
        {!message.isDeleted && (
          <div className="flex items-center gap-0.5 self-start rounded-full border border-line bg-background p-1 shadow-float" role="group" aria-label="React">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitemcheckbox"
                aria-checked={own === emoji}
                aria-label={`React with ${emoji}`}
                onClick={() => { onReact(message, emoji); onClose(); }}
                className={`emoji flex h-10 w-10 items-center justify-center rounded-full text-2xl transition-transform hover:scale-125 focus-visible:scale-125 ${own === emoji ? 'bg-tint-strong' : ''}`}
              >
                {emoji}
              </button>
            ))}
            <button type="button" role="menuitem" className="icon-button !rounded-full bg-tint-strong" aria-label="More emoji" onClick={() => setShowPicker(true)}>
              <Plus size={19} strokeWidth={2.4} />
            </button>
          </div>
        )}
        <div className="w-fit min-w-52 rounded-[0.8rem] border border-line bg-background p-1 shadow-float">
          {actionsFor(message, isMine).map(({ id, label, icon: Icon }, i) => (
            <button
              key={id}
              type="button"
              role="menuitem"
              data-first={i === 0 ? '' : undefined}
              onClick={() => { onClose(); onAction(id, message); }}
              className="flex min-h-10 w-full items-center gap-3 rounded-[0.45rem] px-3 text-left text-[0.9375rem] font-medium transition-colors hover:bg-tint-strong focus-visible:bg-tint-strong focus-visible:-outline-offset-2 pointer-coarse:min-h-11"
            >
              <Icon size={17} strokeWidth={2} className="shrink-0 text-primary" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
    </Popover>
  );
};
