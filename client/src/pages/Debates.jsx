import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { DebateCard } from '@/features/debates/DebateCard';
import { CreateDebateModal } from '@/features/debates/CreateDebateModal';
import { DebateStarter } from '@/features/debates/DebateStarter';
import { Button, DebateCardSkeletons, ErrorState, Handoff, Menu, PageHeader, SearchExpand, Tabs } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { useCachedQuery } from '@/hooks/useCachedQuery';
import { CATEGORIES } from '@/lib/constants';
import { debateListQuery } from '@/lib/queries';

const SORTS = [
  { value: 'trending', label: 'Trending' },
  { value: 'newest', label: 'Newest' },
  { value: 'ending_soon', label: 'Ending soon' },
  { value: 'finished', label: 'Closed' },
];

const NO_PAGES = { key: '', debates: [], page: 1, status: 'ready' };

// Nothing is open: say so in one line and show what has been argued already.
const NothingOpen = ({ category, sort }) => {
  const isClosedView = sort === 'finished';
  const { data } = useCachedQuery(debateListQuery({ sort: 'finished', limit: 5 }), { enabled: !isClosedView });
  const closed = isClosedView ? [] : data?.debates || [];
  return (
    <div>
      <div className="rounded-card border border-line px-6 py-7">
        <h2 className="text-xl">
          {isClosedView ? 'No debates have closed yet' : category ? `Nobody is debating ${category.toLowerCase()} right now` : 'No open debates right now'}
        </h2>
        <p className="mt-1 text-muted">Use one of the ideas above, or ask your own question. Everyone will see it here.</p>
      </div>
      {closed.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-4 text-2xl">Already argued</h2>
          <div className="space-y-4">{closed.map((debate) => <DebateCard key={debate._id} debate={debate} heading="h3" />)}</div>
        </section>
      )}
    </div>
  );
};

export default function Debates() {
  usePageTitle('Debates');
  const [params, setParams] = useSearchParams();
  const sort = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : 'trending';
  const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : '';
  const createOpen = params.get('new') === '1';
  const [draft, setDraft] = useState(null);

  const first = useCachedQuery(debateListQuery({ sort, category }));
  const listKey = `${sort}:${category}`;
  const [rest, setRest] = useState(NO_PAGES);
  const more = rest.key === listKey ? rest : NO_PAGES;
  const firstPage = first.data?.debates || [];
  const debates = [...firstPage, ...more.debates.filter((d) => !firstPage.some((p) => p._id === d._id))];
  const pages = first.data?.pages || 1;

  const loadMore = async () => {
    const page = more.page + 1;
    setRest({ ...more, key: listKey, status: 'loading' });
    try {
      const data = await debateListQuery({ sort, category, page }).fetcher();
      setRest((r) => (r.key === listKey ? { key: listKey, debates: [...r.debates, ...data.debates], page, status: 'ready' } : r));
    } catch (error) {
      setRest((r) => (r.key === listKey ? { ...r, status: 'error', error: error.message } : r));
    }
  };

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key !== 'new' });
  };

  const start = (idea) => {
    setDraft(idea.title ? idea : null);
    updateParam('new', '1');
  };

  const topicItems = ['', ...CATEGORIES].map((c) => ({
    label: c || 'All topics',
    checked: category === c,
    onSelect: () => updateParam('category', c),
  }));

  return (
    <div>
      <PageHeader
        title="Debates"
        description="Pick a question, take a side, and say why."
        actions={<SearchExpand className="relative hidden md:block" fieldClassName="right-0 top-0 w-80" />}
        hideActionsOnMobile
      />

      <DebateStarter onStart={start} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Sort debates" tabs={SORTS} value={sort} onChange={(value) => updateParam('sort', value === 'trending' ? '' : value)} />
        <Menu items={topicItems} label={`Topic: ${category || 'all topics'}`} triggerClassName="action !text-base !text-primary">
          {category || 'All topics'} <ChevronDown size={16} strokeWidth={2.25} aria-hidden="true" />
        </Menu>
      </div>

      <Handoff isLoading={first.status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={3} />}>
        {first.status === 'error' ? (
          <ErrorState title="The debates didn’t load" message={first.error?.message} onRetry={first.retry} />
        ) : debates.length === 0 ? (
          <NothingOpen category={category} sort={sort} />
        ) : (
          <div className="space-y-5">
            {debates.map((debate) => <DebateCard key={debate._id} debate={debate} />)}
            {more.page < pages && more.status !== 'error' && (
              <div className="flex justify-center pt-3">
                <Button variant="secondary" onClick={loadMore} isLoading={more.status === 'loading'} loadingLabel="Loading">Load more debates</Button>
              </div>
            )}
            {more.status === 'error' && (
              <p role="alert" className="pt-2 text-center">
                {more.error} <button type="button" className="link" onClick={loadMore}>Try again</button>
              </p>
            )}
            {more.page >= pages && debates.length < 4 && sort !== 'finished' && (
              <p className="pt-3 text-center text-muted">
                That’s everything open. <Link to="/debates?sort=finished" className="link">See closed debates</Link>
              </p>
            )}
          </div>
        )}
      </Handoff>

      <CreateDebateModal isOpen={createOpen} draft={draft} onClose={() => updateParam('new', '')} />
    </div>
  );
}
