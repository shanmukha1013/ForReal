import React, { useRef } from 'react';
import { CreateTalk, TalkFeed } from '@/components/feed';
import { PageHeader, SearchExpand } from '@/components/ui';
import { TALK_STARTERS } from '@/lib/starters';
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
        starters={TALK_STARTERS}
      />

      <div className="mt-3">
        <TalkFeed
          feed={feed}
          empty={(
            <div className="mt-6 rounded-card border border-line px-6 py-7">
              <h2 className="text-xl">Nobody has posted yet</h2>
              <p className="mt-1 text-muted">Yours would be the first. Start with something you actually believe.</p>
              <button type="button" className="link mt-3" onClick={() => composerRef.current?.focus()}>Write a talk</button>
            </div>
          )}
        />
      </div>
    </div>
  );
}
