import React, { useRef } from 'react';
import { CreateTalk, TalkFeed } from '@/components/feed';
import { Button, EmptyState, PageHeader, SearchExpand } from '@/components/ui';
import { useFeed, usePageTitle } from '@/hooks';

export default function Home() {
  usePageTitle('Feed');
  const feed = useFeed();
  const composerRef = useRef(null);

  return (
    <div>
      <PageHeader
        title="Feed"
        description="Short takes that are open to challenge. For a proper vote, open a debate."
        actions={<SearchExpand className="relative" fieldClassName="right-0 top-0 w-80" />}
        hideActionsOnMobile
      />

      <CreateTalk
        ref={composerRef}
        onOptimistic={feed.prependTalk}
        onCreated={feed.replaceTalk}
        onFailed={feed.removeTalk}
      />

      <div className="mt-3">
        <TalkFeed
          feed={feed}
          empty={(
            <EmptyState title="Nobody has posted yet" action={<Button onClick={() => composerRef.current?.focus()}>Write the first talk</Button>}>
              Start with something you actually believe.
            </EmptyState>
          )}
        />
      </div>
    </div>
  );
}
