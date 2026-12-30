import React, { Suspense, useEffect } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Scale, Newspaper, Compass, MessageCircle, Bell, User, Settings, LogOut, Plus, ChevronsUpDown } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import useNotificationStore from '@/store/useNotificationStore';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { useGlide } from '@/hooks/useGlide';
import { Avatar, Button, ErrorBoundary, Loader, LogoMark, Menu, SearchExpand } from '@/components/ui';
import { ChatSync } from '@/features/chat/ChatSync';
import useChatStore, { selectUnreadChats } from '@/store/useChatStore';
import { displayName } from '@/lib/format';
import { describeNotification } from '@/lib/notifications';
import { contactsQuery, debateListQuery, notificationsQuery, prefetch } from '@/lib/queries';
import { RightRail } from './RightRail';

const NAV = [
  { to: '/debates', icon: Scale, label: 'Debates', warm: () => prefetch(debateListQuery()) },
  { to: '/home', icon: Newspaper, label: 'Feed' },
  { to: '/explore', icon: Compass, label: 'Explore' },
  { to: '/messages', icon: MessageCircle, label: 'Messages', badge: 'chats', warm: () => prefetch(contactsQuery()) },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: 'notifications', warm: () => prefetch(notificationsQuery()) },
];

const Badge = ({ count, className = '' }) =>
  count > 0 ? (
    <span className={`tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-background ${className}`}>
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  ) : null;

// `isCompact` leaves only the icons, which gives a chat the whole screen.
const Sidebar = ({ user, badges, accountItems, pathname, isCompact }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);
  const items = [...NAV, { to: `/profile/${user?.username}`, icon: User, label: 'Profile' }];

  return (
    <aside className={`sticky top-0 hidden h-dvh w-[4.75rem] shrink-0 flex-col border-r border-line px-3 py-3 md:flex ${isCompact ? '' : 'xl:w-[18.25rem] xl:px-4'}`}>
      <Link to="/debates" className={`mb-3 flex w-fit items-center self-center rounded-control p-1.5 ${isCompact ? '' : 'xl:self-start'}`} aria-label="ForReal, all debates">
        <LogoMark size="2.4rem" />
      </Link>

      <nav aria-label="Primary">
        <div ref={containerRef} className="relative flex flex-col gap-1">
          <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
          {items.map(({ to, icon: Icon, label, badge, warm }) => (
            <NavLink
              key={label}
              to={to}
              title={label}
              onPointerEnter={warm}
              className={({ isActive }) =>
                `relative z-[1] flex h-12 items-center justify-center gap-4 rounded-control text-[1.2rem] transition-colors duration-(--dur-state) ${isCompact ? '' : 'xl:justify-start xl:px-3'} ${
                  isActive ? 'font-bold text-primary' : 'text-text hover:text-primary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={24} strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
                  <span className={isCompact ? 'sr-only' : 'sr-only xl:not-sr-only'}>{label}</span>
                  {badge && <Badge count={badges[badge]} className={`absolute right-0 top-0 ${isCompact ? '' : 'xl:static xl:ml-auto'}`} />}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <Button to="/debates?new=1" className="mt-4 !px-0" aria-label="Open a debate">
        <Plus size={19} strokeWidth={2.4} aria-hidden="true" />
        {!isCompact && <span className="hidden xl:inline">Open a debate</span>}
      </Button>

      <div className="mt-auto">
        <Menu
          items={accountItems}
          label="Account menu"
          align="start"
          matchWidth={!isCompact}
          triggerClassName={`flex w-full items-center justify-center gap-3 rounded-control p-1.5 text-left transition-colors hover:bg-tint-strong aria-expanded:bg-tint-strong ${isCompact ? '' : 'xl:justify-start'}`}
        >
          <Avatar src={user?.profile?.avatar} username={user?.username} size="md" />
          <span className={`min-w-0 flex-1 ${isCompact ? 'hidden' : 'hidden xl:block'}`}>
            <span className="block truncate font-bold leading-tight">{displayName(user)}</span>
            <span className="block truncate text-[0.9375rem] leading-tight text-muted">@{user?.username}</span>
          </span>
          {!isCompact && <ChevronsUpDown size={16} className="hidden shrink-0 text-muted xl:block" aria-hidden="true" />}
        </Menu>
      </div>
    </aside>
  );
};

const MobileTopBar = ({ user, unread, accountItems, showSearch }) => (
  <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-background pl-4 pr-2 md:hidden">
    <Link to="/debates" className="flex rounded-control" aria-label="ForReal, all debates"><LogoMark size={32} /></Link>
    <div className="flex items-center">
      {showSearch && <SearchExpand fieldClassName="inset-x-3 top-[0.4375rem]" />}
      <Link to="/debates?new=1" className="icon-button" aria-label="Open a debate">
        <Plus size={22} strokeWidth={2.25} aria-hidden="true" />
      </Link>
      <NavLink to="/notifications" className="icon-button relative" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <Bell size={21} strokeWidth={2.25} aria-hidden="true" />
        <Badge count={unread} className="absolute -right-0.5 top-0" />
      </NavLink>
      <Menu items={accountItems} label="Account menu">
        <Avatar src={user?.profile?.avatar} username={user?.username} size="sm" />
      </Menu>
    </div>
  </header>
);

const MobileTabBar = ({ profilePath, pathname, badges }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);
  const items = [...NAV.filter((n) => n.badge !== 'notifications'), { to: profilePath, icon: User, label: 'Profile' }];

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background px-2 pt-1.5 md:hidden" aria-label="Primary">
      <div ref={containerRef} className="relative grid grid-cols-5">
        <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
        {items.map(({ to, icon: Icon, label, badge, warm }) => (
          <NavLink
            key={label}
            to={to}
            onPointerDown={warm}
            className={({ isActive }) =>
              `relative z-[1] flex h-12 flex-col items-center justify-center gap-0.5 rounded-control text-[0.6875rem] transition-colors duration-(--dur-state) active:scale-95 ${
                isActive ? 'font-semibold text-primary' : 'font-medium text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={22} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                {label}
                {badge && <Badge count={badges[badge]} className="absolute left-1/2 top-0 ml-1" />}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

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

  const profilePath = `/profile/${user?.username}`;
  const accountItems = [
    { label: 'Profile', icon: User, to: profilePath },
    { label: 'Settings', icon: Settings, to: '/settings' },
    { label: 'Sign out', icon: LogOut, onSelect: handleLogout },
  ];
  const badges = { notifications: unread, chats: unreadChats };
  const isChat = pathname === '/messages';
  // On a phone an open chat takes the whole screen.
  const isThread = isChat && /[?&](c|user)=/.test(location.search);
  // Comparing two sides needs the width.
  const isWide = isChat || /^\/debates\/./.test(pathname);

  return (
    <div className={`flex w-full ${isChat ? 'h-dvh overflow-hidden' : 'min-h-dvh justify-center'}`}>
      <ChatSync />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-background">
        Skip to content
      </a>

      <Sidebar user={user} badges={badges} accountItems={accountItems} pathname={pathname} isCompact={isChat} />

      {/* The reading column and the rail together are as wide as a debate, so
          the menu stays in place from page to page. */}
      <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${isChat ? '' : isWide ? 'border-line md:max-w-[64.5rem] md:border-r' : 'border-line md:max-w-[40rem] md:border-r lg:basis-[40rem] lg:shrink-0'}`}>
        {!isThread && <MobileTopBar user={user} unread={unread} accountItems={accountItems} showSearch={pathname !== '/explore'} />}
        <main
          id="main"
          tabIndex={-1}
          className={isChat
            ? `min-h-0 w-full flex-1 md:pb-0 ${isThread ? '' : 'pb-[calc(3.9rem+env(safe-area-inset-bottom))]'}`
            : `w-full flex-1 px-4 pb-28 pt-4 md:pb-16 ${isWide ? 'md:px-7' : ''}`}
        >
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {!isWide && <RightRail pathname={pathname} />}

      {!isThread && <MobileTabBar profilePath={profilePath} pathname={pathname} badges={badges} />}
    </div>
  );
};
