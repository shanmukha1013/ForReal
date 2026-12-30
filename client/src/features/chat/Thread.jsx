import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown, ArrowLeft, ArrowUp, Ban, BellOff, BellRing, CheckSquare, Copy, Eraser, Forward, MoreVertical, Search, Star, Trash2, User, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Avatar, ErrorState, Menu, Spinner } from '@/components/ui';
import { useSocket } from '@/hooks/useSocketEvent';
import { confirmAction } from '@/store/useConfirmStore';
import useChatStore from '@/store/useChatStore';
import { chatService } from '@/services/chatService';
import { displayName, sameId } from '@/lib/format';
import { clock, dayKey, dayLabel, lastSeenText, nameOf, otherPerson, senderId } from './chatFormat';
import { DeleteDialog, ForwardDialog, InfoDialog, Lightbox } from './ChatDialogs';
import { Composer } from './Composer';
import { downloadMedia } from './mediaCache';
import { MessageBubble } from './MessageBubble';
import { MessageMenu } from './MessageMenu';
import { prepareFile } from './prepareFile';
import { StagedFiles } from './StagedFiles';

const NEAR_BOTTOM = 120;
const RUN_GAP_MS = 5 * 60 * 1000; // a pause this long starts a new run with a tail

const store = () => useChatStore.getState();
const fail = (error) => toast.error(error.message);

export const Presence = ({ typing, presence }) => {
  if (typing) return <span className="font-semibold text-primary">{typing === 'recording' ? 'recording…' : 'typing…'}</span>;
  if (presence?.isOnline) return 'online';
  return lastSeenText(presence?.lastSeen);
};

const ThreadSearch = ({ conversationId, onJump, onClose }) => {
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ query: '', results: null, index: 0 });

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setState({ query: '', results: null, index: 0 });
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      chatService.search(q, { conversationId, signal: controller.signal })
        .then((results) => {
          setState({ query: q, results, index: 0 });
          if (results[0]) onJump(results[0]);
        })
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, conversationId, onJump]);

  const move = (step) => {
    const count = state.results?.length;
    if (!count) return;
    const index = (state.index + step + count) % count;
    setState((s) => ({ ...s, index }));
    onJump(state.results[index]);
  };

  return (
    <div className="flex items-center gap-1 border-b border-line bg-background px-3 py-2" role="search">
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">Search in this chat</span>
        <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') move(e.shiftKey ? -1 : 1);
            if (e.key === 'Escape') onClose();
          }}
          placeholder="Search in this chat"
          className="h-10 w-full rounded-control bg-tint-strong pl-10 pr-3 focus-visible:outline-offset-0"
        />
      </label>
      <span className="tabular min-w-20 text-center text-sm text-muted" role="status">
        {state.results && (state.results.length ? `${state.index + 1} of ${state.results.length}` : 'No matches')}
      </span>
      <button type="button" className="icon-button" onClick={() => move(1)} disabled={!state.results?.length} aria-label="Older match"><ArrowUp size={19} aria-hidden="true" /></button>
      <button type="button" className="icon-button" onClick={() => move(-1)} disabled={!state.results?.length} aria-label="Newer match"><ArrowDown size={19} aria-hidden="true" /></button>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Close search"><X size={20} aria-hidden="true" /></button>
    </div>
  );
};

const DayDivider = ({ children }) => (
  <li className="sticky top-2 z-[2] flex justify-center py-2.5">
    <span className="rounded-control bg-background px-3 py-1 text-xs font-semibold text-muted shadow-raise">{children}</span>
  </li>
);

const TypingBubble = ({ kind }) => (
  <li className="flex px-3 pt-2 sm:px-[4.5%]">
    <div className="bubble bubble-theirs" data-tail="true">
      <span className="flex h-6 items-center gap-1 px-1" aria-hidden="true">
        {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-2 w-2 rounded-full bg-sage" style={{ animationDelay: `${i * 0.16}s` }} />)}
      </span>
      <span className="sr-only">{kind === 'recording' ? 'Recording a voice message' : 'Typing'}</span>
    </div>
  </li>
);

export const Thread = ({ conversation, userId, jumpTo, onJumped, onBack }) => {
  const id = conversation._id;
  const other = otherPerson(conversation, userId);
  const thread = useChatStore((s) => s.threads[id]);
  const presence = useChatStore((s) => s.presence[other?._id]);
  const typing = useChatStore((s) => s.typing[id]);
  const [draft, setDraft] = useState(() => store().drafts[id] || '');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState({ type: null });
  const [selected, setSelected] = useState(null); // null, or the ids chosen
  const [isSearching, setIsSearching] = useState(false);
  const [staged, setStaged] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [foundId, setFoundId] = useState(null);
  const [below, setBelow] = useState({ isAway: false, count: 0 });
  const scrollRef = useRef(null);
  const composerRef = useRef(null);
  const stagedRef = useRef(staged);
  stagedRef.current = staged;
  const socket = useSocket();
  const navigate = useNavigate();

  const messages = thread?.messages;
  const status = thread?.status || 'loading';
  const name = displayName(other);

  // How many were waiting when the chat was opened: they get a divider.
  const [unreadAtOpen] = useState(conversation.unread || 0);
  const [firstUnreadId, setFirstUnreadId] = useState(null);
  const isFresh = status === 'ready' && !thread?.isStale;
  useEffect(() => {
    if (!isFresh || !unreadAtOpen || firstUnreadId) return;
    const theirs = messages.filter((m) => !sameId(senderId(m), userId));
    setFirstUnreadId(theirs[Math.max(0, theirs.length - unreadAtOpen)]?._id || null);
    // Only once, for what was unread on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFresh]);

  useEffect(() => {
    store().loadThread(id);
  }, [id]);

  // "Read" means the chat is open in a tab somebody can see.
  useEffect(() => {
    const update = () => store().setVisible(document.hidden ? null : id);
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      store().setVisible(null);
    };
  }, [id]);

  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_conversation', id);
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('leave_conversation', id);
    };
  }, [socket, id]);

  useEffect(() => () => stagedRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  // ── Scrolling ── The list is laid out from the bottom up, so it rests on the
  // newest message and older pages or photos never push the view around.
  const toBottom = useCallback((behavior = 'auto') => {
    scrollRef.current?.scrollTo({ top: 0, behavior });
    setBelow({ isAway: false, count: 0 });
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    const isAway = el.scrollTop < -NEAR_BOTTOM;
    setBelow((b) => (b.isAway === isAway ? b : { isAway, count: isAway ? b.count : 0 }));
    if (-el.scrollTop > el.scrollHeight - el.clientHeight - 500) store().loadOlder(id);
  };

  // With more unread messages than fit, reading starts at the first of them.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const divider = firstUnreadId && !jumpTo && el?.querySelector('[data-unread]');
    if (!divider) return;
    const hidden = el.getBoundingClientRect().top + 64 - divider.getBoundingClientRect().top;
    if (hidden > 0) el.scrollTop -= hidden;
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstUnreadId]);

  const last = messages?.at(-1);
  const lastKey = last?.key || last?._id;
  const previousLast = useRef(null);
  useLayoutEffect(() => {
    const before = previousLast.current;
    previousLast.current = lastKey;
    if (!lastKey || !before || before === lastKey) return;
    if (sameId(senderId(last), userId) || scrollRef.current.scrollTop > -NEAR_BOTTOM) toBottom();
    else setBelow((b) => ({ isAway: true, count: b.count + 1 }));
  }, [lastKey, last, userId, toBottom]);

  const jump = useCallback(async (target) => {
    const find = () => scrollRef.current?.querySelector(`[data-message="${target._id}"]`);
    // Older pages are fetched until the message is there.
    for (let i = 0; i < 40 && !find(); i += 1) {
      const state = store().threads[id];
      if (!state?.cursor || (state.messages[0] && !state.messages[0].isLocal && state.messages[0]._id < target._id)) break;
      if (!(await store().loadOlder(id))) break;
      await new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 30)); });
    }
    const row = find();
    if (!row) {
      toast('That message is no longer here.');
      return;
    }
    row.scrollIntoView({ block: 'center' });
    setFoundId(null);
    requestAnimationFrame(() => setFoundId(target._id));
  }, [id]);

  useEffect(() => {
    if (!foundId) return undefined;
    const timer = setTimeout(() => setFoundId(null), 1700);
    return () => clearTimeout(timer);
  }, [foundId]);

  useEffect(() => {
    if (!jumpTo || !isFresh) return;
    jump(jumpTo);
    onJumped();
  }, [jumpTo, isFresh, jump, onJumped]);

  // ── Typing ──
  const typingState = useRef({ sentAt: 0, timer: null });
  const stopTyping = useCallback(() => {
    const t = typingState.current;
    clearTimeout(t.timer);
    if (t.sentAt) socket?.emit('stop_typing', { conversationId: id });
    t.sentAt = 0;
  }, [socket, id]);
  const onTyping = useCallback((isRecording) => {
    const t = typingState.current;
    if (Date.now() - t.sentAt > 2500 || isRecording) {
      socket?.emit('typing', { conversationId: id, isRecording });
      t.sentAt = Date.now();
    }
    clearTimeout(t.timer);
    t.timer = setTimeout(stopTyping, 3000);
  }, [socket, id, stopTyping]);
  useEffect(() => stopTyping, [stopTyping]);

  // ── Sending ──
  const changeDraft = (text) => {
    setDraft(text);
    if (!editing) store().setDraft(id, text);
  };

  const stopEditing = () => {
    setEditing(null);
    setDraft(store().drafts[id] || '');
  };

  const send = (text) => {
    stopTyping();
    if (editing) {
      const message = editing;
      setEditing(null);
      setDraft(store().drafts[id] || '');
      if (text !== message.content) store().edit(message, text).catch(fail);
      return;
    }
    changeDraft('');
    setReplyTo(null);
    // A failed message stays in the thread with a "Try again" of its own.
    store().send({ conversationId: id, content: text, replyTo }).catch(() => {});
    toBottom();
  };

  const sendVoice = ({ file, meta }) => {
    stopTyping();
    store().send({ conversationId: id, file, meta, localUrl: URL.createObjectURL(file), replyTo }).catch(() => {});
    setReplyTo(null);
    toBottom();
  };

  const stage = async (files) => {
    const room = 10 - stagedRef.current.length;
    if (files.length > room) toast('You can send ten files at a time.');
    for (const file of files.slice(0, room)) {
      try {
        const prepared = await prepareFile(file);
        setStaged((list) => [...list, prepared]);
      } catch (error) {
        fail(error);
      }
    }
  };

  const sendStaged = async (caption) => {
    const files = staged;
    setStaged([]);
    setReplyTo(null);
    toBottom();
    // One after the other, so they arrive in the order they were chosen.
    for (const [i, { file, meta, url }] of files.entries()) {
      await store().send({ conversationId: id, file, meta, localUrl: url, content: i === 0 ? caption : '', replyTo: i === 0 ? replyTo : null }).catch(() => {});
    }
  };

  const cancelStaged = () => {
    staged.forEach((f) => URL.revokeObjectURL(f.url));
    setStaged([]);
  };

  // ── Actions on messages ── Kept in a ref so that the callbacks handed to
  // every bubble never change.
  const handlers = useRef({});
  handlers.current = {
    reply: (m) => { setEditing(null); setReplyTo(m); },
    edit: (m) => { setReplyTo(null); setEditing(m); setDraft(m.content); },
    copy: (m) => navigator.clipboard.writeText(m.content).then(() => toast('Copied'), () => toast.error('Your browser didn’t allow copying.')),
    download: (m) => downloadMedia(m.media).catch(fail),
    forward: (m) => setDialog({ type: 'forward', messages: [m] }),
    delete: (m) => setDialog({ type: 'delete', messages: [m] }),
    info: (m) => setDialog({ type: 'info', message: m }),
    view: (m) => setDialog({ type: 'view', message: m }),
    star: (m) => store().star(m, !m.isStarred).catch(fail),
    select: (m) => setSelected([m._id]),
    toggle: (m) => setSelected((list) => (list.includes(m._id) ? list.filter((x) => x !== m._id) : [...list, m._id])),
    jump,
    resend: (m) => store().resend(m).catch(fail),
    discard: (m) => store().discard(m),
  };
  const onAction = useCallback((type, message, extra) => handlers.current[type]?.(message, extra), []);
  const onReact = useCallback((message, emoji) => store().react(message, emoji).catch(fail), []);
  const onOpenMenu = useCallback((message, anchor, startWithPicker) => setMenu({ message, anchor, startWithPicker }), []);
  const closeDialog = useCallback(() => setDialog({ type: null }), []);

  const deleteMessages = async (scope) => {
    const { messages: list } = dialog;
    closeDialog();
    setSelected(null);
    try {
      await Promise.all(list.map((m) => store().remove(m, scope)));
    } catch (error) {
      fail(error);
    }
  };

  const chosen = selected ? (messages || []).filter((m) => selected.includes(m._id)) : [];

  const toggleMute = () => store().updateConversation(id, { isMuted: !conversation.isMuted }).catch(fail);
  const clearChat = async () => {
    const ok = await confirmAction({ title: 'Clear this chat?', message: `The messages disappear for you. ${name} keeps theirs.`, confirmLabel: 'Clear chat' });
    if (ok) store().clear(id, { keep: true }).catch(fail);
  };
  const deleteChat = async () => {
    const ok = await confirmAction({ title: 'Delete this chat?', message: `It disappears from your list. ${name} keeps theirs.`, confirmLabel: 'Delete chat' });
    if (!ok) return;
    store().clear(id, { keep: false }).then(onBack, fail);
  };
  const toggleBlock = async () => {
    if (!conversation.isBlocked) {
      const ok = await confirmAction({ title: `Block ${name}?`, message: 'Neither of you will be able to send messages in this chat, or see when the other is online.', confirmLabel: 'Block' });
      if (!ok) return;
    }
    store().setBlocked(id, other._id, !conversation.isBlocked).catch(fail);
  };

  const menuItems = [
    { label: 'View profile', icon: User, onSelect: () => navigate(`/profile/${other?.username}`) },
    { label: 'Search in chat', icon: Search, onSelect: () => setIsSearching(true) },
    { label: 'Select messages', icon: CheckSquare, onSelect: () => setSelected([]) },
    { label: conversation.isMuted ? 'Unmute' : 'Mute', icon: conversation.isMuted ? BellRing : BellOff, onSelect: toggleMute },
    { label: 'Clear chat', icon: Eraser, onSelect: clearChat },
    { label: conversation.isBlocked ? 'Unblock' : 'Block', icon: Ban, onSelect: toggleBlock },
    { label: 'Delete chat', icon: Trash2, onSelect: deleteChat },
  ];

  const rows = useMemo(() => {
    const list = [];
    (messages || []).forEach((m, i) => {
      const previous = messages[i - 1];
      const isNewDay = !previous || dayKey(previous.createdAt) !== dayKey(m.createdAt);
      if (isNewDay) list.push({ type: 'day', key: `day-${dayKey(m.createdAt)}`, value: m.createdAt });
      if (m._id === firstUnreadId) list.push({ type: 'unread', key: 'unread' });
      const startsRun = isNewDay || m._id === firstUnreadId
        || senderId(previous) !== senderId(m)
        || new Date(m.createdAt) - new Date(previous.createdAt) > RUN_GAP_MS;
      list.push({ type: 'message', key: m.key || m._id, message: m, hasTail: startsRun });
    });
    return list;
  }, [messages, firstUnreadId]);

  const headerStatus = <Presence typing={typing} presence={presence} />;

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragEnter={(e) => e.dataTransfer.types.includes('Files') && setIsDragging(true)}
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setIsDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setIsDragging(false);
        stage([...e.dataTransfer.files]);
      }}
    >
      {selected ? (
        <header className="flex h-(--shell-bar) shrink-0 items-center gap-1 border-b border-line bg-background px-2 sm:px-4" aria-label="Selected messages">
          <button type="button" onClick={() => setSelected(null)} className="icon-button" aria-label="Stop selecting"><X size={21} aria-hidden="true" /></button>
          <span className="tabular flex-1 pl-2 font-semibold" role="status">{selected.length} selected</span>
          {[
            { label: 'Copy', icon: Copy, run: () => { handlers.current.copy({ content: chosen.map((m) => m.content).filter(Boolean).join('\n') }); setSelected(null); } },
            { label: 'Star', icon: Star, run: () => { chosen.filter((m) => !m.isDeleted).forEach((m) => store().star(m, true).catch(fail)); setSelected(null); } },
            { label: 'Forward', icon: Forward, run: () => { setDialog({ type: 'forward', messages: chosen.filter((m) => !m.isDeleted) }); setSelected(null); } },
            { label: 'Delete', icon: Trash2, run: () => setDialog({ type: 'delete', messages: chosen }) },
          ].map(({ label, icon: Icon, run }) => (
            <button key={label} type="button" onClick={run} disabled={!chosen.length} className="icon-button" aria-label={`${label} selected messages`} title={label}>
              <Icon size={20} aria-hidden="true" />
            </button>
          ))}
        </header>
      ) : (
        <header className="flex h-(--shell-bar) shrink-0 items-center gap-1.5 border-b border-line bg-background px-2 sm:px-4">
          <button type="button" onClick={onBack} className="icon-button md:!hidden" aria-label="Back to chats"><ArrowLeft size={22} aria-hidden="true" /></button>
          <Link to={`/profile/${other?.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-control">
            <Avatar src={other?.profile?.avatar} username={other?.username} size="md" />
            <span className="min-w-0">
              <span className="block truncate text-[1.0625rem] font-bold leading-tight">{name}</span>
              <span className="block truncate text-sm text-muted" aria-live="polite">{headerStatus}</span>
            </span>
          </Link>
          <button type="button" onClick={() => setIsSearching((v) => !v)} className="icon-button max-sm:hidden" aria-label="Search in this chat" aria-expanded={isSearching}><Search size={20} aria-hidden="true" /></button>
          <Menu items={menuItems} label="Chat options"><MoreVertical size={21} aria-hidden="true" /></Menu>
        </header>
      )}

      {isSearching && <ThreadSearch conversationId={id} onJump={jump} onClose={() => setIsSearching(false)} />}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="chat-wallpaper flex h-full flex-col-reverse overflow-y-auto overscroll-contain"
          role="region"
          aria-label={`Messages with ${name}`}
          tabIndex={0}
        >
          {status === 'loading' ? (
            <div className="flex flex-1 items-center justify-center"><span className="rounded-full bg-background p-3 shadow-raise"><Spinner size={26} label="Loading messages" /></span></div>
          ) : status === 'error' ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <ErrorState title="The messages didn’t load" onRetry={() => store().loadThread(id)} className="rounded-card bg-background shadow-raise" />
            </div>
          ) : (
            <ol className="pb-3 pt-2">
              {thread.isLoadingOlder && <li className="flex justify-center py-3"><Spinner size={22} label="Loading older messages" /></li>}
              {!thread.cursor && (
                <li className="mx-auto max-w-md px-6 pb-2 pt-4 text-center">
                  <span className="inline-block rounded-control bg-ivory px-4 py-2 text-sm text-text shadow-raise">
                    This is the start of your chat with {name}. Only the two of you can open it on ForReal.
                  </span>
                </li>
              )}
              {rows.map((row) => {
                if (row.type === 'day') return <DayDivider key={row.key}>{dayLabel(row.value)}</DayDivider>;
                if (row.type === 'unread') {
                  return (
                    <li key={row.key} data-unread className="my-2 flex justify-center bg-background/70 py-1.5">
                      <span className="rounded-full bg-background px-3.5 py-1 text-xs font-bold text-primary shadow-raise">
                        {unreadAtOpen === 1 ? '1 unread message' : `${unreadAtOpen} unread messages`}
                      </span>
                    </li>
                  );
                }
                const { message } = row;
                return (
                  <MessageBubble
                    key={row.key}
                    message={message}
                    hasTail={row.hasTail}
                    isMine={sameId(senderId(message), userId)}
                    userId={userId}
                    other={other}
                    isSelecting={Boolean(selected)}
                    isSelected={Boolean(selected?.includes(message._id))}
                    isFound={foundId === message._id}
                    onOpenMenu={onOpenMenu}
                    onAction={onAction}
                    onReact={onReact}
                  />
                );
              })}
              {!messages.length && !typing && (
                <li className="flex justify-center pt-3">
                  <button type="button" onClick={() => send('👋')} className="flex flex-col items-center gap-1 rounded-card bg-background px-8 py-5 shadow-raise transition-transform active:scale-95">
                    <span className="emoji text-5xl">👋</span>
                    <span className="mt-1 font-semibold text-primary">Say hello to {name}</span>
                  </button>
                </li>
              )}
              {typing && <TypingBubble kind={typing} />}
            </ol>
          )}
        </div>

        {below.isAway && (
          <button
            type="button"
            onClick={() => toBottom('smooth')}
            className="absolute bottom-4 right-4 z-[4] flex h-11 w-11 animate-fade items-center justify-center rounded-full bg-background text-primary shadow-float"
            aria-label={below.count ? `Newest messages, ${below.count} new` : 'Newest messages'}
          >
            <ArrowDown size={21} aria-hidden="true" />
            {below.count > 0 && <span className="tabular absolute -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-background">{below.count}</span>}
          </button>
        )}
      </div>

      {conversation.isBlocked ? (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line bg-tint px-4 py-3.5 text-center">
          <span className="text-muted">You blocked {name}.</span>
          <button type="button" className="link" onClick={toggleBlock}>Unblock</button>
        </div>
      ) : (
        <Composer
          ref={composerRef}
          value={draft}
          onChange={changeDraft}
          onSend={send}
          onVoice={sendVoice}
          onFiles={stage}
          onTyping={onTyping}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          editing={editing}
          onCancelEdit={stopEditing}
          userId={userId}
          other={other}
        />
      )}

      {isDragging && (
        <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-card border-2 border-dashed border-primary bg-background text-xl font-bold text-primary">Drop files to send them to {name}</div>
      )}
      {staged.length > 0 && (
        <StagedFiles
          files={staged}
          onAdd={stage}
          onRemove={(f) => { URL.revokeObjectURL(f.url); setStaged((list) => list.filter((x) => x !== f)); }}
          onCancel={cancelStaged}
          onSend={sendStaged}
        />
      )}

      {menu && (
        <MessageMenu
          message={menu.message}
          anchor={menu.anchor}
          startWithPicker={menu.startWithPicker}
          isMine={sameId(senderId(menu.message), userId)}
          userId={userId}
          onAction={onAction}
          onReact={onReact}
          onClose={() => setMenu(null)}
        />
      )}
      <DeleteDialog messages={dialog.type === 'delete' ? dialog.messages : null} userId={userId} onClose={closeDialog} onDelete={deleteMessages} />
      <ForwardDialog messages={dialog.type === 'forward' ? dialog.messages : null} userId={userId} onClose={closeDialog} />
      <InfoDialog message={dialog.type === 'info' ? (messages || []).find((m) => m._id === dialog.message._id) || dialog.message : null} onClose={closeDialog} />
      <Lightbox message={dialog.type === 'view' ? dialog.message : null} title={dialog.message ? nameOf(dialog.message.sender?.username ? dialog.message.sender : other, userId) : ''} onClose={closeDialog} />
      <span className="sr-only" aria-live="polite">{last && !sameId(senderId(last), userId) && !last.isDeleted ? `${name}, ${clock(last.createdAt)}: ${last.content}` : ''}</span>
    </div>
  );
};
