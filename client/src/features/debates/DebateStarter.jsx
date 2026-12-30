import React, { useState } from 'react';
import { ArrowRight, Shuffle } from 'lucide-react';
import { DEBATE_STARTERS } from '@/lib/starters';

const SHOWN = 3;
const dayNumber = Math.floor(Date.now() / 86400000);

// The top of the debates page: type a question and go, or borrow one.
export const DebateStarter = ({ onStart }) => {
  const [question, setQuestion] = useState('');
  // A different set each day, and another with every press.
  const [offset, setOffset] = useState((dayNumber * SHOWN) % DEBATE_STARTERS.length);
  const ideas = Array.from({ length: SHOWN }, (_, i) => DEBATE_STARTERS[(offset + i) % DEBATE_STARTERS.length]);

  return (
    <section className="on-primary rounded-card bg-primary p-4 text-background" aria-labelledby="starter-title">
      <h2 id="starter-title" className="text-[1.25rem] !text-background">What should people argue about today?</h2>
      <form
        className="mt-3 flex items-center gap-2 rounded-control bg-background p-1"
        onSubmit={(e) => {
          e.preventDefault();
          onStart({ title: question.trim() });
          setQuestion('');
        }}
      >
        <label htmlFor="starter-question" className="sr-only">Your question</label>
        <input
          id="starter-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
          placeholder="Ask one clear question"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-text focus-visible:outline-none pointer-coarse:h-11"
        />
        <button type="submit" className="flex h-9 shrink-0 items-center gap-1.5 rounded-[0.45rem] bg-primary px-3.5 text-[0.9375rem] font-semibold text-background transition-colors hover:bg-primary-hover pointer-coarse:h-11">
          <span className="max-sm:sr-only">Open it</span> <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </form>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-sm text-background/85">No question yet? Borrow one of these.</p>
        <button type="button" onClick={() => setOffset((n) => (n + SHOWN) % DEBATE_STARTERS.length)} className="action -mr-2.5 !text-ivory hover:!bg-background/10" aria-label="Show other ideas">
          <Shuffle size={16} aria-hidden="true" /> More ideas
        </button>
      </div>
      <ul className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {ideas.map((idea) => (
          <li key={idea.title}>
            <button
              type="button"
              onClick={() => onStart(idea)}
              className="flex h-full w-full flex-col justify-between gap-2 rounded-control bg-ivory p-3 text-left text-text transition-[background-color,transform] hover:bg-background active:scale-[0.99]"
            >
              <span className="text-pretty text-[0.9375rem] font-bold leading-snug text-primary">{idea.title}</span>
              <span className="text-xs font-medium">{idea.category}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
