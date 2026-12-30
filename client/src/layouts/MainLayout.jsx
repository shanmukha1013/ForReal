import React, { Suspense, useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Settings, User } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import useNotificationStore from '@/store/useNotificationStore';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { ErrorBoundary, Loader } from '@/components/ui';
import { ChatSync } from '@/features/chat/ChatSync';
import useChatStore, { selectUnreadChats } from '@/store/useChatStore';
import { describeNotification } from '@/lib/notifications';
import { MobileTabBar, MobileTopBar } from './MobileNav';
import { Sidebar } from './Sidebar';
import { navItems } from './navItems';

/*
 * The shell around every signed-in page: the menu, then the page. The grid is
 * the same on every route. A page fills the second column with <Page>, or
 * with panes of its own (Messages).
 */
export const MainLayout = () => {
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const logout = useAuthStore((s) => s.logout);
  const unread = useNotificationStore((s) => s.unreadCount);
  const unreadChats = useChatStore(selectUnreadChats);
  const fetchUnreadCount = useNotificationStore((s) => s.fetchUnreadCount);
  const incrementUnread = useNotificationStore((s) => s.increment);
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthed = status === 'authenticated';
  const { pathname } = location;

  useEffect(() => {
    if (isAuthed) fetchUnreadCount();
  }, [isAuthed, fetchUnreadCount]);

  // Scroll to top on navigation (but not when only the query string changes).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useSocketEvent('notification', (notification) => {
    if (pathname === '/notifications') return;
    incrementUnread();
    const { text, link } = describeNotification(notification);
    // No need to announce what is already on screen.
    if (link !== pathname) toast(text, { id: notification._id });
  }, isAuthed);

  if (status === 'checking') return <Loader label="Restoring your session" />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location }} />;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const items = navItems(user?.username);
  const accountItems = [
    { label: 'Profile', icon: User, to: `/profile/${user?.username}` },
    { label: 'Settings', icon: Settings, to: '/settings' },
    { label: 'Sign out', icon: LogOut, onSelect: handleLogout },
  ];
  const badges = { notifications: unread, chats: unreadChats };
  // Chat panes scroll by themselves, so the page as a whole stays put.
  const isChat = pathname === '/messages';
  // On a phone an open chat takes the whole screen.
  const isThread = isChat && /[?&](c|user)=/.test(location.search);

  return (
    <div className="shell" data-fixed={isChat || undefined}>
      <ChatSync />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-background">
        Skip to content
      </a>

      <Sidebar user={user} items={items} badges={badges} accountItems={accountItems} pathname={pathname} />

      <div className="flex min-h-0 min-w-0 flex-col">
        {!isThread && <MobileTopBar user={user} unread={unread} accountItems={accountItems} showSearch={pathname !== '/explore'} />}
        <main id="main" tabIndex={-1} className={`min-h-0 flex-1 ${isChat && !isThread ? 'max-md:pb-(--shell-tabs)' : ''}`}>
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {!isThread && <MobileTabBar items={items} pathname={pathname} badges={badges} />}
    </div>
  );
};
