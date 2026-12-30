import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Plus } from 'lucide-react';
import { debateService } from '@/services/debateService';
import { DebateCard } from '@/features/debates/DebateCard';
import { CreateDebateModal } from '@/features/debates/CreateDebateModal';
import { Button, DebateCardSkeletons, EmptyState, ErrorState, Handoff, Menu, PageHeader, SearchExpand, Tabs } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { CATEGORIES } from '@/lib/constants';

const SORTS = [
  { value: 'trending', label: 'Trending' },
  { value: 'newest', label: 'Newest' },
  { value: 'ending_soon', label: 'Ending soon' },
  { value: 'finished', label: 'Closed' },
];

export default function Debates() {
  usePageTitle('Debates');
  const [params, setParams] = useSearchParams();
  const sort = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : 'trending';
  const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : '';
  const createOpen = params.get('new') === '1';

  const [debates, setDebates] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState('loading'); // loading | ready | error | more
  const [error, setError] = useState(null);
  const requestRef = useRef(0);

  const load = useCallback(async (nextPage = 1) => {
    const requestId = ++requestRef.current;
    setStatus(nextPage === 1 ? 'loading' : 'more');
    setError(null);
    try {
      const query = {
        page: nextPage,
        limit: 10,
        category: category || undefined,
        ...(sort === 'finished' ? { status: 'finished', sort: 'newest' } : { sort, status: sort === 'newest' ? undefined : 'open' }),
      };
      const res = await debateService.list(query);
      if (requestId !== requestRef.current) return;
      setDebates((prev) => (nextPage === 1 ? res.data.debates : [...prev, ...res.data.debates.filter((d) => !prev.some((p) => p._id === d._id))]));
      setPage(nextPage);
      setPages(res.data.pages);
      setStatus('ready');
    } catch (err) {
      if (requestId !== requestRef.current) return;
      if (nextPage === 1) setDebates([]);
      setError(err.message);
      setStatus('error');
    }
  }, [sort, category]);

  useEffect(() => {
    load(1);
  }, [load]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key !== 'new' });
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
        actions={(
          <>
            <SearchExpand className="relative hidden md:block" fieldClassName="right-0 top-0 w-80" />
            <Button onClick={() => updateParam('new', '1')}>
              <Plus size={18} strokeWidth={2.4} aria-hidden="true" /> Open a debate
            </Button>
          </>
        )}
        hideActionsOnMobile
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Sort debates" tabs={SORTS} value={sort} onChange={(value) => updateParam('sort', value === 'trending' ? '' : value)} />
        <Menu items={topicItems} label={`Topic: ${category || 'all topics'}`} triggerClassName="action !text-sm !text-primary">
          {category || 'All topics'} <ChevronDown size={16} strokeWidth={2.25} aria-hidden="true" />
        </Menu>
      </div>

      <Handoff isLoading={status === 'loading'} label="Loading debates" skeleton={<DebateCardSkeletons count={3} />}>
        {debates.length === 0 && status === 'error' ? (
          <ErrorState title="The debates didn’t load" message={error} onRetry={() => load(1)} />
        ) : debates.length === 0 ? (
          <EmptyState
            title={sort === 'finished' ? 'No debates have closed yet' : 'No open debates here'}
            action={<Button onClick={() => updateParam('new', '1')}>Open a debate</Button>}
          >
            {category ? `Nobody is debating ${category.toLowerCase()} in this view right now.` : 'Ask a question you’d like to see argued properly.'}
          </EmptyState>
        ) : (
          <div className="space-y-4">
            {debates.map((debate) => <DebateCard key={debate._id} debate={debate} />)}
            {page < pages && status !== 'error' && (
              <div className="flex justify-center pt-3">
                <Button variant="secondary" onClick={() => load(page + 1)} isLoading={status === 'more'} loadingLabel="Loading">Load more debates</Button>
              </div>
            )}
            {status === 'error' && (
              <p role="alert" className="pt-2 text-center text-[15px]">
                {error} <button type="button" className="link" onClick={() => load(page + 1)}>Try again</button>
              </p>
            )}
          </div>
        )}
      </Handoff>

      <CreateDebateModal isOpen={createOpen} onClose={() => updateParam('new', '')} />
    </div>
  );
}
