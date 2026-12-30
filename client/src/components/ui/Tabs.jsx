import React, { useId } from 'react';
import { useGlide } from '@/hooks/useGlide';

/*
 * A strip of choices with one gliding pill behind the active one.
 *
 * As a filter (the default) it is a group of toggle buttons. With `panelId` it
 * becomes a true tab list: arrow keys move between tabs and each one is tied
 * to the panel it controls.
 */
export const Tabs = ({ tabs, value, onChange, label, panelId, className = '' }) => {
  const { containerRef, indicatorRef } = useGlide(value);
  const baseId = useId();
  const isTabList = Boolean(panelId);

  const onKeyDown = (e) => {
    if (!isTabList) return;
    const index = tabs.findIndex((t) => t.value === value);
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(tabs[next].value);
    containerRef.current?.querySelectorAll('button')[next]?.focus();
  };

  return (
    <div
      ref={containerRef}
      role={isTabList ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`no-scrollbar relative flex w-fit max-w-full overflow-x-auto rounded-control bg-tint-strong p-1 ${className}`}
    >
      <span ref={indicatorRef} className="glide rounded-[0.45rem] bg-primary" aria-hidden="true" />
      {tabs.map((tab) => {
        const active = tab.value === value;
        const semantics = isTabList
          ? { role: 'tab', id: `${baseId}-${tab.value}`, 'aria-selected': active, 'aria-controls': panelId, tabIndex: active ? 0 : -1 }
          : { 'aria-pressed': active };
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={`relative z-[1] flex h-9 max-w-52 shrink-0 items-center rounded-[0.45rem] px-3.5 text-sm font-semibold transition-colors duration-(--dur-glide) pointer-coarse:h-10 ${
              active ? 'text-background focus-visible:-outline-offset-4 focus-visible:outline-ivory' : 'text-primary focus-visible:-outline-offset-2'
            }`}
            {...semantics}
          >
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
};
