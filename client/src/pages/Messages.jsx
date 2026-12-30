import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import { socketService } from '@/services/socket';
import useAuthStore from '@/store/useAuthStore';
import { useSocket, useSocketEvent, usePageTitle } from '@/hooks';
import { Avatar, EmptyState, ErrorState, Handoff, RowSkeletons, Skeleton } from '@/components/ui';
import { displayName, sameId, timeAgo } from '@/lib/format';

const otherParticipant = (conversation, userId) =>
  conversation?.participants?.find((p) => !sameId(p._id, userId)) || conversation?.participants?.[0];

const formatTime = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const ConversationList = ({ conversations, activeId, userId, onSelect, status, onRetry }) => (
  <Handoff isLoading={status === 'loading'} label="Loading conversations" skeleton={<div className="px-4"><RowSkeletons count={4} /></div>}>
    {status === 'error' ? (
      <ErrorState title="Your conversations didn’t load" onRetry={onRetry} />
    ) : !conversations.length ? (
      <EmptyState title="No conversations yet">
        Open somebody’s profile and choose Message to start one.
      </EmptyState>
    ) : (
      <ul className="space-y-0.5 p-2">
        {conversations.map((c) => {
          const other = otherParticipant(c, userId);
          const active = c._id === activeId;
          const isUnread = c.unread > 0 && !active;
          return (
            <li key={c._id}>
              <button
                type="button"
                onClick={() => onSelect(c._id)}
                className={`flex w-full items-center gap-3 rounded-control px-2.5 py-2.5 text-left transition-colors ${active ? 'bg-tint-strong' : 'hover:bg-tint'}`}
                aria-current={active ? 'true' : undefined}
              >
                <Avatar src={other?.profile?.avatar} username={other?.username} size="md" className={active ? '!bg-background' : ''} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-[15px] ${isUnread ? 'font-bold' : 'font-semibold'}`}>{displayName(other)}</span>
                    {c.lastMessage && (
                      <span className="shrink-0 text-[13px] text-muted">{timeAgo(c.lastMessage.createdAt, { short: true })}</span>
                    )}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${isUnread ? 'font-semibold text-text' : 'text-muted'}`}>
                      {c.lastMessage ? `${sameId(c.lastMessage.sender, userId) ? 'You: ' : ''}${c.lastMessage.content}` : 'No messages yet'}
                    </span>
                    {isUnread && (
                      <span className="tabular inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-background">
                        {c.unread}<span className="sr-only"> unread</span>
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    )}
  </Handoff>
);

const MessageSkeletons = () => (
  <div className="space-y-3">
    <Skeleton className="h-14 w-3/5 !rounded-card" />
    <Skeleton className="ml-auto h-10 w-2/5 !rounded-card" />
    <Skeleton className="h-20 w-1/2 !rounded-card" />
  </div>
);

const ChatPane = ({ conversation, userId, onBack, onSent }) => {
  const other = otherParticipant(conversation, userId);
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('loading');
  const [draft, setDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef(null);
  const typingTimer = useRef(null);
  const remoteTypingTimer = useRef(null);
  const socket = useSocket();

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await apiClient.get(`/messages/${conversation._id}`);
      setMessages(res.data.messages);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [conversation._id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_conversation', conversation._id);
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('leave_conversation', conversation._id);
    };
  }, [socket, conversation._id]);

  useEffect(() => () => {
    clearTimeout(typingTimer.current);
    clearTimeout(remoteTypingTimer.current);
  }, []);

  // Keep the newest message in view.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isTyping]);

  useSocketEvent('new_message', (message) => {
    if (String(message.conversation) !== String(conversation._id)) return;
    setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
    if (!sameId(message.sender?._id, userId)) {
      setIsTyping(false);
      // Opening the thread marks it read on the server.
      apiClient.get(`/messages/${conversation._id}`, { params: { limit: 1 } }).catch(() => {});
    }
  });

  useSocketEvent('typing', ({ conversationId, userId: typist }) => {
    if (conversationId !== conversation._id || sameId(typist, userId)) return;
    setIsTyping(true);
    clearTimeout(remoteTypingTimer.current);
    remoteTypingTimer.current = setTimeout(() => setIsTyping(false), 4000);
  });

  useSocketEvent('stop_typing', ({ conversationId }) => {
    if (conversationId === conversation._id) setIsTyping(false);
  });

  const emitTyping = () => {
    const socket = socketService.getSocket();
    if (!socket) return;
    if (!typingTimer.current) socket.emit('typing', { conversationId: conversation._id });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('stop_typing', { conversationId: conversation._id });
      typingTimer.current = null;
    }, 2000);
  };

  const send = async (e) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || !other) return;
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [...prev, { _id: tempId, content, sender: { _id: userId }, createdAt: new Date().toISOString(), pending: true }]);
    setDraft('');
    clearTimeout(typingTimer.current);
    typingTimer.current = null;
    socketService.getSocket()?.emit('stop_typing', { conversationId: conversation._id });

    try {
      const res = await apiClient.post('/messages', { recipientId: other._id, content });
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m._id !== tempId);
        return withoutTemp.some((m) => m._id === res.data._id) ? withoutTemp : [...withoutTemp, res.data];
      });
      onSent(conversation._id, res.data);
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setDraft(content);
      toast.error(error.message);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2.5 sm:px-4">
        <button type="button" onClick={onBack} className="icon-button -ml-1 md:hidden" aria-label="Back to conversations">
          <ArrowLeft size={20} strokeWidth={2.25} />
        </button>
        <Link to={`/profile/${other?.username}`} className="flex min-w-0 items-center gap-3 rounded-control">
          <Avatar src={other?.profile?.avatar} username={other?.username} size="md" />
          <span className="min-w-0">
            <span className="block truncate font-semibold leading-tight hover:underline">{displayName(other)}</span>
            <span className="mt-0.5 block text-[13px] text-muted">{isTyping ? 'Typing' : `@${other?.username}`}</span>
          </span>
        </Link>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4" aria-live="polite">
        <Handoff isLoading={status === 'loading'} label="Loading messages" skeleton={<MessageSkeletons />}>
          {status === 'error' ? (
            <ErrorState title="The messages didn’t load" onRetry={load} />
          ) : messages.length === 0 ? (
            <p className="py-12 text-center text-muted">No messages yet. Say hello.</p>
          ) : (
            <ol className="space-y-1.5">
              {messages.map((m) => {
                const mine = sameId(m.sender?._id, userId);
                return (
                  <li key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-card px-3.5 py-2 transition-opacity ${
                        mine ? 'on-primary rounded-br-chip bg-primary text-background' : 'rounded-bl-chip bg-tint-strong text-text'
                      } ${m.pending ? 'opacity-60' : ''}`}
                    >
                      <p className="whitespace-pre-wrap break-words leading-snug">{m.content}</p>
                      <time dateTime={m.createdAt} className={`tabular mt-0.5 block text-right text-xs ${mine ? 'text-background/80' : 'text-muted'}`}>
                        {m.pending ? 'Sending' : formatTime(m.createdAt)}
                      </time>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Handoff>
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
        <label htmlFor="message-input" className="sr-only">Message</label>
        <textarea
          id="message-input"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            emitTyping();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) send(e);
          }}
          rows={1}
          maxLength={2000}
          placeholder="Write a message"
          className="field max-h-32 min-h-11 resize-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="icon-button !h-11 !w-11 !bg-primary !text-background hover:!bg-primary-hover"
          aria-label="Send message"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
};

export default function Messages() {
  usePageTitle('Messages');
  const userId = useAuthStore((s) => s.user?._id);
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');
  const startWith = params.get('user');

  const [conversations, setConversations] = useState([]);
  const [status, setStatus] = useState('loading');

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiClient.get('/messages/conversations');
      setConversations(res.data);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // /messages?user=<id> (from a profile) opens or creates that conversation.
  useEffect(() => {
    if (!startWith) return;
    let cancelled = false;
    apiClient.post('/messages/conversations', { userId: startWith })
      .then((res) => {
        if (cancelled) return;
        setConversations((prev) => (prev.some((c) => c._id === res.data._id) ? prev : [res.data, ...prev]));
        setParams({ c: res.data._id }, { replace: true });
      })
      .catch((error) => {
        if (cancelled) return;
        toast.error(error.message);
        setParams({}, { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [startWith, setParams]);

  const select = (id) => {
    setParams({ c: id });
    setConversations((prev) => prev.map((c) => (c._id === id ? { ...c, unread: 0 } : c)));
  };

  const bumpConversation = useCallback((conversationId, message, incrementUnread) => {
    setConversations((prev) => {
      const existing = prev.find((c) => c._id === String(conversationId));
      if (!existing) return prev;
      const updated = {
        ...existing,
        lastMessage: { content: message.content, sender: message.sender?._id || message.sender, createdAt: message.createdAt },
        unread: incrementUnread ? (existing.unread || 0) + 1 : existing.unread,
      };
      return [updated, ...prev.filter((c) => c._id !== updated._id)];
    });
  }, []);

  useSocketEvent('new_message', (message) => {
    const known = conversations.some((c) => c._id === String(message.conversation));
    if (!known) {
      loadConversations();
      return;
    }
    const isActive = String(message.conversation) === activeId;
    bumpConversation(message.conversation, message, !isActive && !sameId(message.sender?._id, userId));
  });

  const active = conversations.find((c) => c._id === activeId);

  return (
    <div>
      <h1 className="mb-5 text-[2rem] sm:text-4xl">Messages</h1>
      <div className="card grid grid-cols-1 h-[calc(100dvh-14.5rem)] min-h-[420px] overflow-hidden md:h-[calc(100dvh-10rem)] md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`min-h-0 overflow-y-auto border-line md:block md:border-r ${active ? 'hidden' : 'block'}`} aria-label="Conversations">
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            userId={userId}
            onSelect={select}
            status={status}
            onRetry={loadConversations}
          />
        </aside>
        <section className={`min-h-0 min-w-0 ${active ? 'block' : 'hidden md:block'}`} aria-label="Conversation">
          {active ? (
            <ChatPane
              key={active._id}
              conversation={active}
              userId={userId}
              onBack={() => setParams({})}
              onSent={(id, message) => bumpConversation(id, message, false)}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center">
              <EmptyState title="Pick a conversation">Or open somebody’s profile and choose Message.</EmptyState>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
