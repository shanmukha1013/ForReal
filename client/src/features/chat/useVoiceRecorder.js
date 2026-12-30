import { useCallback, useEffect, useRef, useState } from 'react';

const TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
const BARS = 40;
const MAX_SECONDS = 300;

export const canRecord = () =>
  typeof window !== 'undefined' && Boolean(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);

// Squeezes any number of loudness samples into a fixed number of bars.
const toWaveform = (levels) => {
  if (!levels.length) return undefined;
  const peak = Math.max(...levels, 0.02);
  return Array.from({ length: BARS }, (_, i) => {
    const from = Math.floor((i * levels.length) / BARS);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / BARS));
    const slice = levels.slice(from, to);
    return Math.round((Math.max(...slice) / peak) * 100);
  });
};

/*
 * Records a voice note. `stop()` resolves with { file, meta } and `cancel()`
 * throws the recording away. The microphone is released in every case.
 */
export const useVoiceRecorder = () => {
  const [state, setState] = useState({ isRecording: false, seconds: 0, level: 0 });
  const session = useRef(null);

  const release = useCallback(() => {
    const s = session.current;
    if (!s) return;
    clearInterval(s.timer);
    s.stream.getTracks().forEach((track) => track.stop());
    s.context?.close().catch(() => {});
    session.current = null;
    setState({ isRecording: false, seconds: 0, level: 0 });
  }, []);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mimeType = TYPES.find((type) => window.MediaRecorder.isTypeSupported(type));
    const recorder = new window.MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const Context = window.AudioContext || window.webkitAudioContext;
    const context = Context ? new Context() : null;
    let analyser = null;
    if (context) {
      analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
    }
    const buffer = new Uint8Array(analyser?.fftSize || 0);
    const s = { stream, recorder, chunks, context, levels: [], startedAt: Date.now() };
    s.timer = setInterval(() => {
      let level = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(buffer);
        level = Math.sqrt(buffer.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / buffer.length);
        s.levels.push(level);
      }
      const seconds = (Date.now() - s.startedAt) / 1000;
      setState({ isRecording: true, seconds, level: Math.min(1, level * 4), isFull: seconds >= MAX_SECONDS });
    }, 100);
    session.current = s;
    recorder.start(250);
    setState({ isRecording: true, seconds: 0, level: 0 });
  }, []);

  const stop = useCallback(() => new Promise((resolve) => {
    const s = session.current;
    if (!s) return resolve(null);
    const seconds = (Date.now() - s.startedAt) / 1000;
    s.recorder.onstop = () => {
      const type = (s.recorder.mimeType || 'audio/webm').split(';')[0];
      const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const file = new File(s.chunks, `voice-message.${extension}`, { type });
      release();
      resolve(seconds < 0.7 || !file.size ? null : { file, meta: { type: 'voice', duration: Number(seconds.toFixed(1)), waveform: toWaveform(s.levels) } });
    };
    s.recorder.stop();
    return undefined;
  }), [release]);

  const cancel = useCallback(() => {
    const s = session.current;
    if (s && s.recorder.state !== 'inactive') {
      s.recorder.onstop = null;
      s.recorder.stop();
    }
    release();
  }, [release]);

  useEffect(() => cancel, [cancel]);

  return { ...state, start, stop, cancel };
};
