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
    <section className="on-primary mb-8 rounded-card bg-primary p-5 text-background sm:p-7" aria-labelledby="starter-title">
      <h2 id="starter-title" className="text-[1.75rem] leading-[1.1] !text-background sm:text-[2.1rem]">What should people argue about today?</h2>
      <form
        className="mt-5 flex items-center gap-2 rounded-control bg-background p-1.5"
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
          className="h-11 min-w-0 flex-1 bg-transparent px-3 text-lg text-text focus-visible:outline-none"
        />
        <button type="submit" className="flex h-11 shrink-0 items-center gap-2 rounded-[0.45rem] bg-primary px-4 font-semibold text-background transition-colors hover:bg-primary-hover">
          <span className="max-sm:sr-only">Open it</span> <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </form>
      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="text-[0.9375rem] text-background/85">No question yet? Borrow one of these.</p>
        <button type="button" onClick={() => setOffset((n) => (n + SHOWN) % DEBATE_STARTERS.length)} className="action !text-ivory hover:!bg-background/10" aria-label="Show other ideas">
          <Shuffle size={16} aria-hidden="true" /> More ideas
        </button>
      </div>
      <ul className="mt-2 grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {ideas.map((idea) => (
          <li key={idea.title}>
            <button
              type="button"
              onClick={() => onStart(idea)}
              className="flex h-full w-full flex-col justify-between gap-3 rounded-control bg-ivory p-4 text-left text-text transition-[background-color,transform] hover:bg-background active:scale-[0.99]"
            >
              <span className="text-pretty text-[1.0625rem] font-bold leading-snug text-primary">{idea.title}</span>
              <span className="text-sm font-medium">{idea.category}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
