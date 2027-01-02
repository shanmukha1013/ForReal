import React, { useState } from 'react';
import { Shuffle } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import useAuthStore from '@/store/useAuthStore';
import { DEBATE_STARTERS } from '@/lib/starters';

const SHOWN = 3;
const dayNumber = Math.floor(Date.now() / 86400000);

// The top of the debates page, built like the composer of the feed: type a
// question and go, or borrow one.
export const DebateStarter = ({ onStart }) => {
  const user = useAuthStore((s) => s.user);
  const [question, setQuestion] = useState('');
  // A different set each day, and another with every press.
  const [offset, setOffset] = useState((dayNumber * SHOWN) % DEBATE_STARTERS.length);
  const ideas = Array.from({ length: SHOWN }, (_, i) => DEBATE_STARTERS[(offset + i) % DEBATE_STARTERS.length]);

  return (
    <section className="block-x flex gap-3 !py-5 sm:gap-4" aria-labelledby="starter-title">
      <h2 id="starter-title" className="sr-only">Open a debate</h2>
      <Avatar src={user?.profile?.avatar} username={user?.username} size="lg" className="max-sm:!h-10 max-sm:!w-10" />
      <div className="min-w-0 flex-1">
        <form
          className="flex items-center gap-3"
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
            className="h-12 min-w-0 flex-1 text-ellipsis bg-transparent text-xl focus-visible:outline-none max-sm:h-10 max-sm:text-lg"
          />
          <Button type="submit" size="sm">Open it</Button>
        </form>

        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm text-muted">Or borrow one of these.</p>
          <button type="button" onClick={() => setOffset((n) => (n + SHOWN) % DEBATE_STARTERS.length)} className="action -mr-2.5" aria-label="Show other ideas">
            <Shuffle size={16} aria-hidden="true" /> More ideas
          </button>
        </div>
        <ul className="no-scrollbar mt-1 grid grid-cols-3 gap-2 max-sm:-mr-4 max-sm:flex max-sm:overflow-x-auto max-sm:pr-4">
          {ideas.map((idea) => (
            <li key={idea.title} className="max-sm:w-52 max-sm:shrink-0">
              <button
                type="button"
                onClick={() => onStart(idea)}
                className="flex h-full w-full flex-col justify-between gap-1.5 rounded-control border border-line px-3 py-2.5 text-left transition-[background-color,border-color,transform] duration-(--dur-state) hover:border-ivory hover:bg-ivory active:scale-[0.99]"
              >
                <span className="text-pretty text-sm font-semibold leading-snug text-primary">{idea.title}</span>
                <span className="text-xs text-text">{idea.category}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
