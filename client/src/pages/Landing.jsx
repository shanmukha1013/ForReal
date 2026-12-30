import React, { Suspense, lazy, useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import useAuthStore from '@/store/useAuthStore';
import { Button, Loader, LogoMark, StatusBadge } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { useMagnetic } from '@/hooks/usePointerMotion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { ExampleDebate } from '@/features/landing/ExampleDebate';
import { MarksExplorer } from '@/features/landing/MarksExplorer';
import { HOUSE_RULES } from '@/lib/marks';

// The intro (and framer-motion with it) is only downloaded when it plays.
const CinematicIntro = lazy(() => import('@/components/intro/CinematicIntro'));

// How a debate really moves through the product: these are its statuses.
const STAGES = [
  {
    status: 'live',
    title: 'People vote and argue',
    text: 'Whoever opens the debate sets the question, two to four sides, and a clock of one hour to one week. Votes and arguments show up as they happen.',
  },
  {
    status: 'ending_soon',
    title: 'Last chance to change your mind',
    text: 'In the final stretch the debate is marked as ending soon. Votes can still move, so a good late argument counts.',
  },
  {
    status: 'finished',
    title: 'The vote stands',
    text: 'When the clock runs out, the side with the most votes wins and a tie is called a tie. The arguments stay up for anyone to read.',
  },
];

const shell = 'mx-auto w-full max-w-[86rem] px-5 sm:px-8';

const PrimaryAction = ({ isAuthed, variant = 'primary' }) => {
  const ref = useMagnetic();
  return (
    <span ref={ref} className="inline-flex">
      <Button to={isAuthed ? '/debates' : '/register'} size="lg" variant={variant}>
        {isAuthed ? 'Go to the debates' : 'Create your account'}
      </Button>
    </span>
  );
};

export default function Landing() {
  usePageTitle(null);
  const isAuthed = useAuthStore((s) => s.status === 'authenticated');
  const reducedMotion = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const introRequested = params.get('replay') === '1';

  // The intro only ever plays when somebody asks for it.
  const [isPlaying, setIsPlaying] = useState(() => introRequested && !reducedMotion);

  const finish = useCallback(() => {
    setIsPlaying(false);
    if (introRequested) setParams({}, { replace: true });
    window.scrollTo(0, 0);
  }, [introRequested, setParams]);

  if (isPlaying) {
    return (
      <Suspense fallback={<Loader />}>
        <CinematicIntro onFinish={finish} />
      </Suspense>
    );
  }

  const introButton = (className) => !reducedMotion && (
    <button type="button" onClick={() => setIsPlaying(true)} className={className}>Watch the intro</button>
  );

  return (
    <div className="min-h-dvh">
      <header className={`${shell} flex h-[5.5rem] items-center justify-between`}>
        <Link to="/" className="flex rounded-control" aria-label="ForReal home"><LogoMark size="3.4rem" /></Link>
        <nav className="flex items-center gap-1.5" aria-label="Account">
          {isAuthed ? (
            <Button to="/debates" size="sm">Go to the debates</Button>
          ) : (
            <>
              <Button to="/login" variant="ghost" size="sm">Sign in</Button>
              <Button to="/register" size="sm">Join</Button>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className={`${shell} pb-16 pt-9 sm:pt-14 lg:pb-24`}>
          <div className="flex items-center justify-between gap-10">
            <h1 className="text-[clamp(3rem,9.6vw,7.75rem)] font-extrabold leading-[1.02] tracking-[-0.045em] sm:leading-[0.98] lg:text-[clamp(3rem,8.3vw,7.75rem)]">
              <span className="block text-sage">Don’t just post it.</span>
              <span className="block">Defend it.</span>
            </h1>
            <span className="hidden shrink-0 lg:block"><LogoMark size="clamp(13rem, 19vw, 19rem)" /></span>
          </div>
          <div className="mt-7 flex flex-col gap-6 lg:mt-9 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <p className="max-w-[46ch] text-pretty text-lg sm:text-xl">
              ForReal is a place to argue properly. Open a question, take a side, and back it up with sources.
              When the clock runs out, the vote stands.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <PrimaryAction isAuthed={isAuthed} />
              {introButton('link py-2 text-base sm:mx-3')}
            </div>
          </div>

          <div className="mt-12 lg:mt-16"><ExampleDebate /></div>
        </section>

        <section className="border-t border-line py-16 lg:py-24">
          <div className={shell}>
            <h2 className="max-w-[18ch] text-4xl tracking-[-0.03em] sm:text-5xl">A claim has to hold up in front of everyone.</h2>
            <p className="mt-4 max-w-[56ch] text-lg text-muted">
              These marks show how an argument is doing, so you can tell a sourced claim from a loud one at a glance.
            </p>
            <div className="mt-9 lg:mt-12"><MarksExplorer /></div>
          </div>
        </section>

        <section className="border-t border-line py-16 lg:py-24">
          <div className={shell}>
            <h2 className="max-w-[18ch] text-4xl tracking-[-0.03em] sm:text-5xl">Every debate has an end.</h2>
            <dl className="mt-9 divide-y divide-line border-y border-line lg:mt-12">
              {STAGES.map(({ status, title, text }) => (
                <div key={status} className="grid grid-cols-1 gap-x-10 gap-y-2 py-7 md:grid-cols-[8rem_minmax(0,5fr)_minmax(0,6fr)] md:items-baseline">
                  <dt className="contents">
                    <StatusBadge status={status} className="w-fit" />
                    <span className="text-2xl font-bold leading-tight tracking-[-0.02em] text-primary">{title}</span>
                  </dt>
                  <dd className="max-w-[56ch] text-pretty text-[1.0625rem] text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="on-primary bg-primary py-20 text-background lg:py-28">
          <div className={shell}>
            <h2 className="text-[clamp(2.25rem,5.6vw,4.75rem)] font-bold leading-[1.02] tracking-[-0.04em] !text-ivory">
              {HOUSE_RULES.map(({ rule }) => <span key={rule} className="block">{rule}</span>)}
            </h2>
            <p className="mt-6 max-w-[48ch] text-lg text-background/85">
              Three rules, for everybody. Question the claim and not the person, give your reasons, and never make it personal.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <PrimaryAction isAuthed={isAuthed} variant="ivory" />
              {!isAuthed && <Button to="/login" size="lg" variant="ghost-ivory">Sign in</Button>}
            </div>
          </div>
        </section>
      </main>

      <footer className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-[0.9375rem]`}>
        <span className="flex items-center gap-3"><LogoMark size="2.6rem" /> <span>ForReal</span></span>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {introButton('link')}
          <a href="https://github.com/shanmukha1013/ForReal" target="_blank" rel="noopener noreferrer" className="link">Source code</a>
        </div>
      </footer>
    </div>
  );
}
