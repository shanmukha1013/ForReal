import React, { Suspense, useEffect } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Scale, Newspaper, Compass, MessageCircle, Bell, User, Settings, LogOut, Plus, ChevronsUpDown } from 'lucide-react';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import useNotificationStore from '@/store/useNotificationStore';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { useGlide } from '@/hooks/useGlide';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Avatar, Button, ErrorBoundary, Loader, LogoMark, Mark, Menu, SearchExpand, Wordmark } from '@/components/ui';
import { displayName } from '@/lib/format';
import { describeNotification } from '@/lib/notifications';
import { HOUSE_RULES, MARKS } from '@/lib/marks';

const NAV = [
  { to: '/debates', icon: Scale, label: 'Debates' },
  { to: '/home', icon: Newspaper, label: 'Feed' },
  { to: '/explore', icon: Compass, label: 'Explore' },
  { to: '/messages', icon: MessageCircle, label: 'Messages' },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: true },
];

const Badge = ({ count, className = '' }) =>
  count > 0 ? (
    <span className={`tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-background ${className}`}>
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  ) : null;

const Sidebar = ({ user, unread, accountItems, pathname }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);
  const items = [...NAV, { to: `/profile/${user?.username}`, icon: User, label: 'Profile' }];

  return (
    <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col border-r border-line px-3 py-5 md:flex lg:w-60 lg:px-4">
      <Link to="/debates" className="mb-7 flex h-10 w-fit items-center self-center rounded-control lg:self-start lg:px-2" aria-label="ForReal, all debates">
        <span className="hidden lg:flex"><Wordmark size={27} /></span>
        <LogoMark size={32} className="lg:hidden" />
      </Link>

      <nav aria-label="Primary">
        <div ref={containerRef} className="relative flex flex-col gap-1">
          <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
          {items.map(({ to, icon: Icon, label, badge }) => (
            <NavLink
              key={label}
              to={to}
              title={label}
              className={({ isActive }) =>
                `relative z-[1] flex h-11 items-center justify-center gap-3 rounded-control text-[15px] transition-colors duration-(--dur-state) lg:justify-start lg:px-3 ${
                  isActive ? 'font-semibold text-primary' : 'font-medium text-muted hover:text-primary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={21} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                  <span className="sr-only lg:not-sr-only">{label}</span>
                  {badge && <Badge count={unread} className="absolute right-0 top-0 lg:static lg:ml-auto" />}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <Button to="/debates?new=1" className="mt-5 !px-0" aria-label="Open a debate">
        <Plus size={19} strokeWidth={2.4} aria-hidden="true" />
        <span className="hidden lg:inline">Open a debate</span>
      </Button>

      <div className="mt-auto">
        <Menu
          items={accountItems}
          label="Account menu"
          align="start"
          matchWidth
          triggerClassName="flex w-full items-center justify-center gap-3 rounded-control p-1.5 text-left transition-colors hover:bg-tint-strong aria-expanded:bg-tint-strong lg:justify-start"
        >
          <Avatar src={user?.profile?.avatar} username={user?.username} size="md" />
          <span className="hidden min-w-0 flex-1 lg:block">
            <span className="block truncate text-[15px] font-semibold leading-tight">{displayName(user)}</span>
            <span className="block truncate text-[13px] text-muted">@{user?.username}</span>
          </span>
          <ChevronsUpDown size={16} className="hidden shrink-0 text-muted lg:block" aria-hidden="true" />
        </Menu>
      </div>
    </aside>
  );
};

const MobileTopBar = ({ user, unread, accountItems, showSearch }) => (
  <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-background pl-4 pr-2 md:hidden">
    <Link to="/debates" className="flex rounded-control" aria-label="ForReal, all debates"><Wordmark size={25} /></Link>
    <div className="flex items-center">
      {showSearch && <SearchExpand fieldClassName="inset-x-3 top-[7px]" />}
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

const MobileTabBar = ({ profilePath, pathname }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);
  const items = [...NAV.filter((n) => !n.badge), { to: profilePath, icon: User, label: 'Profile' }];

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background px-2 pt-1.5 md:hidden" aria-label="Primary">
      <div ref={containerRef} className="relative grid grid-cols-5">
        <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={label}
            to={to}
            className={({ isActive }) =>
              `relative z-[1] flex h-12 flex-col items-center justify-center gap-0.5 rounded-control text-[11px] transition-colors duration-(--dur-state) active:scale-95 ${
                isActive ? 'font-semibold text-primary' : 'font-medium text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={21} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

const RightRail = () => {
  const reducedMotion = useReducedMotion();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[304px] shrink-0 overflow-y-auto py-9 pl-8 pr-4 xl:block" aria-label="About ForReal">
      <section>
        <h2 className="text-[15px] tracking-normal">What the marks mean</h2>
        <dl className="mt-4 space-y-4">
          {MARKS.map(({ id, tone, label, text }) => (
            <div key={id}>
              <dt><Mark tone={tone}>{label}</Mark></dt>
              <dd className="mt-1.5 text-sm text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-[15px] tracking-normal">House rules</h2>
        <ul className="mt-3 space-y-2.5 text-sm text-muted">
          {HOUSE_RULES.map(({ rule, detail }) => (
            <li key={rule}><strong className="font-semibold text-text">{rule}</strong> {detail}</li>
          ))}
        </ul>
      </section>

      <p className="mt-8 flex gap-4 border-t border-line pt-5 text-sm">
        {!reducedMotion && <Link to="/welcome?replay=1" className="link">Watch the intro</Link>}
        <a href="https://github.com/shanmukha1013/ForReal" target="_blank" rel="noopener noreferrer" className="link">Source code</a>
      </p>
    </aside>
  );
};

export const MainLayout = () => {
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const logout = useAuthStore((s) => s.logout);
  const unread = useNotificationStore((s) => s.unreadCount);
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
  // Comparing two sides and reading a conversation both need the width.
  const isWide = /^\/debates\/./.test(pathname) || pathname === '/messages';

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1280px]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-background">
        Skip to content
      </a>

      <Sidebar user={user} unread={unread} accountItems={accountItems} pathname={pathname} />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar user={user} unread={unread} accountItems={accountItems} showSearch={pathname !== '/explore'} />
        <main id="main" tabIndex={-1} className={`w-full flex-1 px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-9 ${isWide ? '' : 'mx-auto max-w-[744px]'}`}>
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {!isWide && <RightRail />}

      <MobileTabBar profilePath={profilePath} pathname={pathname} />
    </div>
  );
};
