import React from 'react';

const CONFIG = {
  live: { label: 'Live', className: 'border-primary bg-primary text-background' },
  ending_soon: { label: 'Ending soon', className: 'border-primary bg-background text-primary' },
  finished: { label: 'Closed', className: 'border-line bg-background text-muted' },
  archived: { label: 'Archived', className: 'border-line bg-background text-muted' },
  draft: { label: 'Draft', className: 'border-line bg-background text-muted' },
};

export const StatusBadge = ({ status, className = '' }) => {
  // Legacy statuses from the old AI pipeline are presented as closed.
  const current = CONFIG[status] || CONFIG.finished;
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-chip border px-2 text-xs font-semibold ${current.className} ${className}`}>
      {current.label}
    </span>
  );
};
