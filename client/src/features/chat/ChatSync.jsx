import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { useSocket, useSocketEvent } from '@/hooks/useSocketEvent';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import useAuthStore from '@/store/useAuthStore';
import useChatStore from '@/store/useChatStore';
import { displayName } from '@/lib/format';
import { plainText, summarize } from './chatFormat';

const store = () => useChatStore.getState();

/*
 * Keeps every chat up to date from any page: messages, ticks, typing and who
 * is online. Mounted once, for as long as somebody is signed in.
 */
export const ChatSync = () => {
  const socket = useSocket();
  const userId = useAuthStore((s) => s.user?._id);
  const loadedAt = useRef(0);

  const refresh = () => {
    loadedAt.current = Date.now();
    store().loadConversations();
    const { visibleId } = store();
    if (visibleId) store().loadThread(visibleId);
  };

  useEffect(() => {
    if (!userId) return;
    loadedAt.current = Date.now();
    store().loadConversations();
  }, [userId]);

  // Anything sent while the connection was away has to be fetched.
  useEffect(() => {
    if (!socket) return undefined;
    const onConnect = () => {
      if (Date.now() - loadedAt.current > 1500) refresh();
    };
    if (socket.connected) onConnect();
    socket.on('connect', onConnect);
    return () => socket.off('connect', onConnect);
  }, [socket]);

  useOnReconnect(refresh);

  // Coming back to the tab reads what arrived in the open chat meanwhile.
  useEffect(() => {
    const onVisible = () => {
      const { visibleId, markRead } = store();
      if (!document.hidden && visibleId) markRead(visibleId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useSocketEvent('new_message', async (message) => {
    const conversation = await store().onNewMessage(message);
    if (!conversation || conversation.isMuted || conversation.isArchived || window.location.pathname === '/messages') return;
    toast(`${displayName(message.sender)}: ${plainText(summarize(message, userId).text).slice(0, 90)}`, { id: `chat-${conversation._id}`, icon: '💬' });
  });
  useSocketEvent('message_updated', (message) => store().onUpdated(message));
  useSocketEvent('message_removed', (event) => store().onRemoved(event));
  useSocketEvent('messages_read', (event) => store().onRead(event));
  useSocketEvent('messages_delivered', (event) => store().onDelivered(event));
  useSocketEvent('conversation_updated', (conversation) => store().onConversationUpdated(conversation));
  useSocketEvent('conversation_cleared', (event) => store().onCleared(event));
  useSocketEvent('presence', (event) => store().onPresence(event));

  // A lost "stopped typing" must not leave somebody typing forever.
  const timers = useRef({});
  useSocketEvent('typing', (event) => {
    store().onTyping(event);
    clearTimeout(timers.current[event.conversationId]);
    timers.current[event.conversationId] = setTimeout(() => store().onStopTyping(event), 5000);
  });
  useSocketEvent('stop_typing', (event) => store().onStopTyping(event));
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  return null;
};
