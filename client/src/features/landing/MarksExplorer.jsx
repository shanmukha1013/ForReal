import React, { useId, useState } from 'react';
import { DrawnCheck, Mark } from '@/components/ui';
import { ArgumentBody, Sources } from '@/features/debates/ArgumentBody';
import { SideChip } from '@/features/debates/SideChip';
import { useGlide } from '@/hooks/useGlide';
import { useVelocityTilt } from '@/hooks/usePointerMotion';
import { MARKS } from '@/lib/marks';
import { EXAMPLE } from './example';

const Reply = ({ content }) => (
  <div className="mt-4 border-t border-line pt-4"><ArgumentBody content={content} isReply /></div>
);

const ExampleArgument = ({ mark }) => {
  if (mark === 'changed') {
    return (
      <div className="card overflow-hidden">
        <div className="grid grid-cols-2 border-b border-primary text-lg font-bold">
          <p className="bg-primary p-5 text-background">For</p>
          <p className="flex items-center justify-between gap-2 p-5 text-primary">
            Against <span className="flex items-center gap-1.5 text-sm font-semibold"><DrawnCheck size={17} /> Your side</span>
          </p>
        </div>
        <div className="p-5">
          <p className="w-fit rounded-control bg-sage px-3 py-2 text-[0.9375rem] font-medium text-text">
            You changed your mind. Your vote now counts for “Against”.
          </p>
        </div>
      </div>
    );
  }

  const isStrongest = mark === 'strongest';
  const { content, references } = EXAMPLE.arguments.for;
  const showSource = mark !== 'proof';

  return (
    <div className={`rounded-card border p-5 ${isStrongest ? 'border-ivory bg-ivory' : 'border-line bg-background'}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-primary">{isStrongest ? 'Strongest argument' : 'An argument'}</span>
        <SideChip options={EXAMPLE.options} optionId="for" />
      </div>
      <ArgumentBody content={showSource ? content : EXAMPLE.unsourced} />
      {showSource && <Sources references={references} onIvory={isStrongest} />}
      {mark === 'proof' && <Reply content={EXAMPLE.proofRequest} />}
      {mark === 'challenge' && <Reply content={EXAMPLE.challenge} />}
    </div>
  );
};

// Pick a mark, and the same argument shows what it looks like.
export const MarksExplorer = () => {
  const [active, setActive] = useState(MARKS[0].id);
  const { containerRef, indicatorRef } = useGlide(active);
  const tiltRef = useVelocityTilt();
  const id = useId();
  const current = MARKS.find((m) => m.id === active);

  const onKeyDown = (e) => {
    const index = MARKS.findIndex((m) => m.id === active);
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (index + step + MARKS.length) % MARKS.length;
    setActive(MARKS[next].id);
    containerRef.current.querySelectorAll('[role="tab"]')[next].focus();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
      <div>
        <div
          ref={containerRef}
          role="tablist"
          aria-label="Marks"
          onKeyDown={onKeyDown}
          className="no-scrollbar relative -mx-5 flex overflow-x-auto px-5 sm:mx-0 sm:px-0 lg:flex-col"
        >
          <span ref={indicatorRef} className="glide rounded-control bg-tint-strong" aria-hidden="true" />
          {MARKS.map(({ id: markId, tone, label, text }) => {
            const isActive = markId === active;
            return (
              <button
                key={markId}
                type="button"
                role="tab"
                id={`${id}-${markId}`}
                aria-selected={isActive}
                aria-controls={`${id}-panel`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActive(markId)}
                className="relative z-[1] shrink-0 rounded-control px-3 py-3 text-left focus-visible:-outline-offset-2 lg:px-4 lg:py-3.5"
              >
                <Mark tone={tone}>{label}</Mark>
                <span className="mt-1.5 hidden text-text lg:block">{text}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[1.0625rem] lg:hidden">{current.text}</p>
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${active}`} className="lg:min-h-[21.25rem]">
        <div ref={tiltRef} key="tilt">
          <div key={active} className="animate-fade"><ExampleArgument mark={active} /></div>
        </div>
      </div>
    </div>
  );
};
