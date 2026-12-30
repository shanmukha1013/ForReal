import React from 'react';
import { SearchExpand } from '@/components/ui';
import { RightRail } from './RightRail';

/*
 * One page inside the shell: a bar across the top, the content under it, and
 * the column of related things on the right.
 *
 * Every page except Messages is a <Page>, so titles, edges and gaps line up
 * from one page to the next. Pages do not set their own outer width, margins
 * or header. The numbers are the --page-* tokens in index.css.
 *
 *   title, description  what the bar says
 *   leading             in place of a title: a way back, for detail pages
 *   actions             buttons on the right of the bar
 *   aside               false gives the content the full width
 *   hasOwnSearch        for Explore, which is a search field
 */
export const Page = ({ title, description, leading, actions, aside = true, hasOwnSearch = false, children }) => (
  <>
    <div className="flex h-(--shell-bar) border-b border-line bg-background md:sticky md:top-0 md:z-20">
      <div className="page-frame flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          {leading}
          {title && (
            <div className="min-w-0">
              <h1 className="truncate text-[1.25rem] leading-tight">{title}</h1>
              {description && <p className="truncate text-sm leading-tight text-muted">{description}</p>}
            </div>
          )}
        </div>
        <div className="-mr-2.5 flex shrink-0 items-center gap-1">
          {actions}
          {!hasOwnSearch && <SearchExpand className="relative hidden md:block" fieldClassName="right-2.5 top-0 w-(--page-aside)" />}
        </div>
      </div>
    </div>

    <div className={`page-frame page-body ${aside ? 'page-body-aside' : ''}`}>
      <div className="min-w-0">{children}</div>
      {aside && <RightRail />}
    </div>
  </>
);
