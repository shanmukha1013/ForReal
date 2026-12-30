import React from 'react';

export const UnreadBadge = ({ count, className = '' }) =>
  count > 0 ? (
    <span className={`tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-background ${className}`}>
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  ) : null;
