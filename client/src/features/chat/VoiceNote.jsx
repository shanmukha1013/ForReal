import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import toast from 'react-hot-toast';
import { Spinner } from '@/components/ui';
import { duration as formatDuration } from './chatFormat';
import { knownUrl, loadMedia } from './mediaCache';

const RATES = [1, 1.5, 2];
const FLAT = Array.from({ length: 40 }, (_, i) => 22 + 18 * Math.abs(Math.sin(i * 1.7)));
let current = null; // only one voice note plays at a time

export const VoiceNote = ({ media, isMine }) => {
  const audioRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | loading | playing | paused
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const total = media.duration || 0;
  const bars = media.waveform?.length ? media.waveform : FLAT;
  const progress = total ? Math.min(1, time / total) : 0;

  useEffect(() => () => {
    audioRef.current?.pause();
    if (current === audioRef.current) current = null;
  }, []);

  // Recorded files carry no length of their own, so the timer follows the
  // playhead frame by frame rather than waiting for sparse time events.
  useEffect(() => {
    if (state !== 'playing') return undefined;
    let frame;
    const tick = () => {
      setTime(audioRef.current?.currentTime || 0);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  const ensureAudio = useCallback(async () => {
    if (audioRef.current) return audioRef.current;
    const url = media.url || knownUrl(media.id) || await loadMedia(media.id);
    const audio = new Audio(url);
    audio.addEventListener('ended', () => {
      setState('idle');
      setTime(0);
      audio.currentTime = 0;
    });
    audio.addEventListener('pause', () => setState((s) => (s === 'playing' ? 'paused' : s)));
    audioRef.current = audio;
    return audio;
  }, [media]);

  const toggle = async () => {
    if (state === 'playing') return audioRef.current.pause();
    setState('loading');
    try {
      const audio = await ensureAudio();
      if (current && current !== audio) current.pause();
      current = audio;
      audio.playbackRate = rate;
      await audio.play();
      setState('playing');
    } catch {
      setState('idle');
      toast.error('This voice message couldn’t be played.');
    }
    return undefined;
  };

  const seek = async (value) => {
    setTime(value);
    const audio = await ensureAudio().catch(() => null);
    if (audio) audio.currentTime = value;
  };

  const nextRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className="flex w-[min(19rem,66vw)] items-center gap-2.5 py-1">
      <button
        type="button"
        onClick={toggle}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-background transition-transform active:scale-95"
        aria-label={state === 'playing' ? 'Pause voice message' : `Play voice message, ${formatDuration(total)}`}
      >
        {state === 'loading' ? <Spinner size={18} className="!text-background" label="Loading voice message" />
          : state === 'playing' ? <Pause size={18} fill="currentColor" aria-hidden="true" />
            : <Play size={18} fill="currentColor" className="translate-x-px" aria-hidden="true" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="relative h-8">
          <div className="flex h-full items-center gap-[2px]" aria-hidden="true">
            {bars.map((level, i) => (
              <span
                key={i}
                className={`min-w-0 flex-1 rounded-full ${i / bars.length < progress ? 'bg-primary' : isMine ? 'bg-text/30' : 'bg-text/25'}`}
                style={{ height: `${Math.max(10, level)}%` }}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={total || 1}
            step={0.1}
            value={Math.min(time, total || 1)}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Position in voice message"
            aria-valuetext={`${formatDuration(time)} of ${formatDuration(total)}`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <span className="tabular block text-xs text-muted">{formatDuration(state === 'idle' ? total : time)}</span>
      </div>
      <button
        type="button"
        onClick={nextRate}
        className={`tabular h-7 shrink-0 rounded-full bg-text/10 px-2.5 text-xs font-bold text-primary ${state === 'idle' ? 'invisible' : ''}`}
        aria-label={`Playback speed ${rate} times. Change`}
      >
        {rate}×
      </button>
    </div>
  );
};
