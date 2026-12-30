import React from 'react';
import { sideIndex, sideTone } from '@/lib/sides';

export const SideChip = ({ options, optionId, className = '' }) => {
  const index = sideIndex(options, optionId);
  const known = index >= 0;
  return (
    <span
      className={`inline-flex h-6 min-w-0 max-w-[14rem] items-center rounded-chip border px-2 text-xs font-semibold ${
        known ? sideTone(index).chip : 'border-line bg-background text-muted'
      } ${className}`}
    >
      <span className="truncate">{known ? options[index].label : 'No side'}</span>
    </span>
  );
};
