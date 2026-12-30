import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import useNotificationStore from '@/store/useNotificationStore';
import { useSocketEvent, usePageTitle } from '@/hooks';
import { Avatar, Button, EmptyState, ErrorState, Handoff, PageHeader, RowSkeletons } from '@/components/ui';
import { describeNotification } from '@/lib/notifications';
import { timeAgo } from '@/lib/format';

export default function Notifications() {
  usePageTitle('Notifications');
  const setUnreadCount = useNotificationStore((s) => s.setUnreadCount);
  const [items, setItems] = useState([]);
  const [state, setState] = useState({ status: 'loading', page: 1, pages: 1 });

  const load = useCallback(async (page = 1) => {
    setState((s) => ({ ...s, status: page === 1 ? 'loading' : 'more' }));
    try {
      const res = await apiClient.get('/notifications', { params: { page, limit: 20 } });
      setItems((prev) => (page === 1 ? res.data.notifications : [...prev, ...res.data.notifications]));
      setUnreadCount(res.data.unreadCount);
      setState({ status: 'ready', page, pages: res.data.pages });
    } catch (error) {
      setState((s) => ({ ...s, status: 'error', error: error.message }));
    }
  }, [setUnreadCount]);

  useEffect(() => {
    load(1);
  }, [load]);

  useSocketEvent('notification', (notification) => {
    setItems((prev) => (prev.some((n) => n._id === notification._id) ? prev : [notification, ...prev]));
    setUnreadCount(useNotificationStore.getState().unreadCount + 1);
  });

  const unread = items.filter((n) => !n.isRead).length;

  const markAll = async () => {
    const snapshot = items;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await apiClient.put('/notifications/read-all');
    } catch (error) {
      setItems(snapshot);
      toast.error(error.message);
    }
  };

  const markOne = (n) => {
    if (n.isRead) return;
    setItems((prev) => prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item)));
    useNotificationStore.getState().decrement();
    apiClient.put(`/notifications/${n._id}/read`).catch(() => {});
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Replies, endorsements, follows and debate results."
        actions={unread > 0 && (
          <Button variant="secondary" size="sm" onClick={markAll}>
            <CheckCheck size={17} strokeWidth={2.25} aria-hidden="true" /> Mark all as read
          </Button>
        )}
      />

      <Handoff isLoading={state.status === 'loading'} label="Loading notifications" skeleton={<RowSkeletons count={5} />}>
        {state.status === 'error' && items.length === 0 ? (
          <ErrorState title="Your notifications didn’t load" message={state.error} onRetry={() => load(1)} />
        ) : items.length === 0 ? (
          <EmptyState title="No notifications yet" action={<Button to="/debates">Browse debates</Button>}>
            When somebody replies to your argument, endorses it or follows you, you’ll see it here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {items.map((n) => {
              const { text, link } = describeNotification(n);
              return (
                <li key={n._id}>
                  <Link
                    to={link}
                    onClick={() => markOne(n)}
                    className="flex items-start gap-3 py-4 transition-colors hover:bg-tint focus-visible:-outline-offset-2 sm:px-3"
                  >
                    <Avatar src={n.sender?.profile?.avatar} username={n.sender?.username} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-pretty leading-snug ${n.isRead ? 'text-muted' : 'font-semibold'}`}>{text}</span>
                      <time dateTime={n.createdAt} className="mt-1 block text-sm text-muted">{timeAgo(n.createdAt)}</time>
                    </span>
                    {!n.isRead && <span className="mt-0.5 shrink-0 rounded-chip bg-primary px-2 py-1 text-xs font-semibold leading-none text-background">New</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Handoff>

      {state.page < state.pages && items.length > 0 && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" onClick={() => load(state.page + 1)} isLoading={state.status === 'more'} loadingLabel="Loading">Load older</Button>
        </div>
      )}
    </div>
  );
}
