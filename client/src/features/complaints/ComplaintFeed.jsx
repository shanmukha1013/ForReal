import React, { useEffect, useRef } from 'react';
import { ComplaintSkeletons, ErrorState, Handoff, Spinner } from '@/components/ui';
import { ComplaintCard } from './ComplaintCard';

// Loads the next complaints shortly before the last one is reached.
const MoreComplaints = ({ feed }) => {
  const { hasMore, moreStatus, loadMore, complaints } = feed;
  const ref = useRef(null);
  const loadRef = useRef(loadMore);
  loadRef.current = loadMore;
  const isWatching = hasMore && moreStatus !== 'error';

  useEffect(() => {
    if (!isWatching) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadRef.current(), { rootMargin: '600px 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isWatching, complaints.length]);

  return (
    <>
      <div ref={ref} aria-hidden="true" />
      {moreStatus === 'loading' && <div className="flex justify-center py-6"><Spinner size={22} label="Loading more complaints" /></div>}
      {moreStatus === 'error' && (
        <p role="alert" className="py-5 text-center">
          The rest didn’t load. <button type="button" className="link" onClick={loadMore}>Try again</button>
        </p>
      )}
      {!hasMore && <p className="py-8 text-center text-sm text-muted">That’s everything.</p>}
    </>
  );
};

export const ComplaintFeed = ({ feed, actions, empty }) => (
  <Handoff isLoading={feed.status === 'loading'} label="Loading complaints" skeleton={<ComplaintSkeletons count={3} />}>
    {feed.status === 'error' ? (
      <ErrorState title="The complaints didn’t load" message={feed.error?.message} onRetry={feed.retry} />
    ) : feed.complaints.length === 0 ? empty : (
      <>
        <div className="rows">
          {feed.complaints.map((complaint) => <ComplaintCard key={complaint._id} complaint={complaint} actions={actions} />)}
        </div>
        <MoreComplaints feed={feed} />
      </>
    )}
  </Handoff>
);
