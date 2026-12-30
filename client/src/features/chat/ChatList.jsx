import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive, ArchiveRestore, ArrowLeft, BellOff, BellRing, ChevronDown, Mail, MailOpen, MessageSquarePlus, MoreVertical, Pin, PinOff, Search, Star, Trash2, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Avatar, ErrorState, Menu, RowSkeletons, Spinner } from '@/components/ui';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { chatService } from '@/services/chatService';
import { confirmAction } from '@/store/useConfirmStore';
import useChatStore from '@/store/useChatStore';
import { displayName, sameId } from '@/lib/format';
import { contactsQuery } from '@/lib/queries';
import { listTime, nameOf, otherPerson, plainText, senderId, summarize } from './chatFormat';
import { KindIcon, Ticks } from './Ticks';

const store = () => useChatStore.getState();
const fail = (error) => toast.error(error.message);

const OnlineAvatar = ({ person, isOnline }) => (
  <span className="relative shrink-0">
    <Avatar src={person?.profile?.avatar} username={person?.username} size="lg" />
    {isOnline && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-background bg-primary"><span className="sr-only">online</span></span>}
  </span>
);

const ChatRow = ({ conversation, isActive, userId, onSelect }) => {
  const other = otherPerson(conversation, userId);
  const isOnline = useChatStore((s) => s.presence[other?._id]?.isOnline);
  const typing = useChatStore((s) => s.typing[conversation._id]);
  const draft = useChatStore((s) => s.drafts[conversation._id]);
  const { lastMessage: last, unread, isPinned, isMuted, isArchived, _id: id } = conversation;
  const { kind, text } = summarize(last, userId);
  const isMine = last && sameId(senderId(last), userId);
  const hasUnread = unread > 0 && !isActive;
  const change = (changes) => () => store().updateConversation(id, changes).catch(fail);

  const remove = async () => {
    const ok = await confirmAction({ title: 'Delete this chat?', message: `It disappears from your list. ${displayName(other)} keeps theirs.`, confirmLabel: 'Delete chat' });
    if (ok) store().clear(id, { keep: false }).catch(fail);
  };

  const items = [
    { label: isArchived ? 'Unarchive' : 'Archive', icon: isArchived ? ArchiveRestore : Archive, onSelect: change({ isArchived: !isArchived }) },
    { label: isPinned ? 'Unpin' : 'Pin to top', icon: isPinned ? PinOff : Pin, onSelect: change({ isPinned: !isPinned }) },
    { label: isMuted ? 'Unmute' : 'Mute', icon: isMuted ? BellRing : BellOff, onSelect: change({ isMuted: !isMuted }) },
    unread > 0
      ? { label: 'Mark as read', icon: MailOpen, onSelect: () => store().markRead(id) }
      : { label: 'Mark as unread', icon: Mail, onSelect: change({ isUnread: true }) },
    { label: 'Delete chat', icon: Trash2, onSelect: remove },
  ];

  return (
    <li className="group/chat relative">
      <button
        type="button"
        onClick={() => onSelect(id)}
        aria-current={isActive ? 'true' : undefined}
        className={`flex w-full items-center gap-3.5 rounded-control px-3 py-3 text-left transition-colors focus-visible:-outline-offset-2 ${isActive ? 'bg-tint-strong' : 'hover:bg-tint'}`}
      >
        <OnlineAvatar person={other} isOnline={isOnline} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[1.0625rem] font-semibold">{displayName(other)}</span>
            {last && <time dateTime={last.createdAt} className={`shrink-0 text-xs ${hasUnread ? 'font-bold text-primary' : 'text-muted'}`}>{listTime(last.createdAt)}</time>}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <span className={`flex min-w-0 flex-1 items-center gap-1 text-[0.9375rem] ${hasUnread ? 'font-semibold text-text' : 'text-muted'}`}>
              {typing ? <span className="font-semibold text-primary">{typing === 'recording' ? 'recording…' : 'typing…'}</span>
                : draft?.trim() && !isActive ? <span className="truncate"><span className="font-semibold text-primary">Draft:</span> {plainText(draft)}</span>
                  : (
                    <>
                      {isMine && <Ticks message={last} />}
                      <KindIcon kind={kind} />
                      <span className="truncate">{last ? plainText(text) : 'No messages yet'}</span>
                    </>
                  )}
            </span>
            {isMuted && <BellOff size={15} className="shrink-0 text-muted" aria-label="Muted" />}
            {isPinned && <Pin size={15} className="shrink-0 text-muted" aria-label="Pinned" />}
            {hasUnread && (
              <span className={`tabular inline-flex h-[1.35rem] min-w-[1.35rem] shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold ${isMuted ? 'bg-tint-strong text-primary' : 'bg-primary text-background'}`}>
                {unread}<span className="sr-only"> unread</span>
              </span>
            )}
            {/* Leaves room for the menu button, which sits above this row. */}
            <span className="w-0 transition-[width] group-focus-within/chat:w-7 group-hover/chat:w-7 pointer-coarse:w-7" aria-hidden="true" />
          </span>
        </span>
      </button>
      <span className="absolute bottom-2 right-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover/chat:opacity-100 pointer-coarse:opacity-100">
        <Menu items={items} label={`Options for ${displayName(other)}`} triggerClassName="flex h-8 w-8 items-center justify-center rounded-full text-primary hover:bg-background">
          <ChevronDown size={18} strokeWidth={2.3} aria-hidden="true" />
        </Menu>
      </span>
    </li>
  );
};

const PanelHeader = ({ title, onBack }) => (
  <div className="flex h-16 shrink-0 items-center gap-2 px-3">
    <button type="button" onClick={onBack} className="icon-button" aria-label="Back to chats"><ArrowLeft size={21} aria-hidden="true" /></button>
    <h2 className="text-xl">{title}</h2>
  </div>
);

const SearchBox = ({ value, onChange, placeholder, autoFocus }) => (
  <label className="relative mx-3 block">
    <span className="sr-only">{placeholder}</span>
    <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
    <input
      type="search"
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Escape' && value && onChange('')}
      placeholder={placeholder}
      autoComplete="off"
      className="h-11 w-full rounded-full bg-tint-strong pl-11 pr-10 text-base focus-visible:outline-offset-0"
    />
    {value && (
      <button type="button" onClick={() => onChange('')} className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full text-primary" aria-label="Clear search">
        <X size={17} aria-hidden="true" />
      </button>
    )}
  </label>
);

const PersonRow = ({ person, onOpen, isBusy }) => (
  <li>
    <button type="button" onClick={() => onOpen(person)} disabled={isBusy} className="flex w-full items-center gap-3.5 rounded-control px-3 py-2.5 text-left hover:bg-tint focus-visible:-outline-offset-2">
      <Avatar src={person.profile?.avatar} username={person.username} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1.0625rem] font-semibold">{displayName(person)}</span>
        <span className="block truncate text-sm text-muted">{person.bio || person.profile?.bio || `@${person.username}`}</span>
      </span>
      {isBusy && <Spinner size={18} label="Opening chat" />}
    </button>
  </li>
);

const GroupTitle = ({ children }) => <h3 className="px-3 pb-1 pt-4 text-sm font-bold tracking-normal">{children}</h3>;

const useOpenChat = (onOpened) => {
  const [busyId, setBusyId] = useState(null);
  const open = async (person) => {
    setBusyId(person._id);
    try {
      onOpened(await store().openWith(person._id));
    } catch (error) {
      fail(error);
    }
    setBusyId(null);
  };
  return { open, busyId };
};

// While the list is short, the people somebody could write to next.
const PeopleToWrite = ({ conversations, userId, onOpened }) => {
  const { data } = useCachedQuery(contactsQuery(), { freshFor: 60000 });
  const { open, busyId } = useOpenChat(onOpened);
  const inList = new Set(conversations.map((c) => otherPerson(c, userId)?._id));
  const people = [...(data?.known || []), ...(data?.others || [])].filter((p) => !inList.has(p._id)).slice(0, 8);
  if (!people.length) return null;
  return (
    <section className="mt-3 border-t border-line">
      <GroupTitle>Start a chat with</GroupTitle>
      <ul>{people.map((p) => <PersonRow key={p._id} person={p} onOpen={open} isBusy={busyId === p._id} />)}</ul>
    </section>
  );
};

export const NewChat = ({ userId, onBack, onOpened }) => {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const { open, busyId } = useOpenChat(onOpened);
  const contacts = useCachedQuery(contactsQuery());
  const q = query.trim();

  useEffect(() => {
    if (!q) {
      setFound(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      chatService.findPeople(q, { signal: controller.signal })
        .then((users) => setFound(users.filter((u) => !sameId(u._id, userId))))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, userId]);

  const list = (people) => (
    <ul>{people.map((p) => <PersonRow key={p._id} person={p} onOpen={open} isBusy={busyId === p._id} />)}</ul>
  );
  const { known = [], others = [] } = contacts.data || {};

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader title="New chat" onBack={onBack} />
      <SearchBox value={query} onChange={setQuery} placeholder="Search people" autoFocus />
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {q ? (
          !found ? <div className="px-3"><RowSkeletons count={3} /></div>
            : found.length ? list(found) : <p className="px-6 py-10 text-center text-muted">Nobody called “{q}”.</p>
        ) : contacts.status === 'loading' ? <div className="px-3"><RowSkeletons count={5} /></div>
          : contacts.status === 'error' ? <ErrorState title="The list didn’t load" onRetry={contacts.retry} />
            : (
              <>
                {known.length > 0 && <><GroupTitle>People you follow or who follow you</GroupTitle>{list(known)}</>}
                {others.length > 0 && <><GroupTitle>Others on ForReal</GroupTitle>{list(others)}</>}
                {!known.length && !others.length && <p className="px-6 py-10 text-center text-muted">Nobody else has joined yet.</p>}
              </>
            )}
      </div>
    </div>
  );
};

// A message found by search or kept with a star: who, when, and the text.
const MessageHit = ({ message, userId, onOpen }) => {
  const conversation = useChatStore((s) => s.conversations.find((c) => c._id === String(message.conversation)));
  const other = otherPerson(conversation, userId);
  const { kind, text } = summarize(message, userId);
  return (
    <li>
      <button type="button" onClick={() => onOpen(message)} className="block w-full rounded-control px-3 py-2.5 text-left hover:bg-tint focus-visible:-outline-offset-2">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">
            {nameOf(message.sender, userId)}{sameId(senderId(message), userId) && other ? ` to ${displayName(other)}` : ''}
          </span>
          <span className="shrink-0 text-xs text-muted">{listTime(message.createdAt)}</span>
        </span>
        <span className="mt-0.5 flex items-start gap-1 text-[0.9375rem] text-muted">
          {kind && <span className="mt-1"><KindIcon kind={kind} /></span>}
          <span className="line-clamp-2 [overflow-wrap:anywhere]">{plainText(text)}</span>
        </span>
      </button>
    </li>
  );
};

export const StarredMessages = ({ userId, onBack, onOpenMessage }) => {
  const [state, setState] = useState({ status: 'loading', messages: [] });
  const load = () => {
    setState({ status: 'loading', messages: [] });
    chatService.starred()
      .then((messages) => setState({ status: 'ready', messages }))
      .catch(() => setState({ status: 'error', messages: [] }));
  };
  useEffect(load, []);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader title="Starred messages" onBack={onBack} />
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {state.status === 'loading' ? <div className="px-3"><RowSkeletons count={4} /></div>
          : state.status === 'error' ? <ErrorState title="Your stars didn’t load" onRetry={load} />
            : state.messages.length ? <ul>{state.messages.map((m) => <MessageHit key={m._id} message={m} userId={userId} onOpen={onOpenMessage} />)}</ul>
              : (
                <div className="px-6 py-12 text-center text-muted">
                  <Star size={34} strokeWidth={1.6} className="mx-auto mb-3 text-primary" aria-hidden="true" />
                  Open the menu on any message and choose Star to keep it here.
                </div>
              )}
      </div>
    </div>
  );
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'pinned', label: 'Pinned' },
];

export const ChatList = ({ activeId, userId, onSelect, onOpenMessage, onNewChat, onStarred, view, onView }) => {
  const conversations = useChatStore((s) => s.conversations);
  const status = useChatStore((s) => s.status);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [hits, setHits] = useState([]);
  const q = query.trim().toLowerCase();
  const isArchive = view === 'archived';

  useEffect(() => {
    if (q.length < 2) {
      setHits([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      chatService.search(q, { signal: controller.signal }).then(setHits).catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const archived = conversations.filter((c) => c.isArchived);
  const shown = useMemo(() => conversations.filter((c) => {
    if (q) {
      const other = otherPerson(c, userId);
      return `${displayName(other)} ${other?.username}`.toLowerCase().includes(q);
    }
    if (c.isArchived !== isArchive) return false;
    if (filter === 'unread' && !isArchive) return c.unread > 0 || c._id === activeId;
    if (filter === 'pinned' && !isArchive) return c.isPinned;
    return true;
  }), [conversations, q, userId, isArchive, filter, activeId]);

  const menu = [
    { label: 'New chat', icon: MessageSquarePlus, onSelect: onNewChat },
    { label: 'Starred messages', icon: Star, onSelect: onStarred },
    { label: 'Archived chats', icon: Archive, onSelect: () => onView('archived') },
    { label: 'Mark all as read', icon: MailOpen, onSelect: () => conversations.filter((c) => c.unread).forEach((c) => store().markRead(c._id)) },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {isArchive ? <PanelHeader title="Archived" onBack={() => onView('chats')} /> : (
        <div className="flex h-16 shrink-0 items-center gap-1 pl-5 pr-3">
          <h2 className="flex-1 text-[1.45rem]">Chats</h2>
          <button type="button" onClick={onNewChat} className="icon-button" aria-label="New chat" title="New chat"><MessageSquarePlus size={21} aria-hidden="true" /></button>
          <Menu items={menu} label="More"><MoreVertical size={21} aria-hidden="true" /></Menu>
        </div>
      )}
      {!isArchive && (
        <>
          <SearchBox value={query} onChange={setQuery} placeholder="Search chats and messages" />
          {!q && (
            <div className="flex gap-2 px-4 pb-1 pt-3" role="group" aria-label="Filter chats">
              {FILTERS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={`h-8 rounded-full px-3.5 text-sm font-semibold transition-colors pointer-coarse:h-9 ${filter === id ? 'bg-primary text-background' : 'bg-tint-strong text-primary hover:bg-ivory'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-1.5 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {status === 'idle' || status === 'loading' ? (
          <div className="px-3" role="status"><span className="sr-only">Loading chats</span><RowSkeletons count={6} /></div>
        ) : status === 'error' ? (
          <ErrorState title="Your chats didn’t load" onRetry={() => store().loadConversations()} />
        ) : (
          <>
            {!isArchive && !q && archived.length > 0 && (
              <button type="button" onClick={() => onView('archived')} className="flex w-full items-center gap-5 rounded-control px-5 py-3 text-left font-semibold text-primary hover:bg-tint">
                <Archive size={20} aria-hidden="true" /> <span className="flex-1">Archived</span>
                <span className="tabular text-sm">{archived.length}</span>
              </button>
            )}
            {q && shown.length > 0 && <GroupTitle>Chats</GroupTitle>}
            <ul aria-label={isArchive ? 'Archived chats' : 'Chats'}>
              {shown.map((c) => <ChatRow key={c._id} conversation={c} isActive={c._id === activeId} userId={userId} onSelect={onSelect} />)}
            </ul>
            {hits.length > 0 && (
              <>
                <GroupTitle>Messages</GroupTitle>
                <ul aria-label="Messages found">{hits.map((m) => <MessageHit key={m._id} message={m} userId={userId} onOpen={onOpenMessage} />)}</ul>
              </>
            )}
            {!shown.length && !hits.length && (
              <div className="px-6 py-12 text-center">
                <p className="text-muted">
                  {q ? `Nothing found for “${query.trim()}”.` : isArchive ? 'No archived chats.' : filter === 'unread' ? 'You’re all caught up.' : filter === 'pinned' ? 'Pin a chat to keep it at the top.' : 'You haven’t started a chat yet.'}
                </p>
              </div>
            )}
            {!q && !isArchive && filter === 'all' && conversations.length < 7 && (
              <PeopleToWrite conversations={conversations} userId={userId} onOpened={onSelect} />
            )}
          </>
        )}
      </div>
    </div>
  );
};
