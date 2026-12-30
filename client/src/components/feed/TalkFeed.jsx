import React, { useEffect, useRef } from 'react';
import { useTalkActions } from '@/hooks/useTalkActions';
import { EmptyState, ErrorState, Handoff } from '@/components/ui/Feedback';
import { TalkSkeletons } from '@/components/ui/Skeletons';
import { Spinner } from '@/components/ui/Spinner';
import { TalkCard } from './TalkCard';

// Renders a paginated list of talks from a useFeed() instance with infinite
// scroll, loading, error and empty states.
export const TalkFeed = ({ feed, empty }) => {
  const { talks, isLoading, hasMore, hasLoaded, error, fetchTalks, updateTalk, removeTalk, prependTalk } = feed;
  const actions = useTalkActions({ talks, updateTalk, removeTalk, prependTalk });
  const sentinelRef = useRef(null);

  useEffect(() => {
    fetchTalks({ refresh: true });
  }, [fetchTalks]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || error) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) fetchTalks();
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchTalks, hasMore, error, talks.length]);

  const renderList = () => {
    if (error && talks.length === 0) {
      return <ErrorState title="The feed didn’t load" message={error} onRetry={() => fetchTalks({ refresh: true })} />;
    }
    if (talks.length === 0) return empty || <EmptyState title="Nothing here yet" />;

    return (
      <>
        <div className="-mx-4 divide-y divide-line border-b border-line">
          {talks.map((talk) => (
            <TalkCard
              key={talk._id}
              talk={talk}
              onReaction={actions.handleReaction}
              onBookmark={actions.handleBookmark}
              onDelete={actions.handleDelete}
              onUpdate={actions.handleUpdate}
              onPatch={updateTalk}
            />
          ))}
        </div>

        <div ref={sentinelRef} aria-hidden="true" />

        {isLoading && <div className="flex justify-center py-6"><Spinner size={22} /></div>}
        {error && (
          <p role="alert" className="py-5 text-center text-[0.9375rem]">
            The rest of the feed didn’t load. <button type="button" className="link" onClick={() => fetchTalks()}>Try again</button>
          </p>
        )}
        {!hasMore && <p className="py-6 text-center text-sm text-muted">You’ve reached the end.</p>}
      </>
    );
  };

  // Keyed on the first load only: later pages append under what is there.
  return (
    <Handoff isLoading={!hasLoaded && talks.length === 0} label="Loading talks" skeleton={<TalkSkeletons count={3} />}>
      {renderList()}
    </Handoff>
  );
};
