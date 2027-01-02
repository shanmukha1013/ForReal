import React, { useId } from 'react';
import { useGlide } from '@/hooks/useGlide';

/*
 * A strip of choices with one line gliding under the active one. It stands on
 * the hairline of a .tab-strip.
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
      className={`no-scrollbar relative flex min-w-0 overflow-x-auto ${className}`}
    >
      <span ref={indicatorRef} className="glide tab-line" aria-hidden="true" />
      {tabs.map((tab) => {
        const active = tab.value === value;
        const semantics = isTabList
          ? { role: 'tab', id: `${baseId}-${tab.value}`, 'aria-selected': active, 'aria-controls': panelId, tabIndex: active ? 0 : -1 }
          : { 'aria-pressed': active };
        return (
          <button key={tab.value} type="button" onClick={() => onChange(tab.value)} className="tab" {...semantics}>
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
};
