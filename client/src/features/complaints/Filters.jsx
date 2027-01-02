import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { Button, Input, Menu, Modal, Skeleton, Tabs } from '@/components/ui';
import { COMPLAINT_CATEGORIES, COMPLAINT_LISTS, COMPLAINT_SORTS } from '@/lib/complaints';
import { compact } from '@/lib/format';

const STATS = [
  { status: '', key: 'total', label: 'Total' },
  { status: 'OPEN', key: 'open', label: 'Open' },
  { status: 'UNDER_REVIEW', key: 'underReview', label: 'Under review' },
  { status: 'RESOLVED', key: 'resolved', label: 'Resolved' },
];

// Four counts from the server. Each one also shows the complaints it counts.
export const StatusCounts = ({ overview, value, onChange }) => (
  <div role="group" aria-label="Complaints by status" className="grid grid-cols-4 divide-x divide-line border-b border-line max-sm:grid-cols-[1fr_1fr_1.35fr_1.15fr]">
    {STATS.map(({ status, key, label }) => (
      <button
        key={key}
        type="button"
        aria-pressed={value === status}
        onClick={() => onChange(status)}
        className="group relative flex min-w-0 flex-col items-start px-(--page-pad) py-3 text-left transition-colors duration-(--dur-state) hover:bg-tint focus-visible:-outline-offset-2 max-sm:not-first:px-2.5"
      >
        {overview.status === 'loading'
          ? <Skeleton className="my-1 h-5 w-9" />
          : <span className="tabular text-xl font-bold leading-snug text-primary">{overview.data ? compact(overview.data.stats[key]) : '–'}</span>}
        <span className="max-w-full truncate text-sm text-muted group-aria-pressed:font-semibold group-aria-pressed:text-primary max-sm:text-xs">{label}</span>
        <span className="absolute inset-x-(--page-pad) bottom-0 h-[3px] rounded-t-[3px] bg-primary opacity-0 transition-opacity duration-(--dur-state) group-aria-pressed:opacity-100 max-sm:group-not-first:inset-x-2.5" aria-hidden="true" />
      </button>
    ))}
  </div>
);

const CATEGORY_TABS = [{ value: '', label: 'All Complaints' }, ...COMPLAINT_CATEGORIES.map(({ id, label }) => ({ value: id, label }))];

const Arrow = ({ side, isShown, onClick }) => {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    // A help for the mouse: fingers swipe, and the Tab key brings each category into view.
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className={`absolute inset-y-0 flex w-10 items-center justify-center border-line bg-background text-primary transition-[opacity,background-color] duration-(--dur-state) hover:bg-tint pointer-coarse:hidden ${side === 'left' ? 'left-0 border-r' : 'right-0 border-l'} ${isShown ? '' : 'pointer-events-none opacity-0'}`}
    >
      <Icon size={20} />
    </button>
  );
};

// Ten categories are wider than the page: the strip scrolls sideways.
export const CategoryStrip = ({ value, onChange }) => {
  const ref = useRef(null);
  const [more, setMore] = useState({ left: false, right: true });

  useEffect(() => {
    const strip = ref.current.querySelector('[role="group"]');
    const update = () => {
      const left = strip.scrollLeft > 8;
      const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 8;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    update();
    strip.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(strip);
    return () => {
      strip.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, []);

  const scroll = (direction) => () => {
    const strip = ref.current.querySelector('[role="group"]');
    strip.scrollBy({ left: direction * strip.clientWidth * 0.7, behavior: 'smooth' });
  };

  return (
    <div ref={ref} className="tab-strip relative">
      <Tabs label="Category" tabs={CATEGORY_TABS} value={value} onChange={onChange} className="[&_.tab]:max-w-none" />
      <Arrow side="left" isShown={more.left} onClick={scroll(-1)} />
      <Arrow side="right" isShown={more.right} onClick={scroll(1)} />
    </div>
  );
};

const nameOf = ({ city, state }) => [city, state].filter(Boolean).join(', ');

const PlaceForm = ({ id, value, places, onChoose }) => {
  const [text, setText] = useState(value);
  return (
    <form
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        onChoose(text.trim());
      }}
    >
      <Input label="City, state or area" placeholder="Hyderabad" maxLength={120} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
      {places.length > 0 && (
        <>
          <p className="mt-5 text-sm font-semibold">Places with complaints</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {places.slice(0, 12).map((place) => (
              <li key={nameOf(place)}>
                <button type="button" className="chip gap-1.5" aria-pressed={nameOf(place) === value} onClick={() => onChoose(nameOf(place))}>
                  {nameOf(place)} <span className="tabular opacity-70">{place.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </form>
  );
};

const PlaceDialog = ({ isOpen, onClose, value, places, onChoose }) => {
  const id = useId();
  const choose = (place) => {
    onChoose(place);
    onClose();
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Where?"
      description="Your own location is never read or sent."
      footer={(
        <>
          <Button variant="ghost" onClick={() => choose('')}>Anywhere</Button>
          <Button type="submit" form={id}>Show complaints</Button>
        </>
      )}
    >
      <PlaceForm id={id} value={value} places={places} onChoose={choose} />
    </Modal>
  );
};

// Whose complaints, where, and in which order.
export const FilterBar = ({ show, place, sort, places, isGuest, onChange }) => {
  const [isChoosingPlace, setIsChoosingPlace] = useState(false);
  const items = (options, current, name) => options.map(({ value, label }) => ({ label, checked: current === value, onSelect: () => onChange(name, value) }));
  const list = COMPLAINT_LISTS.find((l) => l.value === show) || COMPLAINT_LISTS[0];
  const order = COMPLAINT_SORTS.find((s) => s.value === sort) || COMPLAINT_SORTS[0];

  return (
    <div className="flex items-center gap-1 border-b border-line px-[calc(var(--page-pad)-0.625rem)] py-1.5">
      {!isGuest && (
        <Menu label={`Whose complaints: ${list.label}`} align="start" items={items(COMPLAINT_LISTS, show, 'show')} triggerClassName="action !text-primary">
          {show ? list.label : 'Everyone'} <ChevronDown size={16} aria-hidden="true" />
        </Menu>
      )}
      <button type="button" className="action min-w-0 !text-primary" onClick={() => setIsChoosingPlace(true)}>
        <MapPin size={16} aria-hidden="true" /> <span className="truncate leading-normal">{place || 'Anywhere'}</span>
      </button>
      <span className="ml-auto flex">
        <Menu label={`Order: ${order.label}`} items={items(COMPLAINT_SORTS, sort, 'sort')} triggerClassName="action !text-primary">
          <ArrowUpDown size={16} className="max-[22rem]:hidden" aria-hidden="true" /> {order.label}
        </Menu>
      </span>
      <PlaceDialog isOpen={isChoosingPlace} onClose={() => setIsChoosingPlace(false)} value={place} places={places} onChoose={(value) => onChange('place', value)} />
    </div>
  );
};
