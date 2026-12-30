import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LazyMotion, domAnimation, m, AnimatePresence } from 'framer-motion';
import { LogoMark, Mark } from '@/components/ui';
import { EXAMPLE } from '@/features/landing/example';

/*
 * The ForReal introduction: ten seconds, only on request.
 *
 *   1  Claims arrive with nothing behind them, and are asked for proof.
 *   2  The name.
 *   3  Two sides meet over one question, each with a source.
 *
 * Only transform and opacity are animated. It can be skipped at any point with
 * the button, Escape, Enter or Space.
 */
const SCENES = [
  { id: 'claims', duration: 3400, caption: 'Trust me. Everyone knows it. Look it up. Each claim is marked: needs proof.' },
  { id: 'name', duration: 2600, caption: 'ForReal. A debate platform for people who mean what they say.' },
  { id: 'sides', duration: 4000, caption: 'Two sides argue over one question, each with a source.' },
];

const CLAIMS = ['Trust me.', 'Everyone knows it.', 'Look it up.'];
const GLIDE = [0.2, 0.8, 0.2, 1];
const exit = { opacity: 0, transition: { duration: 0.28 } };

const ClaimsScene = () => (
  <m.div className="absolute inset-0 flex flex-col justify-center gap-[3vh] bg-background px-6 sm:px-[9vw]" exit={exit}>
    {CLAIMS.map((claim, i) => (
      <div key={claim} className="flex flex-col items-start gap-x-[2vw] gap-y-2.5 md:flex-row md:items-center">
        <m.p
          className="text-[clamp(2.2rem,7.4vw,7rem)] font-extrabold leading-none tracking-[-0.045em] text-primary"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: GLIDE, delay: 0.1 + i * 0.35 }}
        >
          {claim}
        </m.p>
        <m.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: GLIDE, delay: 1.6 + i * 0.22 }}
        >
          <Mark tone="terracotta" className="!h-auto !rounded-control !px-3 !py-1.5 !text-base sm:!text-xl">Needs proof</Mark>
        </m.span>
      </div>
    ))}
  </m.div>
);

const NameScene = () => (
  <m.div className="absolute inset-0 overflow-hidden bg-background" exit={exit}>
    <m.div
      className="absolute inset-0 origin-bottom bg-primary"
      initial={{ scaleY: 0 }}
      animate={{ scaleY: 1 }}
      transition={{ duration: 0.6, ease: [0.6, 0, 0.2, 1] }}
    />
    <div className="relative flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
      <m.div
        className="flex items-center gap-[2.2vw]"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: GLIDE, delay: 0.5 }}
      >
        <span className="w-[clamp(3.2rem,12vw,10rem)]"><LogoMark size="100%" onPrimary /></span>
        <span className="text-[clamp(3.4rem,13vw,11rem)] font-extrabold leading-none tracking-[-0.055em] text-background">ForReal</span>
      </m.div>
      <m.p
        className="max-w-[26ch] text-pretty text-[clamp(1.15rem,2.2vw,1.75rem)] font-medium leading-snug text-ivory"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.95 }}
      >
        A debate platform for people who mean what they say.
      </m.p>
    </div>
  </m.div>
);

const Side = ({ id, label, from, className, children }) => (
  <m.section
    key={id}
    className={`flex flex-1 flex-col justify-center px-6 sm:px-[5vw] ${className}`}
    initial={{ x: from }}
    animate={{ x: 0 }}
    transition={{ duration: 0.65, ease: GLIDE }}
  >
    <p className="text-[clamp(2.4rem,6.5vw,6rem)] font-extrabold leading-none tracking-[-0.045em]">{label}</p>
    <m.div
      className="mt-4 max-w-[34rem]"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: GLIDE, delay: 1.1 + (id === 'against' ? 0.5 : 0) }}
    >
      {children}
    </m.div>
  </m.section>
);

const SidesScene = () => (
  <m.div className="absolute inset-0 flex flex-col overflow-hidden bg-background pt-20" exit={exit}>
    <m.p
      className="px-6 pb-6 text-center text-[clamp(1.35rem,3vw,2.4rem)] font-bold leading-tight tracking-[-0.02em] text-primary"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, delay: 0.45 }}
    >
      {EXAMPLE.question}
    </m.p>
    <div className="flex flex-1 flex-col border-t border-primary md:flex-row">
      <Side id="for" label="For" from="-100%" className="bg-primary text-background">
        <p className="mb-3 text-[clamp(1rem,1.7vw,1.35rem)] leading-snug">People judge a post by its number before they read it.</p>
        <Mark tone="ivory">Source added</Mark>
      </Side>
      <Side id="against" label="Against" from="100%" className="bg-background text-primary">
        <p className="mb-3 text-[clamp(1rem,1.7vw,1.35rem)] leading-snug">Give people the choice. That’s better than hiding them for everyone.</p>
        <Mark tone="ivory">Source added</Mark>
      </Side>
    </div>
  </m.div>
);

export default function CinematicIntro({ onFinish }) {
  const [scene, setScene] = useState(0);
  const finishedRef = useRef(false);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  }, [onFinish]);

  useEffect(() => {
    if (scene >= SCENES.length) {
      const t = setTimeout(finish, 300);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setScene((s) => s + 1), SCENES[scene].duration);
    return () => clearTimeout(t);
  }, [scene, finish]);

  useEffect(() => {
    const onKey = (e) => {
      if (['Escape', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  // The page behind neither scrolls nor keeps a strip free for its scrollbar.
  useEffect(() => {
    const { style } = document.documentElement;
    style.overflow = 'hidden';
    style.scrollbarGutter = 'auto';
    return () => {
      style.overflow = '';
      style.scrollbarGutter = '';
    };
  }, []);

  return (
    <LazyMotion features={domAnimation} strict>
      <div role="dialog" aria-modal="true" aria-label="ForReal introduction" className="fixed inset-0 z-[100] overflow-hidden bg-background">
        <AnimatePresence>
          {scene === 0 && <ClaimsScene key="claims" />}
          {scene === 1 && <NameScene key="name" />}
          {scene === 2 && <SidesScene key="sides" />}
        </AnimatePresence>

        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-end gap-4 p-4 sm:p-5">
          <div className="flex items-center gap-4 rounded-control border border-line bg-background py-1 pl-4 pr-1">
            <span className="flex gap-1.5" aria-hidden="true">
              {SCENES.map((s, i) => (
                <span key={s.id} className="h-1 w-8 overflow-hidden rounded-full bg-tint-strong">
                  <span
                    className="block h-full origin-left rounded-full bg-primary"
                    style={i === scene ? { animation: `progress-fill ${s.duration}ms linear forwards` } : { transform: `scaleX(${i < scene ? 1 : 0})` }}
                  />
                </span>
              ))}
            </span>
            <button type="button" onClick={finish} className="action !text-sm !text-primary" autoFocus>Skip</button>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">{SCENES[Math.min(scene, SCENES.length - 1)].caption}</p>
      </div>
    </LazyMotion>
  );
}
