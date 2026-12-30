import React, { useRef } from 'react';
import { CreateTalk, TalkFeed } from '@/components/feed';
import { Page } from '@/layouts/Page';
import { TALK_STARTERS } from '@/lib/starters';
import { useFeed, usePageTitle } from '@/hooks';

export default function Home() {
  usePageTitle('Feed');
  const feed = useFeed();
  const composerRef = useRef(null);

  return (
    <Page title="Feed" description="Short takes that are open to challenge. For a proper vote, open a debate.">
      <CreateTalk
        ref={composerRef}
        onOptimistic={feed.prependTalk}
        onCreated={feed.replaceTalk}
        onFailed={feed.removeTalk}
        starters={TALK_STARTERS}
      />

      <TalkFeed
        feed={feed}
        empty={(
          <div className="card p-4 max-md:mt-4">
            <h2 className="text-[1.125rem]">Nobody has posted yet</h2>
            <p className="mt-1 text-muted">Yours would be the first. Start with something you actually believe.</p>
            <button type="button" className="link mt-3" onClick={() => composerRef.current?.focus()}>Write a talk</button>
          </div>
        )}
      />
    </Page>
  );
}
