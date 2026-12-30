import React, { useRef } from 'react';
import { Check, ChevronDown, Download, FileText, Forward, Smile, Star } from 'lucide-react';
import { Spinner } from '@/components/ui';
import { sameId } from '@/lib/format';
import { clock, emojiCount, fileKind, fileSize, nameOf, plainText, senderId, summarize } from './chatFormat';
import { downloadMedia } from './mediaCache';
import { MediaImage } from './MediaImage';
import { MessageText } from './MessageText';
import { KindIcon, Ticks } from './Ticks';
import { VoiceNote } from './VoiceNote';

const LONG_PRESS_MS = 420;
const SWIPE_REPLY = 56;

export const Quote = ({ message, userId, other, onOpen, className = '' }) => {
  const { kind, text } = summarize(message, userId);
  const author = sameId(senderId(message), userId) ? 'You' : nameOf(other, userId);
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag
      type={onOpen ? 'button' : undefined}
      onClick={onOpen}
      className={`block w-full rounded-[0.5rem] bg-text/8 px-2.5 py-1.5 text-left text-sm ${className}`}
    >
      <span className="block font-bold text-primary">{author}</span>
      <span className="line-clamp-2 [overflow-wrap:anywhere]">
        {kind && <span className="mr-1 inline-flex translate-y-0.5"><KindIcon kind={kind} size={13} /></span>}
        {plainText(text)}
      </span>
    </Tag>
  );
};

const Reactions = ({ reactions, userId, other, onToggle }) => {
  const groups = new Map();
  reactions.forEach(({ user, emoji }) => groups.set(emoji, [...(groups.get(emoji) || []), user]));
  const own = reactions.find((r) => sameId(r.user, userId))?.emoji;
  const who = reactions.map((r) => `${sameId(r.user, userId) ? 'You' : nameOf(other, userId)} ${r.emoji}`).join(', ');
  return (
    <button
      type="button"
      onClick={() => onToggle(own || reactions[0].emoji)}
      title={who}
      aria-label={`Reactions: ${who}. ${own ? 'Remove yours' : 'React the same'}`}
      className="absolute -bottom-4 left-2 z-[1] flex h-7 items-center gap-0.5 rounded-full border border-line bg-background px-1.5 shadow-raise"
    >
      {[...groups.keys()].map((emoji) => <span key={emoji} className="emoji text-[1.05rem]">{emoji}</span>)}
      {reactions.length > 1 && <span className="tabular pl-0.5 text-xs font-semibold text-muted">{reactions.length}</span>}
    </button>
  );
};

const DocumentCard = ({ media }) => {
  const [isBusy, setIsBusy] = React.useState(false);
  const open = async () => {
    setIsBusy(true);
    try {
      await downloadMedia(media);
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={open}
      disabled={!media.id || isBusy}
      className="flex w-[min(20rem,64vw)] items-center gap-3 rounded-[0.5rem] bg-text/8 px-3 py-2.5 text-left"
      aria-label={`Download ${media.name || 'document'}`}
    >
      <FileText size={28} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{media.name || 'Document'}</span>
        <span className="block text-xs text-muted">{fileKind(media.name)}, {fileSize(media.size)}</span>
      </span>
      {isBusy ? <Spinner size={18} label="Downloading" /> : <Download size={19} className="shrink-0 text-primary" aria-hidden="true" />}
    </button>
  );
};

const Meta = ({ message, isMine, onImage }) => (
  <span className={`flex items-center gap-1 whitespace-nowrap text-[0.7rem] leading-none ${onImage ? 'rounded-full bg-text/70 px-1.5 py-1 text-background [&_.text-primary]:text-ivory [&_svg]:text-background' : 'text-text/75'}`}>
    {message.isStarred && <Star size={11} fill="currentColor" aria-label="Starred" />}
    {message.isEdited && <span>Edited</span>}
    <time dateTime={message.createdAt}>{clock(message.createdAt)}</time>
    {isMine && <Ticks message={message} size={15} />}
  </span>
);

// In rem: room for the time ("11:25 AM" or "11:25"), the ticks and the marks.
const metaWidth = (message, isMine) =>
  0.7 + clock(message.createdAt).length * 0.42 + (isMine ? 1.3 : 0) + (message.isEdited ? 2.4 : 0) + (message.isStarred ? 0.95 : 0);

/*
 * One message. Everything it can do is reported through three callbacks that
 * never change, so typing or a new message does not redraw the old ones.
 */
export const MessageBubble = React.memo(({
  message, isMine, hasTail, userId, other, isSelecting, isSelected, isFound,
  onOpenMenu, onAction, onReact,
}) => {
  const bubbleRef = useRef(null);
  const touch = useRef(null);
  const wasHeld = useRef(false);
  const { media, type, isDeleted, content } = message;
  const isPicture = !isDeleted && (type === 'image' || type === 'gif') && media;
  const bigEmoji = !isDeleted && type === 'text' && !message.replyTo ? emojiCount(content) : 0;
  const summary = isDeleted ? summarize(message, userId) : null;
  const canAct = !message.isLocal;

  const openMenu = (startWithPicker = false) => {
    if (canAct) onOpenMenu(message, bubbleRef.current.getBoundingClientRect(), startWithPicker);
  };

  // Touch: hold to open the menu, pull right to reply.
  const onTouchStart = (e) => {
    if (isSelecting || !canAct || e.touches.length > 1) return;
    wasHeld.current = false;
    const { clientX: x, clientY: y } = e.touches[0];
    touch.current = { x, y, dx: 0, timer: setTimeout(() => {
      touch.current = null;
      wasHeld.current = true;
      navigator.vibrate?.(12);
      openMenu();
    }, LONG_PRESS_MS) };
  };
  const onTouchMove = (e) => {
    const t = touch.current;
    if (!t) return;
    const dx = e.touches[0].clientX - t.x;
    const dy = e.touches[0].clientY - t.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(t.timer);
    if (Math.abs(dy) > 24 && !t.isSwiping) {
      touch.current = null;
      bubbleRef.current.style.transform = '';
      return;
    }
    if (dx > 12) {
      t.isSwiping = true;
      t.dx = Math.min(dx - 12, 72);
      bubbleRef.current.style.transform = `translateX(${t.dx}px)`;
    }
  };
  const onTouchEnd = (e) => {
    // Lifting the finger must not press whatever part of the menu is under it.
    if (wasHeld.current && e.cancelable) e.preventDefault();
    wasHeld.current = false;
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    clearTimeout(t.timer);
    bubbleRef.current.style.transform = '';
    if (t.dx > SWIPE_REPLY && !isDeleted) onAction('reply', message);
  };

  const text = !isDeleted && content && (
    <p className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${bigEmoji && bigEmoji <= 3 ? `emoji pb-3 pr-1 ${['', 'text-[3.4rem]', 'text-[2.8rem]', 'text-[2.3rem]'][bigEmoji]}` : 'leading-[1.4]'} ${media ? 'px-1 pt-1.5' : ''} ${isPicture ? 'w-0 min-w-full' : ''}`}>
      {bigEmoji && bigEmoji <= 3 ? content.trim() : <MessageText>{content}</MessageText>}
      {/* Keeps the last line clear of the time in the corner. */}
      <span aria-hidden="true" className="inline-block h-1" style={{ width: `${metaWidth(message, isMine)}rem` }} />
    </p>
  );

  return (
    <li
      data-message={message._id}
      className={`group/row relative flex items-center gap-2 px-3 sm:px-[4.5%] ${hasTail ? 'pt-2' : 'pt-[3px]'} ${message.isFailed ? 'pb-10' : message.reactions?.length ? 'pb-4' : ''} ${isMine ? 'justify-end' : 'justify-start'} ${isFound ? 'message-found' : ''} ${isSelected ? 'bg-sage/30' : ''}`}
      onDoubleClick={(e) => {
        if (canAct && !isSelecting && !isDeleted && !bubbleRef.current.contains(e.target)) onAction('reply', message);
      }}
    >
      {isSelecting && canAct && (
        <button
          type="button"
          role="checkbox"
          aria-checked={isSelected}
          aria-label={`Select message: ${summarize(message, userId).text.slice(0, 60)}`}
          onClick={() => onAction('toggle', message)}
          className="absolute inset-0 z-[3] flex items-center pl-3 focus-visible:-outline-offset-2"
        >
          <span className={`flex h-5 w-5 items-center justify-center rounded-chip border-2 ${isSelected ? 'border-primary bg-primary text-background' : 'border-line-strong bg-background'}`}>
            {isSelected && <Check size={13} strokeWidth={3.5} aria-hidden="true" />}
          </span>
        </button>
      )}

      {isMine && canAct && !isDeleted && <ReactButton onClick={() => openMenu(true)} />}

      <div
        ref={bubbleRef}
        data-tail={hasTail}
        className={`bubble transition-transform duration-(--dur-state) ${isMine ? 'bubble-mine' : 'bubble-theirs'} ${isPicture ? '!p-1' : ''}`}
        onContextMenu={(e) => {
          if (!canAct || isSelecting || e.target.closest('a, input')) return;
          e.preventDefault();
          openMenu();
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <span className="sr-only">{isMine ? 'You' : nameOf(other, userId)}: </span>
        {message.isForwarded && (
          <p className="mb-0.5 flex items-center gap-1 text-xs italic text-muted"><Forward size={12} aria-hidden="true" /> Forwarded</p>
        )}
        {message.replyTo && (
          <Quote message={message.replyTo} userId={userId} other={other} className={`mb-1 ${isPicture ? '!w-0 min-w-full' : ''}`} onOpen={() => onAction('jump', message.replyTo)} />
        )}

        {isPicture && <MediaImage media={media} alt={content || 'photo'} onOpen={(url) => onAction('view', message, url)} />}
        {!isDeleted && type === 'voice' && media && <VoiceNote media={media} isMine={isMine} />}
        {!isDeleted && type === 'document' && media && <div className={content ? '' : 'pb-4'}><DocumentCard media={media} /></div>}
        {isDeleted && (
          <p className="flex items-center gap-1.5 italic text-muted" style={{ paddingRight: '3.4rem' }}>
            <KindIcon kind="deleted" /> {summary.text}
          </p>
        )}
        {text}

        <span className={`absolute ${isPicture && !content ? 'bottom-2.5 right-2.5' : 'bottom-1.5 right-2'}`}>
          <Meta message={message} isMine={isMine} onImage={isPicture && !content} />
        </span>

        {message.isLocal && media && !message.isFailed && isPicture && (
          <span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-background p-2 shadow-raise"><Spinner size={22} label="Sending" /></span></span>
        )}

        {canAct && !isSelecting && (
          <button
            type="button"
            onClick={() => openMenu()}
            aria-label="Message actions"
            aria-haspopup="menu"
            className={`absolute right-1 top-1 z-[2] flex h-7 w-7 items-center justify-center rounded-full text-primary opacity-0 transition-opacity focus-visible:opacity-100 group-hover/row:opacity-100 pointer-coarse:hidden ${isPicture ? 'bg-background shadow-raise' : isMine ? 'bg-[color-mix(in_srgb,var(--color-sage)_38%,var(--color-background))]' : 'bg-background'}`}
          >
            <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
        {message.reactions?.length > 0 && (
          <Reactions reactions={message.reactions} userId={userId} other={other} onToggle={(emoji) => onReact(message, emoji)} />
        )}
      </div>

      {!isMine && canAct && !isDeleted && <ReactButton onClick={() => openMenu(true)} />}

      {message.isFailed && (
        <span className="absolute bottom-0.5 right-3 z-[1] flex gap-1 rounded-control bg-background px-1 text-sm shadow-raise sm:right-[4.5%]" role="alert">
          <span className="self-center pl-2 font-medium">Not sent.</span>
          <button type="button" className="action !min-h-8 !text-primary" onClick={() => onAction('resend', message)}>Try again</button>
          <button type="button" className="action !min-h-8" onClick={() => onAction('discard', message)}>Delete</button>
        </span>
      )}
    </li>
  );
});
MessageBubble.displayName = 'MessageBubble';

const ReactButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="React to message"
    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted opacity-0 shadow-raise transition-opacity hover:text-primary focus-visible:opacity-100 group-hover/row:opacity-100 pointer-coarse:hidden"
  >
    <Smile size={19} aria-hidden="true" />
  </button>
);
