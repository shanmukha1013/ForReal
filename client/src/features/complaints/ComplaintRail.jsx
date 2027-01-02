import React from 'react';
import { Link } from 'react-router-dom';
import { Skeleton } from '@/components/ui';
import { Block } from '@/layouts/RightRail';
import { COMPLAINT_STATUS, categoryOf, placeOf } from '@/lib/complaints';
import { compact, plural, timeAgo } from '@/lib/format';
import { ComplaintStatus } from './Badges';
import { useComplaintOverview } from './useComplaintOverview';

const ROW = 'row-link px-4 py-2.5 focus-visible:-outline-offset-2';

const ComplaintRow = ({ to, title, children }) => (
  <li>
    <Link to={to} className={`block ${ROW}`}>
      <span className="line-clamp-2 font-semibold leading-snug">{title}</span>
      <span className="mt-0.5 flex justify-between gap-3 text-sm text-muted">{children}</span>
    </Link>
  </li>
);

const STATUS_COUNTS = { OPEN: 'open', UNDER_REVIEW: 'underReview', ACTION_REPORTED: 'actionReported', RESOLVED: 'resolved', CLOSED: 'closed' };

/*
 * What goes on around the complaints, from real counts. A block without
 * anything to show is left out. Beside the page on a wide screen, in a dialog
 * on a small one.
 */
export const ComplaintRail = () => {
  const { data, status } = useComplaintOverview();
  if (status === 'loading') {
    return <Block title="Trending categories"><div className="mt-3 space-y-3 px-4 pb-1"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div></Block>;
  }
  const { stats = {}, community = {}, trending = [], mostSupported = [], recentlyResolved = [], latestChanges = [] } = data || {};

  return (
    <>
      {trending.length > 0 && (
        <Block title="Trending categories" link={<span className="text-sm text-muted">Last 30 days</span>}>
          <ul className="mt-1">
            {trending.map(({ category, raised }) => {
              const { icon: Icon, label } = categoryOf(category);
              return (
                <li key={category}>
                  <Link to={`/complaints?category=${category}`} className={`flex items-center gap-3 ${ROW}`}>
                    <Icon size={18} className="text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
                    <span className="tabular text-sm text-muted">{raised}<span className="sr-only"> raised</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      {mostSupported.length > 0 && (
        <Block title="Most supported" link={<Link to="/complaints?sort=supported" className="link text-sm">See all</Link>}>
          <ul className="mt-1">
            {mostSupported.map((c) => (
              <ComplaintRow key={c._id} to={`/complaints/${c._id}`} title={c.title}>
                <span className="truncate">{placeOf(c.location) || categoryOf(c.category).label}</span>
                <span className="tabular shrink-0">{plural(c.supportCount, 'supporter')}</span>
              </ComplaintRow>
            ))}
          </ul>
        </Block>
      )}

      {recentlyResolved.length > 0 && (
        <Block title="Recently resolved" link={<Link to="/complaints?sort=resolved" className="link text-sm">See all</Link>}>
          <ul className="mt-1">
            {recentlyResolved.map((c) => (
              <ComplaintRow key={c._id} to={`/complaints/${c._id}#history`} title={c.title}>
                <span className="truncate">{placeOf(c.location) || categoryOf(c.category).label}</span>
                <time dateTime={c.resolvedAt} className="shrink-0">{timeAgo(c.resolvedAt)}</time>
              </ComplaintRow>
            ))}
          </ul>
        </Block>
      )}

      {latestChanges.length > 0 && (
        <Block title="Latest updates">
          <ul className="mt-1">
            {latestChanges.map(({ _id, to, createdAt, complaint }) => (
              <ComplaintRow key={_id} to={`/complaints/${complaint._id}#history`} title={complaint.title}>
                <span>Now {COMPLAINT_STATUS[to]?.label.toLowerCase()}</span>
                <time dateTime={createdAt} className="shrink-0">{timeAgo(createdAt)}</time>
              </ComplaintRow>
            ))}
          </ul>
        </Block>
      )}

      {stats.total > 0 && (
        <Block title="The community so far">
          <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-1">
            {[
              [community.people, community.people === 1 ? 'person spoke up' : 'people spoke up'],
              [community.thisWeek, 'raised this week'],
              [community.supports, community.supports === 1 ? 'time supported' : 'times supported'],
              [community.comments, community.comments === 1 ? 'comment' : 'comments'],
            ].map(([count, label]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="tabular text-xl font-bold text-primary">{compact(count)}</dd>
              </div>
            ))}
          </dl>
        </Block>
      )}

      <Block title="What each status means">
        <dl className="mt-2.5 space-y-3 px-4 pb-1">
          {Object.entries(COMPLAINT_STATUS).map(([id, { meaning }]) => (
            <div key={id}>
              <dt className="flex items-center justify-between gap-3">
                <ComplaintStatus status={id} isLink />
                {stats.total > 0 && <span className="tabular text-sm text-muted">{stats[STATUS_COUNTS[id]]}</span>}
              </dt>
              <dd className="mt-1 text-sm text-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
      </Block>
    </>
  );
};
