import React from 'react';
import { sideTone } from '@/lib/sides';
import { plural, sameId } from '@/lib/format';
import { Button } from '@/components/ui';

const Column = ({ option, index, total, isOpen, onArgue, children }) => {
  const tone = sideTone(index);
  return (
    <section aria-label={`Arguments for “${option.label}”`} className="min-w-0">
      <header className={`sticky top-3 z-10 mb-4 flex min-h-14 items-center justify-between gap-3 rounded-card border border-primary py-2 pl-4 pr-2 ${tone.panel}`}>
        <h3 className="min-w-0 !text-current">
          <span className="block truncate text-base font-bold leading-tight tracking-normal">{option.label}</span>
          <span className={`block text-[0.8125rem] font-normal tracking-normal ${tone.quiet}`}>{plural(total, 'argument')}</span>
        </h3>
        {isOpen && <Button size="sm" variant={tone.button} onClick={onArgue}>Argue this side</Button>}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
};

// Two sides next to each other, so an argument and its answer can be read
// across. Both columns get the same header, width and reading surface.
export const ArgumentColumns = ({ debate, args, isOpen, onArgue, renderArgument }) => {
  const unaligned = args.filter((a) => !debate.options.some((o) => sameId(o._id, a.optionId)));

  return (
    <div>
      <div className="grid grid-cols-2 items-start gap-6">
        {debate.options.map((option, i) => {
          const own = args.filter((a) => sameId(a.optionId, option._id));
          const total = debate.pulse?.sides.find((s) => sameId(s.optionId, option._id))?.arguments ?? own.length;
          return (
            <Column key={option._id} option={option} index={i} total={total} isOpen={isOpen} onArgue={() => onArgue(option._id)}>
              {own.length ? own.map((a) => renderArgument(a, { showSide: false })) : (
                <p className="rounded-card border border-dashed border-line-strong px-5 py-10 text-center text-[0.9375rem] text-muted">
                  {total > 0
                    ? 'Load more to see the arguments on this side.'
                    : isOpen ? 'Nobody has argued this side yet.' : 'Nobody argued this side.'}
                </p>
              )}
            </Column>
          );
        })}
      </div>

      {unaligned.length > 0 && (
        <section className="mt-10" aria-labelledby="unaligned-heading">
          <h3 id="unaligned-heading" className="mb-4 text-lg">Not taking a side</h3>
          <div className="grid grid-cols-2 items-start gap-x-6 gap-y-4">
            {unaligned.map((a) => renderArgument(a, { showSide: false }))}
          </div>
        </section>
      )}
    </div>
  );
};
