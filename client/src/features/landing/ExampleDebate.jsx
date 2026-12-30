import React, { useState } from 'react';
import { Button, DrawnCheck } from '@/components/ui';
import { Sources } from '@/features/debates/ArgumentBody';
import { sideTone } from '@/lib/sides';
import { EXAMPLE } from './example';

// A debate you can try before signing up. It behaves like the real vote panel
// but never shows a count, because no one has voted in it.
export const ExampleDebate = () => {
  const [side, setSide] = useState(null);
  const [hasSwitched, setHasSwitched] = useState(false);

  const pick = (next) => {
    setHasSwitched(side !== null);
    setSide(next);
  };

  return (
    <section aria-labelledby="example-heading">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="example-heading" className="text-2xl sm:text-3xl">{EXAMPLE.question}</h2>
        <p className="text-[0.9375rem] text-muted">An example. Pick a side to try it.</p>
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-card border border-primary md:grid-cols-2">
        {EXAMPLE.options.map(({ _id, label }, i) => {
          const tone = sideTone(i);
          const { content, references } = EXAMPLE.arguments[_id];
          const isMine = side === _id;
          return (
            <div key={_id} className={`flex flex-col p-5 sm:p-8 ${tone.panel}`}>
              <h3 className="!text-current text-3xl sm:text-4xl">{label}</h3>
              <p className="mt-4 max-w-[48ch] flex-1 text-pretty text-[1.0625rem] leading-relaxed">{content}</p>
              <Sources references={references} />
              <div className="mt-5 flex h-11 items-center">
                {isMine ? (
                  <p className="flex items-center gap-2 font-semibold"><DrawnCheck size={20} /> Your side</p>
                ) : (
                  <Button
                    variant={side ? 'sage' : tone.button}
                    onClick={() => pick(_id)}
                    aria-label={side ? `Changed my mind: move to ${label}` : `Vote ${label}`}
                  >
                    {side ? 'Changed my mind' : `Vote ${label.toLowerCase()}`}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p role="status" className="mt-3 min-h-12 text-[0.9375rem] text-muted sm:min-h-6">
        {side === null
          ? 'In a real debate you’d see the vote move as people pick sides.'
          : hasSwitched
            ? 'You changed your mind, and that’s allowed. Your vote moves with you until the debate closes.'
            : 'Next you’d write your own argument, or read the other side and change your mind.'}
      </p>
    </section>
  );
};
