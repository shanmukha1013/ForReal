import React from 'react';

// Each skeleton repeats the spacing and line heights of the component it
// stands in for, so nothing moves when the real content arrives.

export const Skeleton = ({ className = '' }) => <div className={`skeleton ${className}`} aria-hidden="true" />;

const Repeat = ({ count, className, children }) => (
  <div className={className}>
    {Array.from({ length: count }, (_, i) => <React.Fragment key={i}>{children}</React.Fragment>)}
  </div>
);

export const DebateCardSkeletons = ({ count = 3 }) => (
  <Repeat count={count} className="space-y-4">
    <div className="card p-5 sm:p-6">
      <div className="flex justify-between"><Skeleton className="h-5 w-32" /><Skeleton className="h-5 w-16" /></div>
      <Skeleton className="mt-3 h-7 w-4/5" />
      <Skeleton className="mt-3 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-2/3" />
      <Skeleton className="mt-6 h-2.5 w-full !rounded-full" />
      <div className="mt-3 flex justify-between"><Skeleton className="h-4 w-24" /><Skeleton className="h-4 w-24" /></div>
      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-2"><Skeleton className="h-6 w-6 !rounded-full" /><Skeleton className="h-4 w-24" /></div>
        <Skeleton className="h-4 w-36" />
      </div>
    </div>
  </Repeat>
);

export const TalkSkeletons = ({ count = 3 }) => (
  <Repeat count={count} className="divide-y divide-line">
    <div className="py-5">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 !rounded-full" />
        <div className="space-y-1.5"><Skeleton className="h-4 w-32" /><Skeleton className="h-3.5 w-24" /></div>
      </div>
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2.5 h-4 w-5/6" />
      <div className="mt-5 flex gap-4">
        <Skeleton className="h-5 w-16" /><Skeleton className="h-5 w-16" /><Skeleton className="h-5 w-10" />
      </div>
    </div>
  </Repeat>
);

export const ArgumentSkeletons = ({ count = 2, columns = false }) => (
  <Repeat count={count} className={columns ? 'grid grid-cols-2 gap-6' : 'space-y-4'}>
    <div className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 !rounded-full" />
        <div className="space-y-1.5"><Skeleton className="h-4 w-32" /><Skeleton className="h-3.5 w-24" /></div>
      </div>
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2.5 h-4 w-full" />
      <Skeleton className="mt-2.5 h-4 w-2/3" />
      <Skeleton className="mt-6 h-8 w-3/5" />
    </div>
  </Repeat>
);

export const RowSkeletons = ({ count = 5 }) => (
  <Repeat count={count} className="divide-y divide-line">
    <div className="flex items-center gap-3 py-4">
      <Skeleton className="h-10 w-10 shrink-0 !rounded-full" />
      <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3.5 w-20" /></div>
    </div>
  </Repeat>
);
