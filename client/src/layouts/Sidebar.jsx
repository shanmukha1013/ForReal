import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronsUpDown, Plus } from 'lucide-react';
import { useGlide } from '@/hooks/useGlide';
import { Avatar, Button, LogoMark, Menu } from '@/components/ui';
import { displayName } from '@/lib/format';
import { isCurrent } from './navItems';
import { UnreadBadge } from './UnreadBadge';

/*
 * The app's menu, and the only one. It is the first column of the shell and
 * takes nothing from the page: no route may resize, move or restyle it. Its
 * width is --shell-nav, which changes with the window only (icons on tablets,
 * icons and labels from 1024px).
 */
export const Sidebar = ({ user, items, badges, accountItems, pathname }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-3 pb-3 md:flex">
      <Link
        to="/debates"
        className="flex h-(--shell-bar) shrink-0 items-center self-center rounded-control lg:self-start lg:px-3"
        aria-label="ForReal, all debates"
      >
        <LogoMark size="2.25rem" />
      </Link>

      <nav aria-label="Primary" className="mt-2">
        <div ref={containerRef} className="relative flex flex-col gap-1">
          <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
          {items.map((item) => {
            const { to, icon: Icon, label, badge, warm } = item;
            const isActive = isCurrent(item, pathname);
            return (
              <Link
                key={label}
                to={to}
                title={label}
                onPointerEnter={warm}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative z-[1] flex h-12 items-center justify-center gap-4 rounded-control text-[1.125rem] transition-colors duration-(--dur-state) lg:justify-start lg:px-3 ${
                  isActive ? 'font-bold text-primary' : 'text-text hover:bg-tint hover:text-primary'
                }`}
              >
                <Icon size={24} strokeWidth={isActive ? 2.4 : 1.9} className="shrink-0" aria-hidden="true" />
                <span className="sr-only lg:not-sr-only">{label}</span>
                {badge && <UnreadBadge count={badges[badge]} className="absolute right-0 top-0 lg:static lg:ml-auto" />}
              </Link>
            );
          })}
        </div>
      </nav>

      <Button to="/debates?new=1" className="mt-4 shrink-0 !px-0" aria-label="Open a debate">
        <Plus size={19} strokeWidth={2.4} aria-hidden="true" />
        <span className="hidden lg:inline">Open a debate</span>
      </Button>

      <div className="mt-auto pt-3">
        <Menu
          items={accountItems}
          label="Account menu"
          align="start"
          matchWidth
          triggerClassName="flex w-full items-center justify-center gap-3 rounded-control p-1.5 text-left transition-colors hover:bg-tint-strong aria-expanded:bg-tint-strong lg:justify-start"
        >
          <Avatar src={user?.profile?.avatar} username={user?.username} size="md" className="max-lg:!h-9 max-lg:!w-9" />
          <span className="hidden min-w-0 flex-1 lg:block">
            <span className="block truncate font-bold leading-tight">{displayName(user)}</span>
            <span className="block truncate text-sm leading-tight text-muted">@{user?.username}</span>
          </span>
          <ChevronsUpDown size={16} className="hidden shrink-0 text-muted lg:block" aria-hidden="true" />
        </Menu>
      </div>
    </aside>
  );
};
