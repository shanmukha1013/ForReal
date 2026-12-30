import { create } from 'zustand';
import { chatService } from '@/services/chatService';
import { fetchCached, readCache, writeCache } from '@/lib/cache';
import { sameId } from '@/lib/format';
import { forgetMedia, rememberUrl } from '@/features/chat/mediaCache';
import { senderId } from '@/features/chat/chatFormat';
import useAuthStore from './useAuthStore';

/*
 * Every chat in one place, so the list, the open thread, the badge in the
 * navigation and the notifications always agree. Socket events and server
 * answers go through the same few functions.
 *
 * A message being sent is `isLocal` until the server confirms it, and is
 * recognised afterwards by its `clientId`.
 */
const LIST_KEY = 'chats';
const threadKey = (id) => `thread:${id}`;
const KEEP_PER_THREAD = 40;

const me = () => useAuthStore.getState().user?._id;
const isMine = (message) => sameId(senderId(message), me());
const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const byOrder = (a, b) => {
  if (Boolean(a.isLocal) !== Boolean(b.isLocal)) return a.isLocal ? 1 : -1;
  if (a.isLocal) return a.createdAt < b.createdAt ? -1 : 1;
  return a._id < b._id ? -1 : 1;
};

const isSame = (a, b) => a._id === b._id || Boolean(a.clientId && a.clientId === b.clientId);

const mergeMessages = (current, incoming) => {
  const result = [...current];
  incoming.forEach((message) => {
    const index = result.findIndex((m) => isSame(m, message));
    if (index < 0) {
      result.push(message);
      return;
    }
    const previous = result[index];
    // The sender's own copy of the file keeps being shown.
    if (previous.media?.url) rememberUrl(message.media?.id, previous.media.url);
    // `key` keeps the row in place in the DOM when its temporary id changes.
    result[index] = { ...message, key: previous.key || previous._id };
  });
  return result.sort(byOrder);
};

const byActivity = (a, b) =>
  Number(b.isPinned) - Number(a.isPinned) || new Date(b.lastActivity || 0) - new Date(a.lastActivity || 0);

const summaryOf = (message) => ({
  _id: message._id,
  sender: senderId(message),
  type: message.type,
  content: message.content,
  isDeleted: message.isDeleted,
  isRead: message.isRead,
  deliveredAt: message.deliveredAt,
  media: message.media && { name: message.media.name, duration: message.media.duration },
  isLocal: message.isLocal,
  isFailed: message.isFailed,
  clientId: message.clientId,
  createdAt: message.createdAt,
});

const outbox = new Map(); // clientId → what is needed to send it again

const emptyState = {
  conversations: [],
  status: 'idle', // idle | loading | ready | error
  threads: {},
  presence: {},
  typing: {},
  drafts: {},
  visibleId: null, // the chat that is open and on screen
};

const useChatStore = create((set, get) => {
  const patchThread = (id, update) => set((state) => {
    const thread = state.threads[id];
    if (!thread) return state;
    const next = { ...thread, ...(typeof update === 'function' ? update(thread) : update) };
    return { threads: { ...state.threads, [id]: next } };
  });

  const rememberThread = (id) => {
    const thread = get().threads[id];
    if (thread?.status !== 'ready') return;
    const settled = thread.messages.filter((m) => !m.isLocal).slice(-KEEP_PER_THREAD);
    const isPartial = thread.messages.length > settled.length || thread.cursor;
    writeCache(threadKey(id), { messages: settled, nextCursor: isPartial ? settled[0]?._id || null : null });
  };

  const setConversations = (update) => {
    set((state) => ({ conversations: update(state.conversations).sort(byActivity) }));
    writeCache(LIST_KEY, get().conversations);
  };

  const patchConversation = (id, changes) => setConversations((list) =>
    list.map((c) => (c._id === id ? { ...c, ...(typeof changes === 'function' ? changes(c) : changes) } : c)));

  const upsertConversation = (conversation) => setConversations((list) =>
    (list.some((c) => c._id === conversation._id)
      ? list.map((c) => (c._id === conversation._id ? conversation : c))
      : [conversation, ...list]));

  const learnPresence = (conversations) => {
    const presence = { ...get().presence };
    conversations.forEach((c) => c.participants.forEach((p) => {
      if (p.isOnline !== undefined) presence[p._id] = { isOnline: p.isOnline, lastSeen: p.lastSeen };
    }));
    set({ presence });
  };

  // Puts one message into its thread (if that has been opened) and refreshes
  // the list when it is the newest, or the one the list is showing.
  const applyMessage = (message) => {
    const id = String(message.conversation);
    patchThread(id, (thread) => ({ messages: mergeMessages(thread.messages, [message]) }));
    rememberThread(id);
    patchConversation(id, (c) => {
      const last = c.lastMessage;
      const isShown = last && isSame(last, message);
      if (!isShown && last && !last.isLocal && !message.isLocal && message._id < last._id) return {};
      return { lastMessage: summaryOf(message), lastActivity: isShown ? c.lastActivity : message.createdAt };
    });
  };

  const deliver = async (job) => {
    const { conversationId, clientId } = job;
    outbox.set(clientId, job);
    try {
      const saved = await chatService.send(job);
      outbox.delete(clientId);
      applyMessage(saved);
      return saved;
    } catch (error) {
      const failed = (m) => (m.clientId === clientId && m.isLocal ? { ...m, isFailed: true, error: error.message } : m);
      patchThread(conversationId, (thread) => ({ messages: thread.messages.map(failed) }));
      patchConversation(conversationId, (c) => (c.lastMessage?.clientId === clientId ? { lastMessage: failed(c.lastMessage) } : {}));
      throw error;
    }
  };

  // Shows a change at once and puts things back if the server refuses it.
  const optimistic = async (message, changes, request) => {
    applyMessage({ ...message, ...changes });
    try {
      const saved = await request();
      if (saved?._id) applyMessage({ ...saved, sender: saved.sender?.username ? saved.sender : message.sender });
    } catch (error) {
      applyMessage(message);
      throw error;
    }
  };

  return {
    ...emptyState,

    reset: () => {
      forgetMedia();
      outbox.clear();
      set(emptyState);
    },

    loadConversations: async () => {
      const cached = get().status === 'idle' ? readCache(LIST_KEY) : null;
      if (cached) {
        set({ conversations: cached, status: 'ready' });
        // Who was online last time says nothing about now.
        const presence = {};
        cached.forEach((c) => c.participants.forEach((p) => { presence[p._id] = { isOnline: false, lastSeen: null }; }));
        set({ presence });
      } else if (get().status !== 'ready') {
        set({ status: 'loading' });
      }
      try {
        const list = await fetchCached(LIST_KEY, chatService.conversations);
        const waiting = get().conversations.filter((c) => c.lastMessage?.isLocal);
        set({
          status: 'ready',
          conversations: list.map((c) => {
            const local = waiting.find((w) => w._id === c._id);
            return local ? { ...c, lastMessage: local.lastMessage, lastActivity: local.lastActivity } : c;
          }).sort(byActivity),
        });
        learnPresence(list);
      } catch {
        if (get().status !== 'ready') set({ status: 'error' });
      }
    },

    openWith: async (userId) => {
      const known = get().conversations.find((c) => c.participants.some((p) => sameId(p._id, userId)));
      if (known) return known._id;
      const conversation = await chatService.openWith(userId);
      upsertConversation(conversation);
      learnPresence([conversation]);
      return conversation._id;
    },

    loadThread: async (id) => {
      const existing = get().threads[id];
      if (!existing) {
        const cached = readCache(threadKey(id));
        set((state) => ({
          threads: {
            ...state.threads,
            [id]: cached
              ? { status: 'ready', messages: cached.messages, cursor: cached.nextCursor, isStale: true }
              : { status: 'loading', messages: [], cursor: null },
          },
        }));
      } else if (existing.status === 'error') {
        patchThread(id, { status: 'loading' });
      }
      try {
        const { messages, nextCursor } = await chatService.messages(id);
        patchThread(id, (thread) => {
          const local = thread.messages.filter((m) => m.isLocal);
          // Older pages that are already on screen stay, as long as they join up.
          const oldest = messages[0]?._id;
          const older = !thread.isStale && nextCursor ? thread.messages.filter((m) => !m.isLocal && m._id < oldest) : [];
          const joinsUp = older.length > 0;
          return {
            status: 'ready',
            isStale: false,
            messages: mergeMessages([...older, ...messages], local),
            cursor: joinsUp ? thread.cursor : nextCursor,
          };
        });
        rememberThread(id);
      } catch {
        patchThread(id, (thread) => (thread.status === 'ready' ? { isStale: false } : { status: 'error' }));
      }
    },

    // Resolves with false when there is nothing older.
    loadOlder: async (id) => {
      const thread = get().threads[id];
      if (!thread?.cursor || thread.isLoadingOlder) return Boolean(thread?.isLoadingOlder);
      patchThread(id, { isLoadingOlder: true });
      try {
        const { messages, nextCursor } = await chatService.messages(id, { cursor: thread.cursor });
        patchThread(id, (t) => ({ messages: mergeMessages(messages, t.messages), cursor: nextCursor, isLoadingOlder: false }));
        return true;
      } catch {
        patchThread(id, { isLoadingOlder: false });
        return false;
      }
    },

    setVisible: (id) => {
      set({ visibleId: id });
      if (id) get().markRead(id);
    },

    markRead: (id) => {
      const conversation = get().conversations.find((c) => c._id === id);
      if (!conversation?.unread) return;
      patchConversation(id, { unread: 0 });
      chatService.markRead(id).catch(() => {});
    },

    send: ({ conversationId, content = '', file, meta, localUrl, replyTo, forward }) => {
      const conversation = get().conversations.find((c) => c._id === conversationId);
      const { user } = useAuthStore.getState();
      const recipient = conversation?.participants.find((p) => !sameId(p._id, user._id));
      if (!recipient) return Promise.reject(new Error('This chat is no longer available.'));
      const clientId = newClientId();

      const media = forward?.media || (file ? { id: null, url: localUrl, name: file.name, mime: file.type, size: file.size, ...meta } : null);
      const type = forward?.type || meta?.type || 'text';
      applyMessage({
        _id: `local-${clientId}`,
        clientId,
        conversation: conversationId,
        sender: { _id: user._id, username: user.username, profile: user.profile },
        type,
        content: forward ? forward.content : content,
        media,
        replyTo: replyTo && { _id: replyTo._id, sender: senderId(replyTo), type: replyTo.type, content: replyTo.content, media: replyTo.media },
        reactions: [],
        isForwarded: Boolean(forward),
        isLocal: true,
        createdAt: new Date().toISOString(),
      });
      const { type: _type, ...details } = meta || {};
      return deliver({
        conversationId, recipientId: recipient._id, content, clientId, file, meta: details, localUrl, replyTo: replyTo?._id, forwardOf: forward?._id,
      });
    },

    resend: (message) => {
      const job = outbox.get(message.clientId);
      if (!job) return Promise.reject(new Error('Please write that message again.'));
      applyMessage({ ...message, isFailed: false, error: null });
      return deliver(job);
    },

    discard: (message) => {
      outbox.delete(message.clientId);
      patchThread(message.conversation, (thread) => ({ messages: thread.messages.filter((m) => m.clientId !== message.clientId) }));
      get().loadConversations();
    },

    edit: (message, content) => optimistic(message, { content, isEdited: true }, () => chatService.edit(message._id, content)),

    star: (message, isStarred) => optimistic(message, { isStarred }, () => chatService.star(message._id, isStarred)),

    react: (message, emoji) => {
      const own = message.reactions.find((r) => sameId(r.user, me()));
      const next = own?.emoji === emoji ? null : emoji;
      const reactions = message.reactions.filter((r) => !sameId(r.user, me()));
      if (next) reactions.push({ user: me(), emoji: next });
      return optimistic(message, { reactions }, () => chatService.react(message._id, next));
    },

    remove: async (message, scope) => {
      const id = String(message.conversation);
      if (scope === 'everyone') {
        return optimistic(message, { isDeleted: true, content: '', media: null, reactions: [], replyTo: null }, () => chatService.remove(message._id, scope).then(() => null));
      }
      const before = get().threads[id]?.messages;
      get().onRemoved({ conversationId: id, messageId: message._id });
      try {
        await chatService.remove(message._id, 'me');
      } catch (error) {
        patchThread(id, { messages: before });
        throw error;
      }
      return undefined;
    },

    updateConversation: async (id, changes) => {
      const before = get().conversations.find((c) => c._id === id);
      const { isUnread, ...rest } = changes;
      patchConversation(id, (c) => ({ ...rest, ...(isUnread ? { unread: Math.max(1, c.unread) } : {}) }));
      try {
        await chatService.updateConversation(id, changes);
      } catch (error) {
        patchConversation(id, before);
        throw error;
      }
    },

    clear: async (id, { keep }) => {
      await chatService.clearConversation(id, { keep });
      get().onCleared({ conversationId: id, isDeleted: !keep });
    },

    setBlocked: async (conversationId, userId, isBlocked) => {
      await chatService.setBlocked(userId, isBlocked);
      patchConversation(conversationId, { isBlocked });
    },

    setDraft: (id, text) => set((state) => ({ drafts: { ...state.drafts, [id]: text } })),

    // ── Events from the server ──

    // Returns the conversation when the message is news to this person.
    onNewMessage: async (message) => {
      const id = String(message.conversation);
      if (!get().conversations.some((c) => c._id === id)) await get().loadConversations();
      const conversation = get().conversations.find((c) => c._id === id);
      applyMessage(message);
      if (isMine(message)) return null;
      set((state) => ({ typing: { ...state.typing, [id]: null } }));
      if (get().visibleId === id) {
        chatService.markRead(id).catch(() => {});
        return null;
      }
      // A chat that was only just loaded already counts this message.
      if (conversation?.lastMessage?._id !== message._id) patchConversation(id, (c) => ({ unread: (c.unread || 0) + 1 }));
      return conversation || null;
    },

    onUpdated: (message) => {
      const id = String(message.conversation);
      const known = get().threads[id]?.messages.find((m) => m._id === message._id);
      if (known) applyMessage({ ...message, sender: message.sender?.username ? message.sender : known.sender });
      else patchConversation(id, (c) => (c.lastMessage?._id === message._id ? { lastMessage: summaryOf(message) } : {}));
      // Quotes of a deleted message lose their text as well.
      if (message.isDeleted) {
        patchThread(id, (thread) => ({
          messages: thread.messages.map((m) => (m.replyTo?._id === message._id ? { ...m, replyTo: { ...m.replyTo, isDeleted: true, content: '', media: null } } : m)),
        }));
        rememberThread(id);
      }
    },

    onRemoved: ({ conversationId, messageId }) => {
      const id = String(conversationId);
      patchThread(id, (thread) => ({ messages: thread.messages.filter((m) => m._id !== messageId) }));
      rememberThread(id);
      const last = get().threads[id]?.messages.at(-1);
      patchConversation(id, (c) => (c.lastMessage?._id === messageId ? { lastMessage: last ? summaryOf(last) : null } : {}));
    },

    onCleared: ({ conversationId, isDeleted }) => {
      const id = String(conversationId);
      patchThread(id, { messages: [], cursor: null });
      rememberThread(id);
      if (isDeleted) setConversations((list) => list.filter((c) => c._id !== id));
      else patchConversation(id, { lastMessage: null, unread: 0 });
    },

    onRead: ({ conversationId, readerId, readAt }) => {
      const id = String(conversationId);
      if (sameId(readerId, me())) {
        patchConversation(id, { unread: 0 });
        return;
      }
      const read = (m) => (m && isMine(m) && !m.isRead && !m.isLocal ? { ...m, isRead: true, readAt, deliveredAt: m.deliveredAt || readAt } : m);
      patchThread(id, (thread) => ({ messages: thread.messages.map(read) }));
      rememberThread(id);
      patchConversation(id, (c) => ({ lastMessage: read(c.lastMessage) }));
    },

    onDelivered: ({ conversationId, deliveredAt }) => {
      const id = String(conversationId);
      const delivered = (m) => (m && isMine(m) && !m.deliveredAt && !m.isLocal ? { ...m, deliveredAt } : m);
      patchThread(id, (thread) => ({ messages: thread.messages.map(delivered) }));
      patchConversation(id, (c) => ({ lastMessage: delivered(c.lastMessage) }));
    },

    onPresence: ({ userId, isOnline, lastSeen }) =>
      set((state) => ({ presence: { ...state.presence, [userId]: { isOnline, lastSeen } } })),

    onTyping: ({ conversationId, isRecording }) =>
      set((state) => ({ typing: { ...state.typing, [conversationId]: isRecording ? 'recording' : 'typing' } })),

    onStopTyping: ({ conversationId }) =>
      set((state) => ({ typing: { ...state.typing, [conversationId]: null } })),

    onConversationUpdated: (conversation) => upsertConversation(conversation),
  };
});

useAuthStore.subscribe((state, previous) => {
  if (previous.user?._id && state.user?._id !== previous.user._id) useChatStore.getState().reset();
});

// Chats with something new in them, leaving out muted and archived ones.
export const selectUnreadChats = (state) =>
  state.conversations.filter((c) => c.unread > 0 && !c.isMuted && !c.isArchived).length;

export default useChatStore;
