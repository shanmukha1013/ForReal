import React from 'react';
import { SearchExpand } from '@/components/ui';
import { RightRail } from './RightRail';

/*
 * One page inside the shell: the middle column with a bar across its top, and
 * the column of related things next to it.
 *
 * Every page except Messages is a <Page>, so titles, edges and gaps line up
 * from one page to the next. Pages do not set their own outer width, margins
 * or header. The numbers are the --page-* tokens in index.css.
 *
 *   title, description  what the bar says
 *   leading             a way back, for detail pages
 *   actions             buttons on the right of the bar
 *   aside               false gives the content the room of both columns;
 *                       blocks of its own replace the usual ones
 *   hasOwnSearch        for Explore, which is a search field
 */
export const Page = ({ title, description, leading, actions, aside = true, hasOwnSearch = false, children }) => (
  <div className="page" data-aside={aside || undefined}>
    <div className="page-main">
      <div className="flex h-(--shell-bar) items-center justify-between gap-4 border-b border-line bg-background px-(--page-pad) md:sticky md:top-0 md:z-20">
        <div className="flex min-w-0 items-center gap-2">
          {leading}
          {title && (
            <div className="min-w-0">
              <h1 className="truncate text-xl leading-tight">{title}</h1>
              {description && <p className="truncate text-sm leading-tight text-muted">{description}</p>}
            </div>
          )}
        </div>
        <div className="-mr-2 flex shrink-0 items-center gap-1">
          {actions}
          {!hasOwnSearch && (
            <SearchExpand
              className={`relative hidden md:block ${aside ? 'lg:hidden' : ''}`}
              fieldClassName="right-2 top-0 w-(--page-aside)"
            />
          )}
        </div>
      </div>
      {children}
    </div>
    {aside && <RightRail hasSearch={!hasOwnSearch}>{aside === true ? null : aside}</RightRail>}
  </div>
);
