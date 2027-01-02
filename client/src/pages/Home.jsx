import React, { useRef } from 'react';
import { CreateTalk, TalkFeed } from '@/components/feed';
import { Button } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { TALK_STARTERS } from '@/lib/starters';
import { useFeed, usePageTitle } from '@/hooks';

export default function Home() {
  usePageTitle('Feed');
  const feed = useFeed();
  const composerRef = useRef(null);

  return (
    <Page title="Feed" description="Short takes that are open to challenge.">
      <CreateTalk
        ref={composerRef}
        onOptimistic={feed.prependTalk}
        onCreated={feed.replaceTalk}
        onFailed={feed.removeTalk}
        starters={TALK_STARTERS}
      />

      <TalkFeed
        feed={feed}
        end={(
          <div className="flex flex-col items-center px-(--page-pad) py-12 text-center">
            <h2 className="text-xl">Nothing left to challenge.</h2>
            <p className="mb-5 mt-1.5 text-muted">Ask a question and let people pick a side.</p>
            <Button to="/debates?new=1">Open a debate</Button>
          </div>
        )}
        empty={(
          <div className="block-x">
            <h2 className="text-lg">Nobody has posted yet</h2>
            <p className="mt-1 text-muted">Yours would be the first. Start with something you actually believe.</p>
            <button type="button" className="link mt-3" onClick={() => composerRef.current?.focus()}>Write a talk</button>
          </div>
        )}
      />
    </Page>
  );
}
