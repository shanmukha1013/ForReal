import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronsUpDown, LogIn, Plus } from 'lucide-react';
import { useGlide } from '@/hooks/useGlide';
import { Avatar, Button, LogoMark, Menu } from '@/components/ui';
import { displayName } from '@/lib/format';
import { isCurrent } from './navItems';
import { UnreadBadge } from './UnreadBadge';

/*
 * The app's menu, and the only one. It is the first column of the shell and
 * takes nothing from the page: no route may resize, move or restyle it. Its
 * width is --shell-nav, which changes with the window only (icons at first,
 * icons and labels from 1280px). Its border is the left edge of every page.
 * Without an account it offers one in place of the account menu.
 */
export const Sidebar = ({ user, items, badges, accountItems, pathname, signInState }) => {
  const { containerRef, indicatorRef } = useGlide(pathname);

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-3 pb-3 md:flex">
      <Link
        to={user ? '/debates' : '/'}
        className="flex h-(--shell-bar) shrink-0 items-center self-center rounded-control xl:self-start xl:px-3"
        aria-label={user ? 'ForReal, all debates' : 'ForReal home'}
      >
        <LogoMark size="2.25rem" />
      </Link>

      <nav aria-label="Primary" className="mt-1">
        <div ref={containerRef} className="relative flex flex-col gap-0.5">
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
                className={`relative z-[1] flex h-12 items-center justify-center gap-4 rounded-control text-lg transition-[background-color,color,transform] duration-(--dur-state) active:scale-[0.98] xl:justify-start xl:px-3 ${
                  isActive ? 'font-bold text-primary [--icon-stroke:2.25]' : 'text-text hover:bg-tint hover:text-primary'
                }`}
              >
                <Icon size={24} aria-hidden="true" />
                <span className="sr-only xl:not-sr-only">{label}</span>
                {badge && <UnreadBadge count={badges[badge]} className="absolute right-0 top-0.5 xl:static xl:ml-auto" />}
              </Link>
            );
          })}
        </div>
      </nav>

      {user ? (
        <Button to="/debates?new=1" className="mt-4 shrink-0 !px-0" aria-label="Open a debate">
          <Plus size={20} aria-hidden="true" />
          <span className="hidden xl:inline">Open a debate</span>
        </Button>
      ) : (
        <>
          <Button to="/login" state={signInState} className="mt-4 shrink-0 !px-0" aria-label="Sign in">
            <LogIn size={20} className="xl:hidden" aria-hidden="true" />
            <span className="hidden xl:inline">Sign in</span>
          </Button>
          <Button to="/register" state={signInState} variant="secondary" className="mt-2 shrink-0 !px-0 max-xl:hidden">Create an account</Button>
        </>
      )}

      {user && <div className="mt-auto pt-3">
        <Menu
          items={accountItems}
          label="Account menu"
          align="start"
          matchWidth
          triggerClassName="flex w-full items-center justify-center gap-3 rounded-control p-1.5 text-left transition-colors hover:bg-tint-strong aria-expanded:bg-tint-strong xl:justify-start"
        >
          <Avatar src={user?.profile?.avatar} username={user?.username} size="md" className="max-xl:!h-9 max-xl:!w-9" />
          <span className="hidden min-w-0 flex-1 xl:block">
            <span className="block truncate font-bold leading-tight">{displayName(user)}</span>
            <span className="block truncate text-sm leading-tight text-muted">@{user?.username}</span>
          </span>
          <ChevronsUpDown size={16} className="hidden text-muted xl:block" aria-hidden="true" />
        </Menu>
      </div>}
    </aside>
  );
};
