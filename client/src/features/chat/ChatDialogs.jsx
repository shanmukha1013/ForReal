import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CheckCheck, Download, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Avatar, Button, Modal, RowSkeletons } from '@/components/ui';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { displayName, sameId } from '@/lib/format';
import { contactsQuery } from '@/lib/queries';
import useChatStore from '@/store/useChatStore';
import { fullTime, otherPerson, senderId } from './chatFormat';
import { downloadMedia } from './mediaCache';
import { useMediaUrl } from './MediaImage';

const DELETE_WINDOW_MS = 48 * 60 * 60 * 1000;

export const DeleteDialog = ({ messages, userId, onClose, onDelete }) => {
  const count = messages?.length || 0;
  const canDeleteForEveryone = count > 0 && messages.every((m) =>
    sameId(senderId(m), userId) && !m.isDeleted && Date.now() - new Date(m.createdAt) < DELETE_WINDOW_MS);
  return (
    <Modal isOpen={count > 0} onClose={onClose} title={count > 1 ? `Delete ${count} messages?` : 'Delete message?'} size="sm">
      <div className="flex flex-col gap-2.5">
        {canDeleteForEveryone && <Button fullWidth onClick={() => onDelete('everyone')}>Delete for everyone</Button>}
        <Button fullWidth variant="secondary" onClick={() => onDelete('me')}>Delete for me</Button>
        <Button fullWidth variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
};

export const InfoDialog = ({ message, onClose }) => (
  <Modal isOpen={Boolean(message)} onClose={onClose} title="Message info" size="sm">
    {message && (
      <dl className="divide-y divide-line">
        {[
          { label: 'Read', icon: CheckCheck, value: message.isRead && (message.readAt || message.deliveredAt), fallback: message.isRead ? 'Read' : 'Not yet', strong: true },
          { label: 'Delivered', icon: CheckCheck, value: message.deliveredAt || (message.isRead && message.readAt), fallback: 'Not yet' },
          { label: 'Sent', icon: Check, value: message.createdAt },
        ].map(({ label, icon: Icon, value, fallback, strong }) => (
          <div key={label} className="flex items-center gap-3 py-3.5">
            <Icon size={20} className={strong ? 'text-primary [--icon-stroke:2.5]' : 'text-text/45'} aria-hidden="true" />
            <dt className="flex-1 font-semibold">{label}</dt>
            <dd className="text-muted">{value ? fullTime(value) : fallback}</dd>
          </div>
        ))}
      </dl>
    )}
  </Modal>
);

// Choose one or more people to pass messages on to.
export const ForwardDialog = ({ messages, userId, onClose }) => {
  const isOpen = Boolean(messages?.length);
  const conversations = useChatStore((s) => s.conversations);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const contacts = useCachedQuery(contactsQuery(), { enabled: isOpen });

  useEffect(() => {
    if (isOpen) return;
    setQuery('');
    setChosen([]);
  }, [isOpen]);

  const people = useMemo(() => {
    const list = [
      ...conversations.map((c) => otherPerson(c, userId)),
      ...(contacts.data?.known || []),
      ...(contacts.data?.others || []),
    ].filter(Boolean);
    const unique = [...new Map(list.map((p) => [p._id, p])).values()];
    const q = query.trim().toLowerCase();
    return q ? unique.filter((p) => `${displayName(p)} ${p.username}`.toLowerCase().includes(q)) : unique;
  }, [conversations, contacts.data, query, userId]);

  const toggle = (id) => setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const forward = async () => {
    setIsSending(true);
    const { openWith, send } = useChatStore.getState();
    try {
      for (const person of chosen) {
        const conversationId = await openWith(person);
        for (const message of messages) await send({ conversationId, forward: message });
      }
      toast(chosen.length > 1 ? `Forwarded to ${chosen.length} people` : 'Forwarded');
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Forward to"
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={forward} disabled={!chosen.length} isLoading={isSending} loadingLabel="Sending">
            {chosen.length > 1 ? `Forward to ${chosen.length}` : 'Forward'}
          </Button>
        </>
      )}
    >
      <label className="block">
        <span className="sr-only">Search people</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" className="field" />
      </label>
      <ul className="mt-3 max-h-[40dvh] overflow-y-auto">
        {people.map((person) => {
          const isChosen = chosen.includes(person._id);
          return (
            <li key={person._id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isChosen}
                onClick={() => toggle(person._id)}
                className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-tint focus-visible:-outline-offset-2"
              >
                <Avatar src={person.profile?.avatar} username={person.username} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{displayName(person)}</span>
                  <span className="block truncate text-sm text-muted">@{person.username}</span>
                </span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-chip border-2 ${isChosen ? 'border-primary bg-primary text-background' : 'border-line-strong'}`}>
                  {isChosen && <Check size={14} className="[--icon-stroke:2.5]" aria-hidden="true" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {contacts.status === 'loading' && !people.length && <RowSkeletons count={3} />}
      {contacts.status !== 'loading' && !people.length && <p className="py-6 text-center text-muted">Nobody by that name.</p>}
    </Modal>
  );
};

// A photo at full size.
export const Lightbox = ({ message, title, onClose }) => {
  const media = message?.media;
  const { url } = useMediaUrl(media, Boolean(message));

  useEffect(() => {
    if (!message) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [message, onClose]);

  if (!message) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Photo from ${title}`} className="on-primary fixed inset-0 z-[80] flex animate-fade flex-col bg-text">
      <div className="flex items-center gap-3 px-3 py-2.5 text-background sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block text-sm text-background/75">{fullTime(message.createdAt)}</span>
        </span>
        {media.id && (
          <button type="button" onClick={() => downloadMedia(media).catch((e) => toast.error(e.message))} className="icon-button !text-background hover:!bg-background/15" aria-label="Download photo">
            <Download size={20} aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onClose} autoFocus className="icon-button !text-background hover:!bg-background/15" aria-label="Close photo">
          <X size={24} aria-hidden="true" />
        </button>
      </div>
      {/* Pressing beside the photo closes it; the button above does the same for keyboards. */}
      <div className="flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()} role="presentation">
        {url && <img src={url} alt={message.content || 'Photo'} className="max-h-full max-w-full rounded-control object-contain" />}
      </div>
      {message.content && <p className="px-6 pb-6 text-center text-background">{message.content}</p>}
    </div>,
    document.body
  );
};
