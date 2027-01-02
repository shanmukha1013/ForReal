import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Megaphone } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import useNotificationStore from '@/store/useNotificationStore';
import { useSocketEvent, usePageTitle } from '@/hooks';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { notificationsQuery } from '@/lib/queries';
import { Avatar, Button, EmptyState, ErrorState, Handoff, RowSkeletons } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { describeNotification } from '@/lib/notifications';
import { displayName, timeAgo } from '@/lib/format';

export default function Notifications() {
  usePageTitle('Notifications');
  const setUnreadCount = useNotificationStore((s) => s.setUnreadCount);
  const first = useCachedQuery(notificationsQuery());
  const [rest, setRest] = useState({ items: [], page: 1, status: 'ready' });
  const firstItems = first.data?.notifications || [];
  const items = [...firstItems, ...rest.items.filter((n) => !firstItems.some((f) => f._id === n._id))];

  useEffect(() => {
    if (first.data) setUnreadCount(first.data.unreadCount);
  }, [first.data, setUnreadCount]);

  // Every change goes to both the first page and the older ones.
  const setItems = (update) => {
    first.setData((data) => data && { ...data, notifications: update(data.notifications), unreadCount: useNotificationStore.getState().unreadCount });
    setRest((r) => ({ ...r, items: update(r.items) }));
  };

  const loadOlder = async () => {
    const page = rest.page + 1;
    setRest((r) => ({ ...r, status: 'loading' }));
    try {
      const res = await apiClient.get('/notifications', { params: { page, limit: 20 } });
      setRest((r) => ({ items: [...r.items, ...res.data.notifications], page, status: 'ready' }));
    } catch (error) {
      setRest((r) => ({ ...r, status: 'ready' }));
      toast.error(error.message);
    }
  };

  useSocketEvent('notification', (notification) => {
    if (items.some((n) => n._id === notification._id)) return;
    setUnreadCount(useNotificationStore.getState().unreadCount + 1);
    first.setData((data) => data && { ...data, notifications: [notification, ...data.notifications], unreadCount: useNotificationStore.getState().unreadCount });
  });

  const unread = items.filter((n) => !n.isRead).length;

  const markAll = async () => {
    setUnreadCount(0);
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await apiClient.put('/notifications/read-all');
    } catch (error) {
      toast.error(error.message);
      first.retry();
    }
  };

  const markOne = (n) => {
    if (n.isRead) return;
    useNotificationStore.getState().decrement();
    setItems((prev) => prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item)));
    apiClient.put(`/notifications/${n._id}/read`).catch(() => {});
  };

  return (
    <Page
      title="Notifications"
      description="Replies, follows, debate results and complaints."
      actions={unread > 0 && (
        <button type="button" className="action" onClick={markAll}>
          <CheckCheck size={18} aria-hidden="true" /> Mark all as read
        </button>
      )}
    >
      <Handoff isLoading={first.status === 'loading'} label="Loading notifications" skeleton={<RowSkeletons count={5} isPanel />}>
        {first.status === 'error' ? (
          <ErrorState title="Your notifications didn’t load" message={first.error?.message} onRetry={first.retry} />
        ) : items.length === 0 ? (
          <EmptyState title="No notifications yet" action={<Button to="/debates">Browse debates</Button>}>
            When somebody replies to your argument, endorses it or follows you, you’ll see it here.
          </EmptyState>
        ) : (
          <ul className="rows">
            {items.map((n) => {
              const { text, link } = describeNotification(n);
              // The name leads; the rest of the sentence is read after it.
              const name = displayName(n.sender);
              const hasName = text.startsWith(`${name} `);
              return (
                <li key={n._id}>
                  <Link
                    to={link}
                    onClick={() => markOne(n)}
                    className={`row row-link flex items-start gap-3 focus-visible:-outline-offset-2 ${n.isRead ? '' : 'bg-tint'}`}
                  >
                    {n.sender || n.entityModel !== 'Complaint'
                      ? <Avatar src={n.sender?.profile?.avatar} username={n.sender?.username} size="md" />
                      : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ivory text-primary"><Megaphone size={20} aria-hidden="true" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block text-pretty leading-snug">
                        {hasName ? <><strong className="font-bold">{name}</strong>{text.slice(name.length)}</> : text}
                      </span>
                      <time dateTime={n.createdAt} className="mt-0.5 block text-sm text-muted">{timeAgo(n.createdAt)}</time>
                    </span>
                    {!n.isRead && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary"><span className="sr-only">New</span></span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Handoff>

      {rest.page < (first.data?.pages || 1) && items.length > 0 && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" onClick={loadOlder} isLoading={rest.status === 'loading'} loadingLabel="Loading">Load older</Button>
        </div>
      )}
    </Page>
  );
}
