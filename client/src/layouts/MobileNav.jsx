import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, Plus } from 'lucide-react';
import { useGlide } from '@/hooks/useGlide';
import { Avatar, LogoMark, Menu, SearchExpand } from '@/components/ui';
import { isCurrent } from './navItems';
import { UnreadBadge } from './UnreadBadge';

export const MobileTopBar = ({ user, unread, accountItems, showSearch }) => (
  <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between border-b border-line bg-background pl-4 pr-2 md:hidden">
    <Link to="/debates" className="flex rounded-control" aria-label="ForReal, all debates"><LogoMark size={32} /></Link>
    <div className="flex items-center">
      {showSearch && <SearchExpand fieldClassName="inset-x-3 top-[0.4375rem]" />}
      <Link to="/debates?new=1" className="icon-button" aria-label="Open a debate">
        <Plus size={22} strokeWidth={2.25} aria-hidden="true" />
      </Link>
      <Link to="/notifications" className="icon-button relative" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <Bell size={21} strokeWidth={2.25} aria-hidden="true" />
        <UnreadBadge count={unread} className="absolute -right-0.5 top-0" />
      </Link>
      <Menu items={accountItems} label="Account menu">
        <Avatar src={user?.profile?.avatar} username={user?.username} size="sm" />
      </Menu>
    </div>
  </header>
);

// Notifications sit in the top bar on a phone, which leaves five tabs.
export const MobileTabBar = ({ items, pathname, badges }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background px-2 pt-1.5 md:hidden" aria-label="Primary">
      <div ref={containerRef} className="relative grid grid-cols-5">
        <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
        {items.filter((item) => item.badge !== 'notifications').map((item) => {
          const { to, icon: Icon, label, badge, warm } = item;
          const isActive = isCurrent(item, pathname);
          return (
            <Link
              key={label}
              to={to}
              onPointerDown={warm}
              aria-current={isActive ? 'page' : undefined}
              className={`relative z-[1] flex h-12 flex-col items-center justify-center gap-0.5 rounded-control text-[0.6875rem] transition-colors duration-(--dur-state) active:scale-95 ${
                isActive ? 'font-semibold text-primary' : 'font-medium text-muted'
              }`}
            >
              <Icon size={22} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
              {label}
              {badge && <UnreadBadge count={badges[badge]} className="absolute left-1/2 top-0 ml-1" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
