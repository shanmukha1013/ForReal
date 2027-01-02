import React, { useCallback, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowBigUp, ChevronRight, CircleCheck, Megaphone, Plus, ShieldCheck } from 'lucide-react';
import { ComplaintFeed } from '@/features/complaints/ComplaintFeed';
import { ComplaintRail } from '@/features/complaints/ComplaintRail';
import { CategoryStrip, FilterBar, StatusCounts } from '@/features/complaints/Filters';
import { PersonAvatar } from '@/features/complaints/Person';
import { RaiseComplaint } from '@/features/complaints/RaiseComplaint';
import { forgetComplaints } from '@/features/complaints/complaintCache';
import { useComplaintActions } from '@/features/complaints/useComplaintActions';
import { useComplaintFeed } from '@/features/complaints/useComplaintFeed';
import { useComplaintOverview } from '@/features/complaints/useComplaintOverview';
import { Button, EmptyState, Modal } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { usePageTitle } from '@/hooks';
import useAuthStore from '@/store/useAuthStore';
import { COMPLAINT_CATEGORIES, COMPLAINT_LISTS, COMPLAINT_SORTS, COMPLAINT_STATUS, categoryOf, isReviewer } from '@/lib/complaints';
import { plural } from '@/lib/format';

const MOTTO = 'Your voice matters. Make the issues around you visible.';

const allowed = (options, value, fallback = '') => (options.includes(value) ? value : fallback);
const readFilters = (params, isGuest) => ({
  category: allowed(COMPLAINT_CATEGORIES.map((c) => c.id), params.get('category')),
  status: allowed(Object.keys(COMPLAINT_STATUS), params.get('status')),
  show: isGuest ? '' : allowed(COMPLAINT_LISTS.map((l) => l.value), params.get('show')),
  sort: allowed(COMPLAINT_SORTS.map((s) => s.value), params.get('sort'), 'latest'),
  place: (params.get('place') || '').trim().slice(0, 120),
  q: (params.get('q') || '').trim().slice(0, 80),
});

const HOW_IT_WORKS = [
  { icon: Megaphone, title: 'Raise it', text: 'Say what is wrong and where, with photos if you have them. Under your name or without it.' },
  { icon: ArrowBigUp, title: 'Build support', text: 'Others who see the same problem add their support and what they know.' },
  { icon: CircleCheck, title: 'Follow it through', text: 'Every step is on record, until a moderator confirms that it was dealt with.' },
];

// The very first visit: nothing to read yet, so it says what this is for.
const NothingYet = ({ onRaise }) => (
  <div className="px-(--page-pad) py-8">
    <h2 className="text-xl">Nobody has raised anything yet</h2>
    <p className="mt-1 text-muted">Yours would be the first. This is how it works.</p>
    <ol className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-3">
      {HOW_IT_WORKS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="max-sm:flex max-sm:gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-ivory text-primary"><Icon size={22} aria-hidden="true" /></span>
          <div>
            <h3 className="text-lg sm:mt-3">{title}</h3>
            <p className="mt-1 text-pretty text-muted">{text}</p>
          </div>
        </li>
      ))}
    </ol>
    <Button onClick={onRaise} className="mt-7 max-sm:w-full"><Plus size={18} aria-hidden="true" /> Raise a Complaint</Button>
  </div>
);

const EMPTY_LISTS = {
  mine: ['You haven’t raised anything yet', 'What you raise is listed here, also when you published it anonymously. Only you can see this list.'],
  supported: ['You haven’t supported anything yet', 'Press Support on a complaint you want dealt with.'],
  saved: ['Nothing saved yet', 'Save a complaint with the bookmark under it, and find it here again.'],
  following: ['You don’t follow any complaint yet', 'Follow one from its menu, and you’ll hear when something changes.'],
};

// What the list is narrowed down to, in words.
const describeFilters = ({ category, status, show, place, q }) => [
  show && COMPLAINT_LISTS.find((l) => l.value === show).label,
  category && categoryOf(category).label,
  status && COMPLAINT_STATUS[status].label,
  place && `in ${place}`,
  q && `matching “${q}”`,
].filter(Boolean);

export default function Complaints() {
  usePageTitle('Complaint Box');
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const isGuest = useAuthStore((s) => s.status !== 'authenticated');
  const [isOverviewOpen, setIsOverviewOpen] = useState(false);

  const filters = readFilters(params, isGuest);
  const chosen = describeFilters(filters);
  const isRaising = params.get('new') === '1';
  const overview = useComplaintOverview();
  const feed = useComplaintFeed(filters);
  const { retry: refreshFeed, patch, remove } = feed;
  const { retry: refreshOverview } = overview;

  const onGone = useCallback((id) => {
    remove(id);
    refreshOverview();
  }, [remove, refreshOverview]);
  const actions = useComplaintActions({ patch, onGone, onBlocked: refreshFeed });

  const setFilter = (name, value) => {
    const next = new URLSearchParams(params);
    if (value && !(name === 'sort' && value === 'latest')) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };
  const clearFilters = () => setParams(filters.sort === 'latest' ? {} : { sort: filters.sort }, { replace: true });

  const raise = () => {
    const next = new URLSearchParams(params);
    next.set('new', '1');
    setParams(next);
  };
  const stopRaising = () => setFilter('new', '');

  // The new complaint is on top of the full list, whatever was shown before.
  const onPublished = (complaint) => {
    forgetComplaints();
    setParams({}, { replace: true });
    if (!chosen.length && filters.sort === 'latest') {
      feed.add(complaint);
      refreshFeed();
    }
    refreshOverview();
    window.scrollTo(0, 0);
  };

  if (isRaising && isGuest) return <Navigate to="/login" replace state={{ from: { pathname, search: `?${params}` } }} />;

  const empty = chosen.length > 0 ? (
    <EmptyState
      title={filters.show && chosen.length === 1 ? EMPTY_LISTS[filters.show][0] : 'Nothing matches'}
      action={<Button variant="secondary" size="sm" onClick={clearFilters}>Show all complaints</Button>}
    >
      {filters.show && chosen.length === 1 ? EMPTY_LISTS[filters.show][1] : 'There is no complaint like this yet. Widen the filters, or raise one yourself.'}
    </EmptyState>
  ) : filters.sort === 'resolved' ? (
    <EmptyState title="Nothing is resolved yet" action={<Button variant="secondary" size="sm" onClick={() => setFilter('sort', '')}>Show the latest</Button>}>
      A complaint appears here when a moderator has confirmed that it was dealt with.
    </EmptyState>
  ) : <NothingYet onRaise={raise} />;

  return (
    <Page
      title="Complaint Box"
      description={<span className="max-sm:hidden">{MOTTO}</span>}
      aside={<ComplaintRail />}
      actions={(
        <>
          {isReviewer(user) && (
            <Button to="/complaints/review" variant="ghost" size="sm" className="!px-2.5" aria-label="Review reports and evidence">
              <ShieldCheck size={20} aria-hidden="true" /> <span className="max-sm:hidden">Review</span>
            </Button>
          )}
          <Button size="sm" onClick={raise} className="mr-2">
            <Plus size={18} aria-hidden="true" />
            {/* Narrow phones keep the title whole and read the rest out. */}
            <span>Raise<span className={isReviewer(user) ? 'max-[28rem]:sr-only' : 'max-[23rem]:sr-only'}> a Complaint</span></span>
          </Button>
        </>
      )}
    >
      <p className="border-b border-line px-(--page-pad) py-2.5 text-muted sm:hidden">{MOTTO}</p>

      <StatusCounts overview={overview} value={filters.status} onChange={(status) => setFilter('status', status)} />

      <section className="block-x flex items-center gap-3 sm:gap-4" aria-label="Raise a complaint">
        <PersonAvatar person={user} isLink={false} />
        <button type="button" onClick={raise} className="h-12 min-w-0 flex-1 truncate rounded-control text-left text-xl text-muted hover:text-primary max-sm:h-10 max-sm:text-lg">
          What’s happening around you?
        </button>
        <Button variant="secondary" size="sm" onClick={raise} className="max-sm:hidden">Raise a Complaint</Button>
      </section>

      <CategoryStrip value={filters.category} onChange={(category) => setFilter('category', category)} />
      <FilterBar {...filters} places={overview.data?.places || []} isGuest={isGuest} onChange={setFilter} />

      {overview.data?.stats.total > 0 && (
        <button type="button" onClick={() => setIsOverviewOpen(true)} className="row row-link flex w-full items-center justify-between gap-3 border-b border-line text-left text-sm font-semibold text-primary lg:hidden">
          Trending, most supported and latest updates <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}

      {chosen.length > 0 && feed.status === 'ready' && (
        <p role="status" className="on-tint flex items-start justify-between gap-4 border-b border-line bg-tint px-(--page-pad) py-2.5 text-sm">
          <span className="min-w-0 break-words"><strong className="font-semibold">{plural(feed.total, 'complaint')}</strong> · {chosen.join(' · ')}</span>
          <button type="button" className="link shrink-0" onClick={clearFilters}>Clear filters</button>
        </p>
      )}

      <ComplaintFeed feed={feed} actions={actions} empty={empty} />

      <RaiseComplaint isOpen={isRaising} onClose={stopRaising} onPublished={onPublished} onPatch={patch} />
      <Modal isOpen={isOverviewOpen} onClose={() => setIsOverviewOpen(false)} title="Around the Complaint Box">
        {/* Following a link closes the dialog it is in. */}
        <div className="space-y-4 pb-5" onClickCapture={(e) => e.target.closest('a') && setIsOverviewOpen(false)}>
          <ComplaintRail />
        </div>
      </Modal>
    </Page>
  );
}
