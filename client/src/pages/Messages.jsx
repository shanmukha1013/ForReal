import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquarePlus, Search, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import useChatStore from '@/store/useChatStore';
import { Button, LogoMark, Spinner } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { ChatList, NewChat, StarredMessages } from '@/features/chat/ChatList';
import { Thread } from '@/features/chat/Thread';

// What the large half says while no chat is open.
const Welcome = ({ onNewChat, onStarred }) => (
  <div className="chat-wallpaper flex h-full items-center justify-center p-6 text-center">
    <div className="card flex w-full max-w-[25rem] flex-col items-center p-6 shadow-raise">
      <LogoMark size="3rem" />
      <h2 className="mt-4 text-xl">Take it to the chat</h2>
      <p className="mt-1.5 text-balance leading-snug text-muted">Settle a debate one to one. Send photos, voice messages, documents and as many emoji as you need.</p>
      <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
        <Button onClick={onNewChat}><MessageSquarePlus size={18} aria-hidden="true" /> New chat</Button>
        <Button variant="secondary" onClick={onStarred}><Star size={18} aria-hidden="true" /> Starred</Button>
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Search size={16} aria-hidden="true" /> Search finds words in every chat.</p>
    </div>
  </div>
);

export default function Messages() {
  usePageTitle('Messages');
  const userId = useAuthStore((s) => s.user?._id);
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');
  const startWith = params.get('user');
  const [view, setView] = useState('chats'); // chats | archived | new | starred
  const [jumpTo, setJumpTo] = useState(null);
  const active = useChatStore((s) => s.conversations.find((c) => c._id === activeId));
  const isListReady = useChatStore((s) => s.status === 'ready');
  const isMissing = Boolean(activeId) && !active && isListReady;

  // /messages?user=<id> (from a profile) opens or creates that chat.
  useEffect(() => {
    if (!startWith) return undefined;
    let cancelled = false;
    useChatStore.getState().openWith(startWith)
      .then((id) => !cancelled && setParams({ c: id }, { replace: true }))
      .catch((error) => {
        if (cancelled) return;
        toast.error(error.message);
        setParams({}, { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [startWith, setParams]);

  // A link to a chat that is not (or no longer) in the list.
  useEffect(() => {
    if (!isMissing) return undefined;
    const timer = setTimeout(() => setParams({}, { replace: true }), 5000);
    return () => clearTimeout(timer);
  }, [isMissing, setParams]);

  const open = (id) => {
    setParams({ c: id }, { replace: Boolean(activeId) });
    if (view === 'new') setView('chats');
  };
  const openMessage = (message) => {
    setJumpTo(message);
    open(String(message.conversation));
  };
  const close = useCallback(() => setParams({}, { replace: true }), [setParams]);
  const onJumped = useCallback(() => setJumpTo(null), []);
  const isOpening = Boolean(startWith || activeId) && !active;
  const showThread = Boolean(activeId || startWith);

  return (
    <div className="grid h-full min-h-0 grid-cols-1 md:grid-cols-[18rem_minmax(0,1fr)] md:border-r md:border-line lg:grid-cols-[var(--page-aside)_minmax(0,1fr)]">
      <h1 className="sr-only">Messages</h1>
      <aside className={`min-h-0 border-line bg-background md:block md:border-r ${showThread ? 'hidden' : 'block'}`} aria-label="Chats">
        {view === 'new' ? <NewChat userId={userId} onBack={() => setView('chats')} onOpened={open} />
          : view === 'starred' ? <StarredMessages userId={userId} onBack={() => setView('chats')} onOpenMessage={openMessage} />
            : (
              <ChatList
                activeId={activeId}
                userId={userId}
                onSelect={open}
                onOpenMessage={openMessage}
                onNewChat={() => setView('new')}
                onStarred={() => setView('starred')}
                view={view}
                onView={setView}
              />
            )}
      </aside>
      <section className={`min-h-0 min-w-0 ${showThread ? 'block' : 'hidden md:block'}`} aria-label="Conversation">
        {active ? (
          <Thread
            key={active._id}
            conversation={active}
            userId={userId}
            jumpTo={jumpTo && String(jumpTo.conversation) === active._id ? jumpTo : null}
            onJumped={onJumped}
            onBack={close}
          />
        ) : isOpening ? (
          <div className="chat-wallpaper flex h-full items-center justify-center"><span className="rounded-full bg-background p-3 shadow-raise"><Spinner size={26} label="Opening chat" /></span></div>
        ) : <Welcome onNewChat={() => { close(); setView('new'); }} onStarred={() => { close(); setView('starred'); }} />}
      </section>
    </div>
  );
}
